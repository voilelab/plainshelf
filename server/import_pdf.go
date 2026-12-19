package server

import (
	"bufio"
	"bytes"
	"io"
	"path/filepath"
	"strings"
	"unicode/utf8"

	"github.com/voilelab/plainshelf/internal/util"
	"github.com/voilelab/plainshelf/shelf"
)

const fallbackOriginalStem = "book"

const maxOriginalNameBytes = 200

var pdfMagic = []byte("%PDF-")

var errNotPDF = util.NewError("file does not start with %PDF-")

type pdfInputError struct{ cause error }

func (e *pdfInputError) Error() string { return e.cause.Error() }
func (e *pdfInputError) Unwrap() error { return e.cause }

func (h *importHandlers) importPDF(data *shelf.ShelfData, r io.Reader, filename, title string, folders shelf.FolderPath) (*shelf.Book, error) {
	file := bufio.NewReader(r)
	head, err := file.Peek(len(pdfMagic))
	if err != nil || !bytes.Equal(head, pdfMagic) {
		return nil, &pdfInputError{errNotPDF}
	}
	title = strings.TrimSpace(title)
	if title == "" || strings.EqualFold(title, filename) {
		title = deriveTitleFromFilename(filename)
	}
	return data.NewBookWith(folders, title, func(book *shelf.Book) error {
		source, err := book.NewFileSource(originalAssetName(filename, ".pdf"), file, shelf.NewSourceOptions{Format: shelf.BookFormatPDF})
		if err != nil {
			return err
		}
		return book.SetCurrentSource(source.ID())
	})
}

func originalAssetName(filename, ext string) string {
	stem := strings.TrimSpace(deriveTitleFromFilename(filename))
	name := stem + ext
	if stem == "" || strings.HasPrefix(stem, ".") || strings.HasSuffix(stem, ".") ||
		len(name) > maxOriginalNameBytes || !utf8.ValidString(name) ||
		strings.ContainsFunc(name, isNonPortableNameRune) {
		return fallbackOriginalStem + ext
	}
	return name
}

func isNonPortableNameRune(r rune) bool {
	return r < 0x20 || r == 0x7f || strings.ContainsRune(`<>:"/\|?*`, r)
}

func isPDFExt(filename string) bool {
	return strings.EqualFold(filepath.Ext(filename), ".pdf")
}
