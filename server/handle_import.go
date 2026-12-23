package server

import (
	"errors"
	"mime/multipart"
	"net/http"
	"os"
	"path/filepath"
	"strings"
	"time"

	"github.com/voilelab/plainshelf/internal/util"
	"github.com/voilelab/plainshelf/shelf"
)

const importFormMemory = 1 << 20

type importHandlers struct {
	*apiCore

	settings *settings
}

func parseImportFolderParts(rawFolder string) []string {
	trimmed := strings.TrimSpace(rawFolder)
	if trimmed == "" || trimmed == "/" {
		return nil
	}

	trimmed = strings.Trim(trimmed, "/")
	if trimmed == "" {
		return nil
	}

	parts := make([]string, 0)
	for part := range strings.SplitSeq(trimmed, "/") {
		normalizedPart := strings.TrimSpace(part)
		if normalizedPart == "" {
			continue
		}
		parts = append(parts, normalizedPart)
	}

	if len(parts) == 0 {
		return nil
	}

	return parts
}

func deriveTitleFromFilename(filename string) string {
	base := filepath.Base(filename)
	title := strings.TrimSuffix(base, filepath.Ext(base))
	if title == "" {
		return base
	}
	return title
}

func bookFormatFromFilename(filename string) string {
	if strings.ToLower(filepath.Ext(filename)) == ".md" {
		return shelf.BookFormatMarkdown
	}
	return shelf.BookFormatText
}

func validateImportFileHeader(header *multipart.FileHeader) (string, error) {
	reject := func(message string) (string, error) {
		return message, util.Errorf("%s", message)
	}

	if header == nil {
		return reject("missing required field: file")
	}
	format, ok := importFormatOf(header.Filename)
	if !ok {
		return reject(unsupportedImportMessage)
	}
	if !format.acceptsContentType(header.Header.Get("Content-Type")) {
		return reject("book file content type must be " + format.mediaTypeHint)
	}
	return "", nil
}

func validateLocalImportPath(localPath string) (string, error) {
	cleanPath := filepath.Clean(strings.TrimSpace(localPath))
	if cleanPath == "." {
		return "", util.NewError("book file path is required")
	}
	if _, ok := importFormatOf(cleanPath); !ok {
		return "", util.NewError(unsupportedImportMessage)
	}

	info, err := os.Stat(cleanPath)
	if err != nil {
		return "", util.Errorf("%w", err)
	}
	if !info.Mode().IsRegular() {
		return "", util.NewError("book file must be a regular file")
	}

	return cleanPath, nil
}

func (h *importHandlers) createTextBook(shelfData *shelf.ShelfData, file importFile) (*shelf.Book, error) {
	utf8Reader, _, err := util.ReEncodeToUTF8(file)
	if err != nil {
		if _, ok := errors.AsType[*util.UnsupportedEncodingError](err); ok {
			return nil, util.Errorf("%w", err)
		}
		return nil, util.Errorf("%w: %w", errReEncodeImport, err)
	}

	title := file.title
	if title == "" {
		title = file.untitledName
	}
	book, err := shelfData.NewBookWith(file.folder, title, func(book *shelf.Book) error {
		format := bookFormatFromFilename(file.name)
		source, err := book.NewSourceWithOptions(utf8Reader, shelf.NewSourceOptions{Format: format})
		if err != nil {
			return err
		}
		if err := book.SetCurrentSource(source.ID()); err != nil {
			return err
		}

		meta := book.GetMeta()
		meta.Language = detectBookLang(book)
		meta.Format = format
		return book.SetMeta(meta)
	})
	if err != nil {
		return nil, util.Errorf("%w", err)
	}
	return book, nil
}

func (h *importHandlers) importBook(w http.ResponseWriter, r *http.Request) {
	shelfData, ok := h.resolveShelf(w, r)
	if !ok {
		return
	}

	r.Body = http.MaxBytesReader(w, r.Body, maxFileImportSize)

	err := r.ParseMultipartForm(importFormMemory)
	h.restartWriteTimeout(w, r)
	if err != nil {
		if isRequestBodyTooLarge(err) {
			http.Error(w, bodyTooLargeMessage(maxFileImportSize), http.StatusRequestEntityTooLarge)
			return
		}
		http.Error(w, "invalid multipart form: "+err.Error(), http.StatusBadRequest)
		return
	}
	defer h.removeMultipartFiles(r)

	f, header, err := r.FormFile("file")
	if err != nil {
		http.Error(w, "missing required field: file", http.StatusBadRequest)
		return
	}
	defer f.Close()

	if message, err := validateImportFileHeader(header); err != nil {
		h.Warn("rejected import upload", "error", err)
		http.Error(w, message, http.StatusBadRequest)
		return
	}

	format, _ := importFormatOf(header.Filename)
	if header.Size > format.maxSize {
		http.Error(w, bodyTooLargeMessage(format.maxSize), http.StatusRequestEntityTooLarge)
		return
	}

	folderParts := parseImportFolderParts(r.FormValue("folder"))
	book, err := format.create(h, shelfData, importFile{
		File:         f,
		size:         header.Size,
		name:         header.Filename,
		title:        r.FormValue("title"),
		untitledName: header.Filename,
		folder:       folderParts,
		epubStrategy: r.FormValue("strategy"),
	})
	if err != nil {
		h.writeImportError(w, r, err, format.label)
		return
	}

	h.writeJSON(w, http.StatusCreated, newBookResponse(shelfData, book.GetMeta(), folderParts))
}

func (h *importHandlers) restartWriteTimeout(w http.ResponseWriter, r *http.Request) {
	srv, ok := r.Context().Value(http.ServerContextKey).(*http.Server)
	if !ok || srv.WriteTimeout <= 0 {
		return
	}
	err := http.NewResponseController(w).SetWriteDeadline(time.Now().Add(srv.WriteTimeout))
	if err != nil && !errors.Is(err, http.ErrNotSupported) {
		h.Warn("failed to restart the import response deadline", "error", err)
	}
}

func (h *importHandlers) writeImportError(w http.ResponseWriter, r *http.Request, err error, label string) {
	if refused, ok := errors.AsType[*importStrategyError](err); ok {
		h.Warn("rejected import strategy", "error", err)
		http.Error(w, refused.message, http.StatusBadRequest)
		return
	}
	if unsupported, ok := errors.AsType[*util.UnsupportedEncodingError](err); ok {
		h.Warn("rejected import upload: unsupported encoding", "error", err)
		http.Error(w, "unsupported text encoding: "+unsupported.Encoding, http.StatusBadRequest)
		return
	}
	if errors.Is(err, errReEncodeImport) {
		h.Error("failed to re-encode uploaded file to UTF-8", "error", err)
		http.Error(w, "failed to re-encode uploaded file to UTF-8", http.StatusInternalServerError)
		return
	}
	if _, ok := errors.AsType[*importInputError](err); ok {
		h.Error("failed to import "+label, "error", err)
		http.Error(w, "failed to import "+label+": "+err.Error(), http.StatusBadRequest)
		return
	}
	h.writeErr(w, r, err, "failed to import "+label)
}

func (h *importHandlers) fromLocalPath(shelfID string, localPath string, folderParts shelf.FolderPath, rawStrategy string) (*shelf.Book, error) {
	cleanPath, err := validateLocalImportPath(localPath)
	if err != nil {
		return nil, util.Errorf("%w", err)
	}

	targetShelfID := strings.TrimSpace(shelfID)
	if targetShelfID == "" {
		return nil, util.Errorf("shelf ID cannot be empty")
	}

	shelfData, ok := h.shelves.GetShelf(targetShelfID)
	if !ok {
		return nil, util.Errorf("shelf not found: %s", targetShelfID)
	}

	fp, err := os.Open(cleanPath)
	if err != nil {
		return nil, util.Errorf("%w", err)
	}
	defer fp.Close()

	info, err := fp.Stat()
	if err != nil {
		return nil, util.Errorf("%w", err)
	}

	format, _ := importFormatOf(cleanPath)
	return format.create(h, shelfData, importFile{
		File:         fp,
		size:         info.Size(),
		name:         filepath.Base(cleanPath),
		untitledName: deriveTitleFromFilename(cleanPath),
		folder:       folderParts,
		epubStrategy: rawStrategy,
	})
}

func detectBookLang(book *shelf.Book) string {
	source, err := book.GetSource(book.CurrentSource())
	if err != nil {
		return ""
	}

	reader, err := source.Open()
	if err != nil {
		return ""
	}
	defer reader.Close()

	lang, err := util.DetectLanguage(reader)
	if err != nil {
		return ""
	}

	return lang
}
