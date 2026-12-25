package books_test

import (
	"bytes"
	"net/http"
	"os"
	"path/filepath"
	"strings"
	"testing"

	"golang.org/x/text/encoding/charmap"

	"github.com/voilelab/plainshelf/internal/testutil"
	"github.com/voilelab/plainshelf/server"
	"github.com/voilelab/plainshelf/server/contract/apitest"
	"github.com/voilelab/plainshelf/shelf"
)

func fb2File(t *testing.T, name string) string {
	t.Helper()
	data := testutil.BuildTestFB2(t)
	if name == "Novel.fb2" {
		return string(data)
	}
	return string(testutil.BuildCBZ(t, map[string][]byte{"inner.fb2": data}))
}

func assertFB2Book(t *testing.T, env *apitest.Env, bookID, title, original string) {
	t.Helper()
	book := apitest.GetJSON[server.Book](t, env, apitest.BookURL(bookID))
	meta := book.Meta
	if meta.Title != title || meta.Format != "md" || meta.Language != "en" || strings.Join(meta.Authors, "|") != "Anna Petrova" {
		t.Fatalf("book = %+v, want the FB2 metadata titled %q", meta, title)
	}
	if meta.Series == nil || meta.Series.Name != "Roads" || meta.Series.Index != 2 {
		t.Fatalf("series = %+v, want Roads 2", meta.Series)
	}
	cover := env.Get(apitest.BookURL(bookID, "cover"))
	apitest.AssertStatus(t, cover, http.StatusOK)

	sources := apitest.GetJSON[[]shelf.SourceMeta](t, env, apitest.BookURL(bookID, "sources"))
	if len(sources) != 2 || sources[0].Format != "file" || sources[1].ID != meta.CurrentSource {
		t.Fatalf("sources = %+v, want the original and a current conversion", sources)
	}
	if got := env.Get(apitest.SourceURL(bookID, sources[0].ID, "download")).Body.String(); got != original {
		t.Fatal("the kept original differs from the imported file")
	}
	content := env.Get(apitest.BookURL(bookID, "content")).Body.String()
	for _, want := range []string{"## Departure\n\nShe was *very* **late**.", "![A map](assets/img-0001.png)", "## Arrival\n\nIt rained."} {
		if !strings.Contains(content, want) {
			t.Fatalf("content = %q, want %q", content, want)
		}
	}
	image := env.Get(apitest.AssetURL(bookID, meta.CurrentSource, "img-0001.png"))
	if !bytes.Equal(image.Body.Bytes(), testutil.OnePixelPNG()) {
		t.Fatal("the illustration was not stored")
	}
}

func TestAPIImportFB2(t *testing.T) {
	for _, name := range []string{"Novel.fb2", "Novel.fb2.zip", "Novel.FBZ"} {
		t.Run(name, func(t *testing.T) {
			env := apitest.New(t)
			data := fb2File(t, name)

			rec := apitest.PostBookImport(t, env, apitest.BookUpload(name, "", data, [2]string{"title", "Novel"}))
			apitest.AssertStatus(t, rec, http.StatusCreated)
			assertFB2Book(t, env, apitest.DecodeJSON[server.Book](t, rec).Meta.ID, "North Road", data)

			rec = apitest.PostBookImport(t, env, apitest.BookUpload(name, "", data, [2]string{"title", "Mine"}))
			apitest.AssertStatus(t, rec, http.StatusCreated)
			assertFB2Book(t, env, apitest.DecodeJSON[server.Book](t, rec).Meta.ID, "Mine", data)

			path := filepath.Join(t.TempDir(), name)
			if err := os.WriteFile(path, []byte(data), 0o644); err != nil {
				t.Fatal(err)
			}
			book, err := env.App.ImportFromLocalPath(apitest.DefaultShelfID, path, nil, "")
			if err != nil {
				t.Fatal(err)
			}
			assertFB2Book(t, env, book.ID(), "North Road", data)
		})
	}
}

func TestAPIImportFB2Windows1251(t *testing.T) {
	env := apitest.New(t)
	data, err := charmap.Windows1251.NewEncoder().String(`<?xml version="1.0" encoding="windows-1251"?><FictionBook><description><title-info><book-title>Дорога</book-title></title-info></description><body><section><title><p>Глава</p></title><p>Шёл дождь.</p></section></body></FictionBook>`)
	if err != nil {
		t.Fatal(err)
	}
	book := apitest.ImportFileBook(t, env, "a.fb2", "", data)
	content := env.Get(apitest.BookURL(book.Meta.ID, "content")).Body.String()
	if book.Meta.Title != "Дорога" || content != "# Дорога\n\n## Глава\n\nШёл дождь." {
		t.Fatalf("title = %q, content = %q", book.Meta.Title, content)
	}
}

func TestAPIImportFB2Strategy(t *testing.T) {
	env := apitest.New(t)
	data := fb2File(t, "Novel.fb2")
	upload := func(strategy string) (int, string) {
		rec := apitest.PostBookImport(t, env, apitest.BookUpload("Novel.fb2", "", data, [2]string{"strategy", strategy}))
		if rec.Code != http.StatusCreated {
			return rec.Code, rec.Body.String()
		}
		return rec.Code, apitest.DecodeJSON[server.Book](t, rec).Meta.Format
	}
	if code, format := upload(`{"preset":"plain","include_description":false}`); code != http.StatusCreated || format != "txt" {
		t.Fatalf("plain = %d %q, want a txt book", code, format)
	}
	if code, body := upload(`{"preset":"images","include_description":false}`); code != http.StatusBadRequest || !strings.Contains(body, "comic pages") {
		t.Fatalf("images = %d %q, want a refusal", code, body)
	}
	rec := env.RequestTyped(http.MethodPost, apitest.SettingURL("epub_import_strategy"), "application/json",
		strings.NewReader(`{"preset":"images","include_description":false}`))
	apitest.AssertStatus(t, rec, http.StatusNoContent)
	if code, format := upload(""); code != http.StatusCreated || format != "md" {
		t.Fatalf("comic default = %d %q, want an md book", code, format)
	}
}

func TestAPIImportDamagedFB2(t *testing.T) {
	env := apitest.New(t)
	valid := fb2File(t, "Novel.fb2")
	damaged := valid[:len(valid)/2]
	book := apitest.ImportFileBook(t, env, "Novel.fb2", "", damaged)
	sources := apitest.GetJSON[[]shelf.SourceMeta](t, env, apitest.BookURL(book.Meta.ID, "sources"))
	if book.Meta.Title != "Novel" || book.Meta.Format != "file" || len(sources) != 1 || sources[0].ID != book.Meta.CurrentSource {
		t.Fatalf("book = %+v, sources = %+v, want only the original", book.Meta, sources)
	}
	if !strings.Contains(sources[0].Comment, "could not be converted") {
		t.Fatalf("comment = %q, want the reason there is no readable copy", sources[0].Comment)
	}
	if got := env.Get(apitest.SourceURL(book.Meta.ID, sources[0].ID, "download")).Body.String(); got != damaged {
		t.Fatal("the kept original differs from the imported file")
	}
}
