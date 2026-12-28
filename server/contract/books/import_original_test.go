package books_test

import (
	"io"
	"net/http"
	"os"
	"path/filepath"
	"strings"
	"testing"

	"github.com/voilelab/plainshelf/server"
	"github.com/voilelab/plainshelf/server/contract/apitest"
	"github.com/voilelab/plainshelf/shelf"
)

const originalBytes = "TPZ3\x00\xff DRM-protected bytes\r\n\x1a"

var originalExts = []string{
	".mobi", ".prc", ".azw", ".azw3", ".azw4", ".kfx",
	".fb2", ".fb2.zip", ".fbz",
	".kepub",
	".cbr", ".cb7", ".cbt",
	".djvu", ".docx",
}

func assertOriginalOnly(t *testing.T, env *apitest.Env, bookID, title, ext string) {
	t.Helper()

	book := apitest.GetJSON[server.Book](t, env, apitest.BookURL(bookID))
	if book.Meta.Title != title || book.Meta.Format != "file" {
		t.Fatalf("book = %+v, want a file book titled %q", book.Meta, title)
	}
	sources := apitest.GetJSON[[]shelf.SourceMeta](t, env, apitest.BookURL(bookID, "sources"))
	if len(sources) != 1 || sources[0].Format != "file" || sources[0].ID != book.Meta.CurrentSource {
		t.Fatalf("sources = %+v, want one current file source", sources)
	}
	rec := env.Get(apitest.SourceURL(bookID, sources[0].ID, "download"))
	apitest.AssertStatus(t, rec, http.StatusOK)
	if rec.Body.String() != originalBytes {
		t.Fatalf("download = %q, want the original bytes", rec.Body.String())
	}
	if got := rec.Header().Get("Content-Disposition"); !strings.Contains(got, title+ext) {
		t.Fatalf("Content-Disposition = %q, want the name %q", got, title+ext)
	}
}

func TestAPIImportOriginal(t *testing.T) {
	for _, ext := range append([]string{".FB2.Zip", ".AZW3"}, originalExts...) {
		t.Run(ext, func(t *testing.T) {
			env := apitest.New(t)
			book := apitest.ImportFileBook(t, env, "Vol.1"+ext, "application/x-unknown", originalBytes)
			assertOriginalOnly(t, env, book.Meta.ID, "Vol.1", ext)
		})
	}
}

func TestLocalOriginalImport(t *testing.T) {
	env := apitest.New(t)
	dir := t.TempDir()
	for _, ext := range originalExts {
		t.Run(ext, func(t *testing.T) {
			path := filepath.Join(dir, "Vol.1"+ext)
			if err := os.WriteFile(path, []byte(originalBytes), 0o644); err != nil {
				t.Fatal(err)
			}
			book, err := env.App.ImportFromLocalPath(apitest.DefaultShelfID, path, nil, "")
			if err != nil {
				t.Fatal(err)
			}
			assertOriginalOnly(t, env, book.ID(), "Vol.1", ext)
		})
	}
}

func TestAPIImportOriginalGivenTitle(t *testing.T) {
	env := apitest.New(t)
	rec := apitest.PostBookImport(t, env, apitest.BookUpload("a.fb2.zip", "application/zip", originalBytes, [2]string{"title", "Mine"}))
	apitest.AssertStatus(t, rec, http.StatusCreated)
	assertOriginalOnly(t, env, apitest.DecodeJSON[server.Book](t, rec).Meta.ID, "Mine", ".fb2.zip")
}

func TestImportRejectsUnlistedFiles(t *testing.T) {
	env := apitest.New(t)
	dir := t.TempDir()
	for _, name := range []string{"a.zip", "a.doc", "a.docm", "a.html", "a.fb2.7z", "a"} {
		t.Run(name, func(t *testing.T) {
			rec := apitest.PostBookImport(t, env, apitest.BookUpload(name, "application/octet-stream", originalBytes))
			apitest.AssertStatus(t, rec, http.StatusBadRequest)
			path := filepath.Join(dir, name)
			if err := os.WriteFile(path, []byte(originalBytes), 0o644); err != nil {
				t.Fatal(err)
			}
			if _, err := env.App.ImportFromLocalPath(apitest.DefaultShelfID, path, nil, ""); err == nil {
				t.Fatal("ImportFromLocalPath accepted an unlisted file type")
			}
		})
	}
	assertNoBookPackages(t, env)
}

func TestAPIImportOriginalAboveText(t *testing.T) {
	t.Setenv("TMPDIR", t.TempDir())
	env := apitest.New(t)
	body, contentType := streamedUpload(t, "big.cbr", "", 0, io.LimitReader(zeroReader{}, apitest.MaxTextUploadSize+1))
	rec := env.RequestTyped(http.MethodPost, apitest.ShelfURL("books", "import"), contentType, body)
	apitest.AssertStatus(t, rec, http.StatusCreated)
}
