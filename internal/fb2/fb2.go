package fb2

import (
	"archive/zip"
	"bufio"
	"bytes"
	"encoding/xml"
	"errors"
	"fmt"
	"io"
	"strings"

	"github.com/voilelab/plainshelf/internal/epub"
	"github.com/voilelab/plainshelf/internal/seriesmeta"
	"golang.org/x/net/html"
	"golang.org/x/text/encoding/htmlindex"
	"golang.org/x/text/encoding/unicode"
	"golang.org/x/text/transform"
)

const (
	maxDocumentBytes = 128 << 20
	maxDepth         = 100
	maxNodes         = 1 << 20
)

var (
	errTooLarge   = errors.New("the unpacked fb2 document exceeds the maximum supported size")
	errTooComplex = errors.New("the fb2 document has too many or too deeply nested elements")
	errNotFB2     = errors.New("the file is not an fb2 document")
	errNoText     = errors.New("the fb2 document contains no readable text")
	errNoEntry    = errors.New("the archive contains no .fb2 file")
	errManyBooks  = errors.New("the archive contains more than one .fb2 file")
)

func Parse(r io.ReaderAt, size int64, opts epub.Options) (*epub.Book, error) {
	document, err := openDocument(r, size)
	if err != nil {
		return nil, err
	}
	defer document.Close()

	root, binaries, err := parseTree(&cappedReader{r: document, left: maxDocumentBytes})
	if err != nil {
		return nil, err
	}
	return convert(root, binaries, opts)
}

func openDocument(r io.ReaderAt, size int64) (io.ReadCloser, error) {
	magic := make([]byte, 4)
	if _, err := r.ReadAt(magic, 0); err != nil && !errors.Is(err, io.EOF) {
		return nil, fmt.Errorf("failed to read the fb2 file: %w", err)
	}
	if !bytes.Equal(magic, []byte("PK\x03\x04")) {
		return io.NopCloser(io.NewSectionReader(r, 0, size)), nil
	}

	archive, err := zip.NewReader(r, size)
	if err != nil {
		return nil, fmt.Errorf("not a readable zip archive: %w", err)
	}
	var found *zip.File
	for _, entry := range archive.File {
		if !strings.HasSuffix(strings.ToLower(entry.Name), ".fb2") {
			continue
		}
		if found != nil {
			return nil, errManyBooks
		}
		found = entry
	}
	if found == nil {
		return nil, errNoEntry
	}
	document, err := found.Open()
	if err != nil {
		return nil, fmt.Errorf("failed to unpack the fb2 file: %w", err)
	}
	return document, nil
}

type cappedReader struct {
	r    io.Reader
	left int64
}

func (c *cappedReader) Read(p []byte) (int, error) {
	if c.left < 0 {
		return 0, errTooLarge
	}
	if int64(len(p)) > c.left+1 {
		p = p[:c.left+1]
	}
	n, err := c.r.Read(p)
	c.left -= int64(n)
	if c.left < 0 {
		return n, errTooLarge
	}
	return n, err
}

func newDecoder(r io.Reader) *xml.Decoder {
	buffered := bufio.NewReader(r)
	head, _ := buffered.Peek(3)
	hasBOM := bytes.HasPrefix(head, []byte("\xef\xbb\xbf")) ||
		bytes.HasPrefix(head, []byte("\xff\xfe")) || bytes.HasPrefix(head, []byte("\xfe\xff"))

	decoder := xml.NewDecoder(transform.NewReader(buffered, unicode.BOMOverride(transform.Nop)))
	decoder.Entity = xml.HTMLEntity
	decoder.CharsetReader = func(label string, input io.Reader) (io.Reader, error) {
		if hasBOM {
			return input, nil
		}
		charset, err := htmlindex.Get(label)
		if err != nil {
			return nil, fmt.Errorf("unsupported text encoding %q", label)
		}
		return charset.NewDecoder().Reader(input), nil
	}
	return decoder
}

func parseTree(r io.Reader) (*html.Node, map[string]string, error) {
	decoder := newDecoder(r)
	binaries := make(map[string]string)
	document := &html.Node{Type: html.DocumentNode}
	current := document
	depth, nodes := 0, 0

	for {
		token, err := decoder.Token()
		if errors.Is(err, io.EOF) {
			return nil, nil, errNotFB2
		}
		if err != nil {
			return nil, nil, fmt.Errorf("failed to read the fb2 document: %w", err)
		}

		switch token := token.(type) {
		case xml.StartElement:
			if depth == 0 && token.Name.Local != "FictionBook" {
				return nil, nil, errNotFB2
			}
			if token.Name.Local == "binary" {
				if err := readBinary(decoder, token, binaries); err != nil {
					return nil, nil, fmt.Errorf("failed to read the fb2 document: %w", err)
				}
				continue
			}
			depth++
			nodes++
			if depth > maxDepth || nodes > maxNodes {
				return nil, nil, errTooComplex
			}
			node := &html.Node{Type: html.ElementNode, Data: token.Name.Local}
			for _, a := range token.Attr {
				switch a.Name.Local {
				case "href", "alt", "title", "name", "number":
					node.Attr = append(node.Attr, html.Attribute{Key: a.Name.Local, Val: a.Value})
				}
			}
			current.AppendChild(node)
			current = node
		case xml.EndElement:
			depth--
			if depth == 0 {
				return current, binaries, nil
			}
			current = current.Parent
		case xml.CharData:
			if depth == 0 {
				continue
			}
			if nodes++; nodes > maxNodes {
				return nil, nil, errTooComplex
			}
			current.AppendChild(&html.Node{Type: html.TextNode, Data: string(token)})
		}
	}
}

func readBinary(decoder *xml.Decoder, start xml.StartElement, binaries map[string]string) error {
	var binary struct {
		ID   string `xml:"id,attr"`
		Data string `xml:",chardata"`
	}
	if err := decoder.DecodeElement(&binary, &start); err != nil {
		return err
	}
	if _, exists := binaries[binary.ID]; !exists {
		binaries[binary.ID] = binary.Data
	}
	return nil
}

func convert(root *html.Node, binaries map[string]string, opts epub.Options) (*epub.Book, error) {
	images := newImageStore(binaries, opts.KeepImages)
	book := &epub.Book{}

	info := child(child(root, "description"), "title-info")
	book.Title = childText(info, "book-title")
	book.Language = childText(info, "lang")
	for n := range children(info) {
		switch n.Data {
		case "author":
			if name := authorName(n); name != "" {
				book.Authors = append(book.Authors, name)
			}
		case "sequence":
			if book.Series == nil {
				book.Series = seriesmeta.Parse(attr(n, "name"), attr(n, "number"))
			}
		case "annotation":
			toHTML(n)
			book.Description = epub.FlattenHTML(n, epub.Options{}, nil)
		}
	}
	coverID := imageID(child(child(info, "coverpage"), "image"))
	book.Cover, book.CoverExt = images.decode(coverID)

	chapters := &chapterWriter{opts: opts, images: images, bookTitle: book.Title}
	isFirst := true
	for n := range children(root) {
		if n.Data != "body" {
			continue
		}
		if name := attr(n, "name"); name != "" && !isFirst {
			chapters.addNotes(n, name)
		} else {
			chapters.addBody(n, isFirst)
		}
		isFirst = false
	}
	book.Chapters = chapters.finish()
	if len(book.Chapters) == 0 {
		return nil, errNoText
	}

	if len(book.Cover) > 0 {
		delete(images.dropped, coverID)
	}
	book.Images = images.images
	book.DroppedImages = len(images.dropped)
	return book, nil
}

func authorName(author *html.Node) string {
	var parts []string
	for _, field := range []string{"first-name", "middle-name", "last-name"} {
		if part := childText(author, field); part != "" {
			parts = append(parts, part)
		}
	}
	if len(parts) == 0 {
		return childText(author, "nickname")
	}
	return strings.Join(parts, " ")
}
