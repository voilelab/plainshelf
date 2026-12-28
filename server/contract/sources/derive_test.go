package sources_test

import (
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/voilelab/plainshelf/internal/testutil"
	"github.com/voilelab/plainshelf/server"
	"github.com/voilelab/plainshelf/server/contract/apitest"
	"github.com/voilelab/plainshelf/shelf"
)

func importWithOriginal(t *testing.T, env *apitest.Env, filename, contentType string, data []byte) (server.Book, shelf.SourceMeta) {
	t.Helper()
	book := apitest.ImportFileBook(t, env, filename, contentType, string(data))
	sources := apitest.GetJSON[[]shelf.SourceMeta](t, env, apitest.BookURL(book.Meta.ID, "sources"))
	if len(sources) != 2 {
		t.Fatalf("sources = %+v, want the original and its conversion", sources)
	}
	return book, sources[0]
}

func deriveURL(bookID, sourceID string) string {
	return apitest.SourceURL(bookID, sourceID, "derive")
}

func TestAPIDeriveEPUBAsPlainText(t *testing.T) {
	env := apitest.New(t)
	book, original := importWithOriginal(t, env, "Novel.epub", "application/epub+zip", testutil.BuildTestEPUB(t))

	rec := env.RequestTyped(http.MethodPost, deriveURL(book.Meta.ID, original.ID), "application/json",
		strings.NewReader(`{"strategy":{"preset":"plain","include_description":false}}`))
	apitest.AssertStatus(t, rec, http.StatusCreated)
	derived := apitest.DecodeJSON[shelf.SourceMeta](t, rec)
	if derived.Format != "txt" || derived.CharCount == 0 {
		t.Fatalf("derived = %+v, want a txt source with text", derived)
	}

	after := apitest.GetJSON[server.Book](t, env, apitest.BookURL(book.Meta.ID))
	if after.Meta.CurrentSource != book.Meta.CurrentSource {
		t.Fatalf("current = %q, want it left at %q without set_current", after.Meta.CurrentSource, book.Meta.CurrentSource)
	}
	if sources := apitest.GetJSON[[]shelf.SourceMeta](t, env, apitest.BookURL(book.Meta.ID, "sources")); len(sources) != 3 {
		t.Fatalf("sources = %d, want the earlier two kept beside the new one", len(sources))
	}
}

func TestAPIDeriveEPUBSetsCurrent(t *testing.T) {
	env := apitest.New(t)
	book, original := importWithOriginal(t, env, "Comic.epub", "application/epub+zip", testutil.BuildComicTestEPUB(t, 2))

	rec := env.RequestTyped(http.MethodPost, deriveURL(book.Meta.ID, original.ID), "application/json",
		strings.NewReader(`{"strategy":{"preset":"images","include_description":false},"set_current":true}`))
	apitest.AssertStatus(t, rec, http.StatusCreated)
	derived := apitest.DecodeJSON[shelf.SourceMeta](t, rec)
	if derived.Format != "images" {
		t.Fatalf("derived = %+v, want an images source", derived)
	}
	after := apitest.GetJSON[server.Book](t, env, apitest.BookURL(book.Meta.ID))
	if after.Meta.CurrentSource != derived.ID || after.Meta.Format != "images" {
		t.Fatalf("book = %+v, want the derived images source current", after.Meta)
	}
	pages := env.Get(apitest.SourceURL(book.Meta.ID, derived.ID, "pages"))
	apitest.AssertStatus(t, pages, http.StatusOK)
}

func TestAPIDeriveCBZPages(t *testing.T) {
	env := apitest.New(t)
	archive := testutil.BuildCBZ(t, map[string][]byte{"1.png": testutil.OnePixelPNG(), "2.png": testutil.OnePixelPNG()})
	book, original := importWithOriginal(t, env, "Volume 1.cbz", "application/zip", archive)

	rec := env.Post(deriveURL(book.Meta.ID, original.ID), nil)
	apitest.AssertStatus(t, rec, http.StatusCreated)
	derived := apitest.DecodeJSON[shelf.SourceMeta](t, rec)
	if derived.Format != "images" {
		t.Fatalf("derived = %+v, want an images source", derived)
	}
	list := apitest.GetJSON[shelf.PageList](t, env, apitest.SourceURL(book.Meta.ID, derived.ID, "pages"))
	if len(list.Pages) != 2 {
		t.Fatalf("pages = %+v, want both pages of the archive", list.Pages)
	}
}

func TestAPIDeriveKeptFB2(t *testing.T) {
	for _, name := range []string{"novel.fb2", "Novel.FBZ"} {
		t.Run(name, func(t *testing.T) {
			env, only, _, _ := seedFileBooksWith(t, name, string(testutil.BuildTestFB2(t)))
			before := apitest.GetJSON[server.Book](t, env, apitest.BookURL(only.id))

			rec := env.RequestTyped(http.MethodPost, deriveURL(only.id, only.file), "application/json",
				strings.NewReader(`{"set_current":true}`))
			apitest.AssertStatus(t, rec, http.StatusCreated)
			derived := apitest.DecodeJSON[shelf.SourceMeta](t, rec)
			after := apitest.GetJSON[server.Book](t, env, apitest.BookURL(only.id))
			if derived.Format != "md" || after.Meta.CurrentSource != derived.ID || after.Meta.Format != "md" {
				t.Fatalf("derived = %+v, book = %+v, want the md source current", derived, after.Meta)
			}
			if after.Meta.ID != before.Meta.ID || after.Meta.Title != before.Meta.Title || len(after.Meta.Authors) != 0 {
				t.Fatalf("book = %+v, want its ID and metadata as before: %+v", after.Meta, before.Meta)
			}
			if got := getDownload(t, env, only.id, only.file, "Only"+shelf.OriginalFileExt(name), "application/octet-stream"); string(got) != string(testutil.BuildTestFB2(t)) {
				t.Fatal("the original changed")
			}
		})
	}
}

func TestAPIDeriveFB2Refusals(t *testing.T) {
	for _, tt := range []struct{ name, file, data, body, want string }{
		{"damaged", "novel.fb2", "<FictionBook><body>", "", "failed to convert fb2"},
		{"comic pages", "novel.fb2", string(testutil.BuildTestFB2(t)), `{"strategy":{"preset":"images","include_description":true}}`, "comic pages"},
		{"no converter", "novel.mobi", string(testutil.BuildTestFB2(t)), "", "NOT_ARCHIVE_SOURCE"},
	} {
		t.Run(tt.name, func(t *testing.T) {
			env, only, _, _ := seedFileBooksWith(t, tt.file, tt.data)
			rec := env.RequestTyped(http.MethodPost, deriveURL(only.id, only.file), "application/json", strings.NewReader(tt.body))
			apitest.AssertStatus(t, rec, http.StatusBadRequest)
			if !strings.Contains(rec.Body.String(), tt.want) {
				t.Fatalf("body = %q, want %q", rec.Body.String(), tt.want)
			}
			if sources := apitest.GetJSON[[]shelf.SourceMeta](t, env, apitest.BookURL(only.id, "sources")); len(sources) != 1 {
				t.Fatalf("sources = %+v, want only the original", sources)
			}
		})
	}
}

func TestAPIDeriveRefusesNonArchive(t *testing.T) {
	env := apitest.New(t)
	book := apitest.ImportTextBook(t, env, "Plain", "", "plain.txt", "text")

	rec := env.Post(deriveURL(book.Meta.ID, book.Meta.CurrentSource), nil)
	apitest.AssertErrorEnvelope(t, rec, http.StatusBadRequest, "NOT_ARCHIVE_SOURCE",
		"only an epub, cbz or fb2 original can be converted")
}

func TestAPIDeriveRefusesWithoutWrites(t *testing.T) {
	env := apitest.New(t)
	book, original := importWithOriginal(t, env, "Novel.epub", "application/epub+zip", testutil.BuildTestEPUB(t))

	rec := env.DoRaw(httptest.NewRequest(http.MethodPost, deriveURL(book.Meta.ID, original.ID), nil))
	if rec.Code != http.StatusUnauthorized && rec.Code != http.StatusForbidden {
		t.Fatalf("status without a token = %d, want 401 or 403", rec.Code)
	}

	env.SetReadOnly(t, true)
	rec = env.Post(deriveURL(book.Meta.ID, original.ID), nil)
	apitest.AssertStatus(t, rec, http.StatusForbidden)

	if sources := apitest.GetJSON[[]shelf.SourceMeta](t, env, apitest.BookURL(book.Meta.ID, "sources")); len(sources) != 2 {
		t.Fatalf("sources = %d after refused conversions, want 2", len(sources))
	}
}

func TestAPIDeriveComicDefaultFallsBack(t *testing.T) {
	env := apitest.New(t)
	book, original := importWithOriginal(t, env, "Novel.epub", "application/epub+zip", testutil.BuildTestEPUB(t))
	rec := env.RequestTyped(http.MethodPost, apitest.SettingURL("epub_import_strategy"), "application/json",
		strings.NewReader(`{"preset":"images","include_description":false}`))
	apitest.AssertStatus(t, rec, http.StatusNoContent)

	rec = env.Post(deriveURL(book.Meta.ID, original.ID), nil)
	apitest.AssertStatus(t, rec, http.StatusCreated)
	if derived := apitest.DecodeJSON[shelf.SourceMeta](t, rec); derived.Format != "md" {
		t.Fatalf("derived = %+v, want md when the comic default finds no pages", derived)
	}
}
