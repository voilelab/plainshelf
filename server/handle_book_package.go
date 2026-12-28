package server

import (
	"io"
	"net/http"

	"github.com/voilelab/plainshelf/internal/util"
	"github.com/voilelab/plainshelf/shelf"
)

const packageDownloadExt = ".bookpkg.zip"

type BookPackageDownload struct {
	Name string

	pkg *shelf.PackageDownload
}

func (d *BookPackageDownload) Write(w io.Writer) error { return d.pkg.Write(w) }

func newBookPackageDownload(book *shelf.Book) (*BookPackageDownload, error) {
	pkg, err := book.OpenPackageDownload()
	if err != nil {
		return nil, util.Errorf("%w", err)
	}
	return &BookPackageDownload{Name: safeFileTitle(book.Title()) + packageDownloadExt, pkg: pkg}, nil
}

func (h *bookHandlers) openPackage(shelfID, bookID string) (*BookPackageDownload, error) {
	_, book, err := h.visibleBook(shelfID, bookID)
	if err != nil {
		return nil, err
	}
	return newBookPackageDownload(book)
}

func (h *bookHandlers) downloadPackage(w http.ResponseWriter, r *http.Request) {
	_, book, ok := h.loadBook(w, r)
	if !ok {
		return
	}
	download, err := newBookPackageDownload(book)
	if err != nil {
		h.writeErr(w, r, err, "failed to prepare the download")
		return
	}
	h.sendDownload(w, r, fileDownload{
		name: download.Name, contentType: "application/zip", size: unknownSize, write: download.Write,
	})
}
