package server

import (
	"mime"
	"mime/multipart"
	"path/filepath"
	"slices"
	"strings"

	"github.com/voilelab/plainshelf/internal/util"
	"github.com/voilelab/plainshelf/shelf"
)

const (
	maxImportBodySize = 100 << 20
	maxFileImportSize = 512 << 20
)

const unsupportedImportMessage = "book file must be a .txt, .md, .epub, .cbz or .pdf file"

type importFormat struct {
	label             string
	mediaTypes        []string
	mediaTypeHint     string
	mediaTypeRequired bool
	maxSize           int64
	create            func(*importHandlers, *shelf.ShelfData, importFile) (*shelf.Book, error)
}

var importFormats = map[string]importFormat{
	".txt": {
		label:             "book",
		mediaTypes:        []string{"text/plain"},
		mediaTypeHint:     "text/plain",
		mediaTypeRequired: true,
		maxSize:           maxImportBodySize,
		create:            (*importHandlers).createTextBook,
	},
	".md": {
		label:         "book",
		mediaTypes:    []string{"text/plain", "text/markdown", "text/x-markdown", "application/octet-stream"},
		mediaTypeHint: "text/markdown or text/plain",
		maxSize:       maxImportBodySize,
		create:        (*importHandlers).createTextBook,
	},
	".epub": {
		label:         shelf.BookFormatEPUB,
		mediaTypes:    []string{"application/epub+zip", "application/zip", "application/octet-stream"},
		mediaTypeHint: "application/epub+zip",
		maxSize:       maxImportBodySize,
		create:        (*importHandlers).createEPUBBook,
	},
	".cbz": {
		label:         shelf.BookFormatCBZ,
		mediaTypes:    []string{"application/vnd.comicbook+zip", "application/x-cbz", "application/zip", "application/octet-stream"},
		mediaTypeHint: "application/vnd.comicbook+zip",
		maxSize:       maxFileImportSize,
		create:        (*importHandlers).createCBZBook,
	},
	".pdf": {
		label:         shelf.BookFormatPDF,
		mediaTypes:    []string{"application/pdf", "application/x-pdf", "application/octet-stream"},
		mediaTypeHint: "application/pdf",
		maxSize:       maxFileImportSize,
		create:        (*importHandlers).createPDFBook,
	},
}

func importFormatOf(filename string) (importFormat, bool) {
	format, ok := importFormats[strings.ToLower(filepath.Ext(strings.TrimSpace(filename)))]
	return format, ok
}

func (f importFormat) acceptsContentType(contentType string) bool {
	contentType = strings.TrimSpace(contentType)
	if contentType == "" {
		return !f.mediaTypeRequired
	}
	mediaType, _, err := mime.ParseMediaType(contentType)
	return err == nil && slices.Contains(f.mediaTypes, mediaType)
}

type importFile struct {
	multipart.File
	size         int64
	name         string
	title        string
	untitledName string
	folder       shelf.FolderPath
	epubStrategy string
}

type importInputError struct {
	cause error
}

func (e *importInputError) Error() string { return e.cause.Error() }
func (e *importInputError) Unwrap() error { return e.cause }

type importStrategyError struct {
	message string
	cause   error
}

func (e *importStrategyError) Error() string { return e.cause.Error() }
func (e *importStrategyError) Unwrap() error { return e.cause }

var errReEncodeImport = util.NewError("failed to re-encode the imported file to UTF-8")
