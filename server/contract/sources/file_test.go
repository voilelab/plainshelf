package sources_test

import (
	"bytes"
	"net/http"
	"strings"
	"testing"

	"github.com/voilelab/plainshelf/server"
	"github.com/voilelab/plainshelf/server/contract/apitest"
	"github.com/voilelab/plainshelf/shelf"
)

const anyFileBytes = "<script>alert(1)</script>\x00\xff"

type fileBook struct{ id, file, text string }

func seedFileBooks(t *testing.T, name string) (env *apitest.Env, only, twin, mixed fileBook) {
	t.Helper()
	return seedFileBooksWith(t, name, anyFileBytes)
}

func seedFileBooksWith(t *testing.T, name, data string) (env *apitest.Env, only, twin, mixed fileBook) {
	t.Helper()

	libRoot := t.TempDir()
	s, err := shelf.NewShelf(&shelf.ShelfConf{LibRoot: libRoot, LockMode: "none", BookCacheWriterID: "file-seed"})
	if err != nil {
		t.Fatal(err)
	}
	if err := s.WaitReady(t.Context()); err != nil {
		t.Fatal(err)
	}
	seed := func(title, text string) fileBook {
		book, err := s.NewBook(shelf.FolderPath{}, title)
		if err != nil {
			t.Fatal(err)
		}
		seeded := fileBook{id: book.ID()}
		if text != "" {
			source, err := book.NewSource(strings.NewReader(text))
			if err != nil {
				t.Fatal(err)
			}
			seeded.text = source.ID()
		}
		source, err := book.NewFileSource(name, strings.NewReader(data), shelf.NewSourceOptions{Format: shelf.BookFormatFile})
		if err != nil {
			t.Fatal(err)
		}
		seeded.file = source.ID()
		current := seeded.text
		if current == "" {
			current = seeded.file
		}
		if err := book.SetCurrentSource(current); err != nil {
			t.Fatal(err)
		}
		return seeded
	}
	only, twin, mixed = seed("Only", ""), seed("Twin", ""), seed("Mixed", "body")
	if err := s.Close(); err != nil {
		t.Fatal(err)
	}
	return apitest.New(t, apitest.WithLibRoot(libRoot)), only, twin, mixed
}

func TestAPIFileSourceDownload(t *testing.T) {
	for name, want := range map[string]string{
		"page.html": "Only.html", "scan.pdf": "Only.pdf", "README": "Only", "novel.fb2.zip": "Only.fb2.zip",
	} {
		t.Run(name, func(t *testing.T) {
			env, only, _, _ := seedFileBooks(t, name)

			if got := getDownload(t, env, only.id, only.file, want, "application/octet-stream"); string(got) != anyFileBytes {
				t.Fatalf("download = %q, want the original bytes", got)
			}
			for _, url := range []string{apitest.AssetURL(only.id, only.file, name), apitest.BookURL(only.id, "content")} {
				rec := env.Get(url)
				apitest.AssertStatus(t, rec, http.StatusOK)
				apitest.AssertContentType(t, rec, "application/octet-stream")
				assertDownloadName(t, rec, name)
				if !bytes.Equal(rec.Body.Bytes(), []byte(anyFileBytes)) {
					t.Fatalf("GET %s = %q, want the original bytes", url, rec.Body.Bytes())
				}
			}
		})
	}
}

func TestAPIFileDownloadNameClash(t *testing.T) {
	env, _, _, mixed := seedFileBooks(t, "book.txt")
	getDownload(t, env, mixed.id, mixed.text, "Mixed.txt", "text/plain; charset=utf-8")
	getDownload(t, env, mixed.id, mixed.file, "Mixed ("+mixed.file+").txt", "application/octet-stream")
}

func TestAPIFileNotCurrentBesideText(t *testing.T) {
	env, _, _, mixed := seedFileBooks(t, "book.xyz")

	rec := env.Put(apitest.SourceURL(mixed.id, mixed.file, "current"), nil)
	apitest.AssertErrorEnvelope(t, rec, http.StatusConflict, "FILE_NOT_CURRENT",
		"a file source can only be downloaded; it is current only in a book with no readable source")
	if got := apitest.CurrentSourceOf(t, env, mixed.id); got != mixed.text {
		t.Fatalf("current = %q after a refused switch, want %q", got, mixed.text)
	}
}

func TestAPIFileOnlyBookLifecycle(t *testing.T) {
	env, only, _, _ := seedFileBooks(t, "book.xyz")

	apitest.PatchBook(t, env, only.id, `{"title":"Renamed","folder":["Moved"]}`, http.StatusOK)
	apitest.AssertStatus(t, env.Delete(apitest.BookURL(only.id)), http.StatusNoContent)
	apitest.AssertStatus(t, env.Post(apitest.TrashBooksURL(only.id, "restore"), nil), http.StatusNoContent)

	book := apitest.GetJSON[server.Book](t, env, apitest.BookURL(only.id))
	if book.Meta.Title != "Renamed" || book.Meta.Format != "file" || book.Meta.CurrentSource != only.file {
		t.Fatalf("book = %+v, want the renamed book on its file source", book.Meta)
	}
	if len(book.Folder) != 1 || book.Folder[0] != "Moved" {
		t.Fatalf("folder = %v, want [Moved]", book.Folder)
	}
	if got := getDownload(t, env, only.id, only.file, "Renamed.xyz", "application/octet-stream"); string(got) != anyFileBytes {
		t.Fatalf("download after restore = %q, want the original bytes", got)
	}
}

func TestAPIFileSourceSkipsTextScans(t *testing.T) {
	env, only, twin, mixed := seedFileBooks(t, "book.xyz")

	if groups := apitest.GetJSON[[][]string](t, env, apitest.BooksURL()+"/duplicate"); len(groups) != 0 {
		t.Fatalf("duplicates = %v, want none: %s and %s share only a file name", groups, only.id, twin.id)
	}
	status := apitest.GetJSON[fingerprintStatusResponse](t, env, apitest.FingerprintStatusURL())
	if status.Total != 1 {
		t.Fatalf("fingerprint total = %d, want only the text book %s", status.Total, mixed.id)
	}
	submitted := apitest.SubmitTaskChain(t, env, apitest.ContentStatsURL(), nil, http.StatusAccepted)
	apitest.WaitForTaskChain(t, env, submitted.TaskChainID)
	if book := apitest.GetJSON[server.Book](t, env, apitest.BookURL(only.id)); book.CharCount != 0 {
		t.Fatalf("char count = %d, want 0 for a file source", book.CharCount)
	}
}
