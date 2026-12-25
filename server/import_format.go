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

var readableImportExts = []string{".txt", ".md", ".epub", ".cbz", ".pdf", ".fb2", ".fb2.zip", ".fbz"}

var originalImportExts = []string{
	".mobi", ".prc", ".azw", ".azw3", ".azw4", ".kfx",
	".kepub",
	".cbr", ".cb7", ".cbt",
	".djvu", ".docx",
}

var unsupportedImportMessage = "book file must be one of: " +
	strings.Join(slices.Concat(readableImportExts, originalImportExts), ", ")

var originalImportFormat = importFormat{
	label:        "file",
	anyMediaType: true,
	maxSize:      maxFileImportSize,
	create:       (*importHandlers).createOriginalBook,
}

var fb2ImportFormat = importFormat{
	label:        "fb2",
	anyMediaType: true,
	maxSize:      maxFileImportSize,
	create:       (*importHandlers).createFB2Book,
}

func ImportPickerExts() []string {
	all := slices.Concat(readableImportExts, originalImportExts)
	exts := make([]string, 0, len(all))
	for _, ext := range all {
		exts = append(exts, filepath.Ext(ext))
	}
	return exts
}

type importFormat struct {
	label             string
	mediaTypes        []string
	mediaTypeHint     string
	mediaTypeRequired bool
	anyMediaType      bool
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
	".fb2":     fb2ImportFormat,
	".fb2.zip": fb2ImportFormat,
	".fbz":     fb2ImportFormat,
	".pdf": {
		label:         shelf.BookFormatPDF,
		mediaTypes:    []string{"application/pdf", "application/x-pdf", "application/octet-stream"},
		mediaTypeHint: "application/pdf",
		maxSize:       maxFileImportSize,
		create:        (*importHandlers).createPDFBook,
	},
}

func importFormatOf(filename string) (importFormat, bool) {
	ext := strings.ToLower(shelf.OriginalFileExt(strings.TrimSpace(filename)))
	if slices.Contains(originalImportExts, ext) {
		return originalImportFormat, true
	}
	format, ok := importFormats[ext]
	return format, ok
}

func (f importFormat) acceptsContentType(contentType string) bool {
	if f.anyMediaType {
		return true
	}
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
