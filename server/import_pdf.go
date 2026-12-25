package server

import (
	"bufio"
	"bytes"
	"io"
	"strings"
	"unicode/utf8"

	"github.com/voilelab/plainshelf/internal/util"
	"github.com/voilelab/plainshelf/shelf"
)

const fallbackOriginalStem = "book"

const maxOriginalNameBytes = 200

var pdfMagic = []byte("%PDF-")

var errNotPDF = util.NewError("file does not start with %PDF-")

func (h *importHandlers) createPDFBook(shelfData *shelf.ShelfData, file importFile) (*shelf.Book, error) {
	return h.importPDF(shelfData, file, file.name, file.title, file.folder)
}

func (h *importHandlers) importPDF(data *shelf.ShelfData, r io.Reader, filename, title string, folders shelf.FolderPath) (*shelf.Book, error) {
	file := bufio.NewReader(r)
	head, err := file.Peek(len(pdfMagic))
	if err != nil || !bytes.Equal(head, pdfMagic) {
		return nil, &importInputError{cause: errNotPDF}
	}
	original := originalFile{name: originalAssetName(filename, ".pdf"), format: shelf.BookFormatPDF, data: file}
	return original.createBook(data, filename, title, folders, "")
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
