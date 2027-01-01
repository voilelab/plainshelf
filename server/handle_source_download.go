package server

import (
	"errors"
	"io"
	"mime"
	"net/http"
	"strconv"
	"strings"
	"time"
	"unicode"
	"unicode/utf8"

	"github.com/voilelab/plainshelf/internal/util"
	"github.com/voilelab/plainshelf/shelf"
)

const maxDownloadTitleBytes = 180

type SourceDownload struct {
	Name string

	base string
	file *shelf.SourceDownload

	lease *shelf.ShelfLease
}

func (d *SourceDownload) Close() error {
	if d.lease != nil {
		defer d.lease.Release()
	}
	return d.file.Close()
}

func (d *SourceDownload) Write(w io.Writer) error { return d.file.Write(w, d.base) }

func newSourceDownload(book *shelf.Book, source *shelf.Source) (*SourceDownload, error) {
	base, err := downloadBaseName(book, source)
	if err != nil {
		return nil, util.Errorf("%w", err)
	}
	file, err := source.OpenDownload()
	if err != nil {
		return nil, util.Errorf("%w", err)
	}
	return &SourceDownload{Name: base + file.Ext, base: base, file: file}, nil
}

func downloadBaseName(book *shelf.Book, source *shelf.Source) (string, error) {
	base := safeFileTitle(book.GetMeta().Title)
	if source.ID() == book.CurrentSource() {
		return base, nil
	}
	sources, err := book.ListSource()
	if err != nil {
		return "", util.Errorf("%w", err)
	}
	ext, err := source.DownloadExt()
	if err != nil {
		return "", util.Errorf("%w", err)
	}
	for _, other := range sources {
		if other.ID() == source.ID() {
			continue
		}
		if otherExt, err := other.DownloadExt(); err == nil && strings.EqualFold(otherExt, ext) {
			return base + " (" + source.ID() + ")", nil
		}
	}
	return base, nil
}

func safeFileTitle(title string) string {
	cleaned := strings.Map(func(r rune) rune {
		switch {
		case strings.ContainsRune(`\/:*?"<>|`, r):
			return '-'
		case unicode.IsControl(r):
			return ' '
		}
		return r
	}, title)
	cleaned = strings.Join(strings.Fields(cleaned), " ")
	if len(cleaned) > maxDownloadTitleBytes {
		cleaned = cleaned[:maxDownloadTitleBytes]
		for !utf8.ValidString(cleaned) {
			cleaned = cleaned[:len(cleaned)-1]
		}
	}
	cleaned = strings.Trim(cleaned, " .")
	if cleaned == "" {
		return "book"
	}
	return cleaned
}

func (c *apiCore) visibleBook(shelfData *shelf.ShelfData, bookID string) (*shelf.Book, error) {
	listing, err := shelfData.GetBookListing(bookID)
	if err != nil {
		return nil, util.Errorf("%w", err)
	}
	if !c.visibility(shelfData).allowsListing(listing) {
		return nil, util.Errorf("%w", shelf.ErrBookNotFound)
	}
	return listing.Book, nil
}

func (h *sourceHandlers) visibleSource(shelfData *shelf.ShelfData, bookID, sourceID string) (*shelf.Book, *shelf.Source, error) {
	book, err := h.visibleBook(shelfData, bookID)
	if err != nil {
		return nil, nil, err
	}
	source, err := book.GetSource(sourceID)
	if err != nil {
		return nil, nil, util.Errorf("%w", err)
	}
	return book, source, nil
}

func (h *sourceHandlers) openDownload(shelfID, bookID, sourceID string) (*SourceDownload, error) {
	lease, err := h.shelves.Acquire(shelfID)
	if err != nil {
		return nil, util.Errorf("%w", err)
	}
	download, err := h.openVisibleSource(lease.Shelf, bookID, sourceID)
	if err != nil {
		lease.Release()
		return nil, err
	}
	download.lease = lease
	return download, nil
}

func (h *sourceHandlers) openVisibleSource(shelfData *shelf.ShelfData, bookID, sourceID string) (*SourceDownload, error) {
	book, source, err := h.visibleSource(shelfData, bookID, sourceID)
	if err != nil {
		return nil, err
	}
	return newSourceDownload(book, source)
}

func (h *sourceHandlers) editableOriginalPath(shelfID, bookID, sourceID string) (relPath string, editable bool, err error) {
	lease, err := h.shelves.Acquire(shelfID)
	if err != nil {
		return "", false, util.Errorf("%w", err)
	}
	defer lease.Release()
	shelfData := lease.Shelf
	_, source, err := h.visibleSource(shelfData, bookID, sourceID)
	if err != nil {
		return "", false, err
	}
	if _, local := shelfData.LocalFiles(); !local || shelfData.ReadOnly() {
		return "", false, nil
	}
	name, err := source.OriginalFileName()
	if err != nil {
		return "", false, util.Errorf("%w", err)
	}
	relPath, err = source.AssetPath(name)
	if err != nil {
		return "", false, util.Errorf("%w", err)
	}
	return relPath, true, nil
}

func (h *sourceHandlers) downloadSource(w http.ResponseWriter, r *http.Request) {
	_, book, source, ok := h.loadBookSource(w, r)
	if !ok {
		return
	}
	download, err := newSourceDownload(book, source)
	if err != nil {
		h.writeErr(w, r, err, "failed to prepare the download")
		return
	}
	defer download.Close()

	size, known := download.file.Size()
	if !known {
		size = unknownSize
	}
	h.sendDownload(w, r, fileDownload{
		name: download.Name, contentType: sourceContentType(source, download.file.Ext), size: size, write: download.Write,
	})
}

const unknownSize = -1

type fileDownload struct {
	name        string
	contentType string
	size        int64
	write       func(io.Writer) error
}

func (c *apiCore) sendDownload(w http.ResponseWriter, r *http.Request, download fileDownload) {
	w.Header().Set("Content-Type", download.contentType)
	w.Header().Set("Content-Disposition", mime.FormatMediaType("attachment", map[string]string{"filename": download.name}))
	w.Header().Set("Cache-Control", "no-store")
	if download.size != unknownSize {
		w.Header().Set("Content-Length", strconv.FormatInt(download.size, 10))
	}
	w.WriteHeader(http.StatusOK)
	if r.Method == http.MethodHead {
		return
	}

	if err := download.write(&progressWriter{ResponseWriter: w, extend: func() { c.restartWriteTimeout(w, r) }}); err != nil {
		c.Error("failed to write download", "error", err, "path", r.URL.Path)
		panic(http.ErrAbortHandler)
	}
}

type progressWriter struct {
	http.ResponseWriter
	extend func()
}

func (w *progressWriter) Write(p []byte) (int, error) {
	w.extend()
	return w.ResponseWriter.Write(p)
}

func (c *apiCore) restartWriteTimeout(w http.ResponseWriter, r *http.Request) {
	srv, ok := r.Context().Value(http.ServerContextKey).(*http.Server)
	if !ok || srv.WriteTimeout <= 0 {
		return
	}
	err := http.NewResponseController(w).SetWriteDeadline(time.Now().Add(srv.WriteTimeout))
	if err != nil && !errors.Is(err, http.ErrNotSupported) {
		c.Warn("failed to restart the response deadline", "error", err)
	}
}
