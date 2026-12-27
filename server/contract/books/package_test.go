package books_test

import (
	"archive/zip"
	"bytes"
	"mime"
	"net/http"
	"os"
	"path/filepath"
	"strings"
	"testing"

	"github.com/voilelab/plainshelf/internal/testutil"
	"github.com/voilelab/plainshelf/server/contract/apitest"
	"github.com/voilelab/plainshelf/shelf"
)

func TestAPIBookPackageReadOnlyShelf(t *testing.T) {
	env := apitest.New(t)
	book := apitest.ImportFileBook(t, env, "Novel.epub", "application/epub+zip", string(testutil.BuildTestEPUB(t)))
	apitest.PatchBook(t, env, book.Meta.ID, `{"title":"霧: 1"}`, http.StatusOK)
	apitest.ImportTextBook(t, env, "Other", "", "other.txt", "other body")

	readOnly := apitest.New(t, apitest.WithLibRoot(env.LibRoot), apitest.WithReadOnlyShelf())
	before := testutil.TreeSnapshot(t, env.LibRoot)
	url := apitest.BookURL(book.Meta.ID, "package.zip")
	rec := readOnly.Get(url)
	apitest.AssertStatus(t, rec, http.StatusOK)
	apitest.AssertContentType(t, rec, "application/zip")
	if _, params, err := mime.ParseMediaType(rec.Header().Get("Content-Disposition")); err != nil || params["filename"] != "霧- 1.bookpkg.zip" {
		t.Errorf("file name = %q (%v)", params["filename"], err)
	}

	head := readOnly.Request(http.MethodHead, url, nil)
	apitest.AssertStatus(t, head, http.StatusOK)
	if head.Body.Len() != 0 {
		t.Errorf("HEAD sent %d bytes", head.Body.Len())
	}
	if diff := testutil.SnapshotDiff(before, testutil.TreeSnapshot(t, env.LibRoot)); diff != "" {
		t.Errorf("download changed the shelf: %s", diff)
	}

	zr, err := zip.NewReader(bytes.NewReader(rec.Body.Bytes()), int64(rec.Body.Len()))
	if err != nil {
		t.Fatal(err)
	}
	dir := filepath.Base(filepath.Dir(env.BookMetaPath(t, book.Meta.ID)))
	for _, entry := range zr.File {
		if !strings.HasPrefix(entry.Name, dir+"/") {
			t.Errorf("entry %q is outside %s", entry.Name, dir)
		}
	}
	if _, err := zr.Open(dir + "/" + shelf.BookMetaFile); err != nil {
		t.Errorf("package has no book.json: %v", err)
	}
}

func TestAPIBookPackageOutsideLink(t *testing.T) {
	env := apitest.New(t)
	bookID := apitest.ImportTextBook(t, env, "Linked", "", "linked.txt", "text").Meta.ID
	if err := os.Symlink("..", filepath.Join(filepath.Dir(env.BookMetaPath(t, bookID)), "link")); err != nil {
		t.Skipf("symlinks unavailable: %v", err)
	}
	rec := env.Get(apitest.BookURL(bookID, "package.zip"))
	apitest.AssertErrorEnvelope(t, rec, http.StatusConflict, "BOOK_LINK_NOT_INSIDE",
		"the book's folder holds a symbolic link that does not lead to another place inside the book; replace or remove the link, then download again")
}
