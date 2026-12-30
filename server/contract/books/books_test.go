package books_test

import (
	"encoding/json/v2"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"slices"
	"strings"
	"testing"
	"unicode/utf8"

	"github.com/voilelab/plainshelf/server/contract/apitest"

	"github.com/voilelab/plainshelf/server"
	"github.com/voilelab/plainshelf/shelf"
)

func patchBookOK(t *testing.T, env *apitest.Env, bookID, body string) server.Book {
	t.Helper()

	return apitest.DecodeJSON[server.Book](t, apitest.PatchBook(t, env, bookID, body, http.StatusOK))
}

func TestAPIGetBooksContract(t *testing.T) {
	env := apitest.New(t)

	rec := env.Get(apitest.BooksURL())
	apitest.AssertStatus(t, rec, http.StatusOK)
	apitest.AssertJSONContentType(t, rec)
	if got := apitest.DecodeJSON[[]server.Book](t, rec); len(got) != 0 {
		t.Fatalf("empty library returned %d books", len(got))
	}

	alpha := apitest.ImportTextBook(t, env, "Alpha Tale", "/fiction/adventure", "alpha.txt", "alpha body")
	_ = apitest.ImportTextBook(t, env, "Beta Notes", "/notes", "beta.txt", "beta body")

	patchBookOK(t, env, alpha.Meta.ID,
		`{"authors":["Ada"],"tags":["contract","api"],"language":"en","comment":"needle comment"}`)

	books := apitest.GetJSON[[]server.Book](t, env, apitest.BooksURL())
	if len(books) != 2 {
		t.Fatalf("list returned %d books, want 2", len(books))
	}
	var got *server.Book
	for i := range books {
		if books[i].Meta != nil && books[i].Meta.ID == alpha.Meta.ID {
			got = &books[i]
			break
		}
	}
	if got == nil || got.Meta.Title != "Alpha Tale" {
		t.Fatalf("unexpected book meta: %#v", got)
	}
	if got.Meta.Comments != "needle comment" || got.Meta.Language != "en" {
		t.Fatalf("metadata fields not preserved in list response: %#v", got.Meta)
	}
	if len(got.Meta.Authors) != 1 || got.Meta.Authors[0] != "Ada" {
		t.Fatalf("authors = %#v, want Ada", got.Meta.Authors)
	}
	if len(got.Meta.Tags) != 2 || got.Meta.Tags[0] != "contract" || got.Meta.Tags[1] != "api" {
		t.Fatalf("tags = %#v, want contract/api", got.Meta.Tags)
	}
	if strings.Join(got.Folder, "/") != "fiction/adventure" {
		t.Fatalf("folder = %#v, want fiction/adventure", got.Folder)
	}
}

func TestAPIGetBooksCharCountContract(t *testing.T) {
	env := apitest.New(t)
	_ = apitest.ImportTextBook(t, env, "Char Count Me", "", "charcount.txt", "alpha body")

	rec := env.Get(apitest.BooksURL())
	apitest.AssertStatus(t, rec, http.StatusOK)
	if strings.Contains(rec.Body.String(), "char_count") {
		t.Fatalf("response without include=char_count must not contain char_count field: %s", rec.Body.String())
	}

	books := apitest.GetJSON[[]server.Book](t, env, apitest.BooksURL()+"?include=char_count")
	if len(books) != 1 {
		t.Fatalf("list returned %d books, want 1", len(books))
	}
	if books[0].CharCount <= 0 {
		t.Fatalf("char_count = %d, want > 0", books[0].CharCount)
	}
}

func TestAPIBookCharCountAfterSourceWrites(t *testing.T) {
	env := apitest.New(t)
	created := apitest.ImportTextBook(t, env, "Rewritten", "", "rewrite.txt", "alpha body")
	bookID := created.Meta.ID

	const rewritten = "alpha body, extended"
	wantRewritten := utf8.RuneCountInString(rewritten)

	rec := env.PatchContent(apitest.SourceURL(bookID, created.Meta.CurrentSource, "content"),
		apitest.PlainTextContentType, strings.NewReader(rewritten))
	apitest.AssertStatus(t, rec, http.StatusNoContent)
	if got := charCountByBookID(t, env)[bookID]; got != wantRewritten {
		t.Fatalf("char_count after rewriting the current source = %d, want %d", got, wantRewritten)
	}

	empty := apitest.CreateBookSource(t, env, bookID)
	apitest.AssertStatus(t, env.Put(apitest.SourceURL(bookID, empty, "current"), nil), http.StatusNoContent)
	if got := charCountByBookID(t, env)[bookID]; got != 0 {
		t.Fatalf("char_count of an empty current source = %d, want 0", got)
	}

	apitest.AssertStatus(t, env.Delete(apitest.SourceURL(bookID, empty)), http.StatusNoContent)
	if got := charCountByBookID(t, env)[bookID]; got != wantRewritten {
		t.Fatalf("char_count after deleting the current source = %d, want %d", got, wantRewritten)
	}

	clearSourceCharCount(t, env, bookID)
	apitest.AssertStatus(t, env.Post(apitest.ScansURL(), nil), http.StatusOK)
	if got := charCountByBookID(t, env)[bookID]; got != 0 {
		t.Fatalf("char_count of a cleared source = %d, want 0", got)
	}

	apitest.AssertStatus(t, env.Post(apitest.SourceURL(bookID, apitest.CurrentSourceOf(t, env, bookID), "refresh"), nil), http.StatusOK)
	if got := charCountByBookID(t, env)[bookID]; got != wantRewritten {
		t.Fatalf("char_count after the refresh route = %d, want %d", got, wantRewritten)
	}
}

func TestAPIBookCommentStoredVerbatim(t *testing.T) {
	env := apitest.New(t)
	created := apitest.ImportTextBook(t, env, "Described", "", "described.txt", "body")

	const description = "<p>第一段</p>\n\n**粗體** 與 <script>alert(1)</script>\n\n- 項目"
	body, err := json.Marshal(map[string]string{"comment": description})
	if err != nil {
		t.Fatalf("marshal patch body: %v", err)
	}

	if updated := patchBookOK(t, env, created.Meta.ID, string(body)); updated.Meta.Comments != description {
		t.Fatalf("PATCH answered comment %q, want %q", updated.Meta.Comments, description)
	}
	if fetched := apitest.GetJSON[server.Book](t, env, apitest.BookURL(created.Meta.ID)); fetched.Meta.Comments != description {
		t.Fatalf("GET answered comment %q, want %q", fetched.Meta.Comments, description)
	}

	raw, err := os.ReadFile(env.BookMetaPath(t, created.Meta.ID))
	if err != nil {
		t.Fatalf("read book.json: %v", err)
	}
	var meta shelf.BookMeta
	if err := json.Unmarshal(raw, &meta); err != nil {
		t.Fatalf("unmarshal book.json: %v", err)
	}
	if meta.Comments != description {
		t.Fatalf("book.json holds comment %q, want %q", meta.Comments, description)
	}
}

func TestAPIUpdateBookContract(t *testing.T) {
	env := apitest.New(t)
	created := apitest.ImportTextBook(t, env, "Patch Me", "old/folder", "patch.txt", "body")

	rec := apitest.PatchBook(t, env, created.Meta.ID,
		`{"title":"Patched","authors":["Author A","Author B"],"tags":["tag1"],"language":"zh-Hant","comment":"updated comment","star":5,"folder":["new","folder"]}`,
		http.StatusOK)
	apitest.AssertJSONContentType(t, rec)
	updated := apitest.DecodeJSON[server.Book](t, rec)
	if updated.Meta.Title != "Patched" || updated.Meta.Comments != "updated comment" || updated.Meta.Language != "zh-Hant" || updated.Meta.Star != 5 {
		t.Fatalf("metadata was not updated: %#v", updated.Meta)
	}
	if len(updated.Meta.Authors) != 2 || updated.Meta.Authors[1] != "Author B" {
		t.Fatalf("authors = %#v", updated.Meta.Authors)
	}
	if strings.Join(updated.Folder, "/") != "new/folder" {
		t.Fatalf("folder = %#v, want new/folder", updated.Folder)
	}

	for _, body := range []string{
		`{"unexpected":true}`,
		`{"star":6}`,
		`{"language":"!!!not-a-tag"}`,
	} {
		apitest.PatchBook(t, env, created.Meta.ID, body, http.StatusBadRequest)
	}
}

func TestAPIMoveBookNameTakenContract(t *testing.T) {
	env := apitest.New(t)
	occupant := apitest.ImportTextBook(t, env, "Same", "target", "a.txt", "occupant body")
	incoming := apitest.ImportTextBook(t, env, "Same", "source", "b.txt", "incoming body")

	updated := patchBookOK(t, env, incoming.Meta.ID, `{"folder":["target"]}`)
	if updated.Meta.ID != incoming.Meta.ID || updated.Meta.Title != "Same" || !slices.Equal(updated.Folder, []string{"target"}) {
		t.Fatalf("moved book = %+v, want the same ID and title in target", updated)
	}

	for _, id := range []string{occupant.Meta.ID, incoming.Meta.ID} {
		if got := apitest.GetJSON[server.Book](t, env, apitest.BookURL(id)); got.Meta.Title != "Same" || !slices.Equal(got.Folder, []string{"target"}) {
			t.Errorf("book %s = %+v, want Same in target", id, got)
		}
	}
}

func TestAPIBatchMoveSameNamesContract(t *testing.T) {
	env := apitest.New(t)
	ids := []string{
		apitest.ImportTextBook(t, env, "Same", "one", "a.txt", "one").Meta.ID,
		apitest.ImportTextBook(t, env, "Same", "two", "b.txt", "two").Meta.ID,
		apitest.ImportTextBook(t, env, "Same", "three", "c.txt", "three").Meta.ID,
	}

	result := waitBookBatch(t, env, map[string]any{
		"operation":     "move",
		"book_ids":      ids,
		"target_folder": []string{"target"},
	}, "completed")
	if failures, ok := result["failures"].([]any); !ok || len(failures) != 0 {
		t.Fatalf("failures = %#v, want none", result["failures"])
	}
	for _, id := range ids {
		if got := apitest.GetJSON[server.Book](t, env, apitest.BookURL(id)); got.Meta.Title != "Same" || !slices.Equal(got.Folder, []string{"target"}) {
			t.Errorf("book %s = %+v, want Same in target", id, got)
		}
	}
}

func TestAPIUnknownFieldsStayInFile(t *testing.T) {
	env := apitest.New(t)
	bookID := apitest.ImportTextBook(t, env, "Annotated", "old", "annotated.txt", "body").Meta.ID
	apitest.EditBookMetaFile(t, env, bookID, map[string]any{"shelf_mark": "B-12"})
	apitest.AssertStatus(t, env.Post(apitest.ScansURL(), nil), http.StatusOK)

	for name, rec := range map[string]*httptest.ResponseRecorder{
		"GET":   env.Get(apitest.BookURL(bookID)),
		"PATCH": apitest.PatchBook(t, env, bookID, `{"title":"Edited","folder":["new"]}`, http.StatusOK),
	} {
		apitest.AssertStatus(t, rec, http.StatusOK)
		if strings.Contains(rec.Body.String(), "shelf_mark") {
			t.Errorf("%s answered a book.json field the API does not define: %s", name, rec.Body)
		}
	}

	raw, err := os.ReadFile(env.BookMetaPath(t, bookID))
	if err != nil {
		t.Fatalf("read book.json: %v", err)
	}
	for _, want := range []string{`"title": "Edited"`, `"shelf_mark": "B-12"`} {
		if !strings.Contains(string(raw), want) {
			t.Errorf("book.json lacks %s:\n%s", want, raw)
		}
	}
}

func TestAPIUpdateBookBadBodyBeforeNotFound(t *testing.T) {
	env := apitest.New(t)
	apitest.PatchBook(t, env, "book-missing", `{"unexpected":true}`, http.StatusBadRequest)
	apitest.PatchBook(t, env, "book-missing", `{"title":"Fine"}`, http.StatusNotFound)
}

const formatReadOnlyMessage = "format follows the current source; switch the current source to change it"

func TestAPIUpdateBookFormatReadOnly(t *testing.T) {
	env := apitest.New(t)
	created := apitest.ImportTextBook(t, env, "Format Book", "shelved", "format.txt", "# Notes\n\nhello")
	bookID := created.Meta.ID
	metaPath := env.BookMetaPath(t, bookID)
	before, err := os.ReadFile(metaPath)
	if err != nil {
		t.Fatalf("read book.json: %v", err)
	}

	for _, body := range []string{
		`{"format":"md"}`,
		`{"format":"txt"}`,
		`{"format":"epub"}`,
		`{"title":"Renamed","format":"md"}`,
		`{"folder":["moved"],"format":"md"}`,
	} {
		rec := apitest.PatchBook(t, env, bookID, body, http.StatusBadRequest)
		apitest.AssertErrorEnvelope(t, rec, http.StatusBadRequest, "BOOK_FORMAT_READ_ONLY", formatReadOnlyMessage)
	}

	after, err := os.ReadFile(metaPath)
	if err != nil {
		t.Fatalf("book.json moved or vanished after a rejected PATCH: %v", err)
	}
	if string(after) != string(before) {
		t.Fatalf("book.json = %s, want it unwritten at %s", after, before)
	}

	updated := patchBookOK(t, env, bookID, `{"title":"Format Book Renamed","tags":["kept"]}`)
	if updated.Meta.Title != "Format Book Renamed" || len(updated.Meta.Tags) != 1 || updated.Meta.Format != "txt" {
		t.Fatalf("meta = %#v, want title and tags applied and format txt", updated.Meta)
	}
	if strings.Join(updated.Folder, "/") != "shelved" {
		t.Fatalf("folder = %#v, want shelved", updated.Folder)
	}
}

func stripCurrentSourceFormat(t *testing.T, env *apitest.Env, bookID string) {
	t.Helper()

	bookDir := filepath.Dir(env.BookMetaPath(t, bookID))
	metaPath := filepath.Join(bookDir, shelf.SourcesFolder, env.CurrentSourceID(t, bookID), shelf.SourceMetaFile)
	raw, err := os.ReadFile(metaPath)
	if err != nil {
		t.Fatalf("read source meta: %v", err)
	}
	var meta map[string]any
	if err := json.Unmarshal(raw, &meta); err != nil {
		t.Fatalf("decode source meta: %v", err)
	}
	delete(meta, "format")
	delete(meta, "schema_version")
	updated, err := json.Marshal(meta)
	if err != nil {
		t.Fatalf("encode source meta: %v", err)
	}
	if err := os.WriteFile(metaPath, updated, 0o644); err != nil {
		t.Fatalf("write source meta: %v", err)
	}
	apitest.AssertStatus(t, env.Post(apitest.ScansURL(), nil), http.StatusOK)
}

func TestAPIUpdateBookFormatLegacySource(t *testing.T) {
	env := apitest.New(t)
	created := apitest.ImportTextBook(t, env, "Legacy Book", "", "legacy.txt", "# Notes\n\nhello")
	bookID := created.Meta.ID
	stripCurrentSourceFormat(t, env, bookID)

	if updated := patchBookOK(t, env, bookID, `{"format":"md"}`); updated.Meta.Format != "md" {
		t.Fatalf("format = %q, want md on a legacy current source", updated.Meta.Format)
	}
	if fetched := apitest.GetJSON[server.Book](t, env, apitest.BookURL(bookID)); fetched.Meta.Format != "md" {
		t.Fatalf("format = %q, want md after GET", fetched.Meta.Format)
	}

	rec := apitest.PatchBook(t, env, bookID, `{"format":"epub"}`, http.StatusBadRequest)
	apitest.AssertErrorEnvelope(t, rec, http.StatusBadRequest, "INVALID_BOOK_FORMAT", `format must be "txt", "md" or "images"`)

	if reverted := patchBookOK(t, env, bookID, `{"format":"txt"}`); reverted.Meta.Format != "txt" {
		t.Fatalf("format = %q, want txt after switching back", reverted.Meta.Format)
	}
}

func TestAPIUpdateBookIdentifiersContract(t *testing.T) {
	env := apitest.New(t)
	created := apitest.ImportTextBook(t, env, "Identifiers Book", "identifiers/folder", "identifiers.txt", "body")
	bookID := created.Meta.ID

	updated := patchBookOK(t, env, bookID, `{"identifiers":{"isbn":"978-0-13-468599-1","douban":"123"}}`)
	if updated.Meta.Identifiers["isbn"] != "978-0-13-468599-1" || updated.Meta.Identifiers["douban"] != "123" {
		t.Fatalf("identifiers not set in PATCH response: %#v", updated.Meta.Identifiers)
	}

	fetched := apitest.GetJSON[server.Book](t, env, apitest.BookURL(bookID))
	if fetched.Meta.Identifiers["isbn"] != "978-0-13-468599-1" || fetched.Meta.Identifiers["douban"] != "123" {
		t.Fatalf("identifiers not set after GET: %#v", fetched.Meta.Identifiers)
	}

	replaced := patchBookOK(t, env, bookID, `{"identifiers":{"isbn":"999"}}`)
	if replaced.Meta.Identifiers["isbn"] != "999" {
		t.Fatalf("identifiers isbn not replaced: %#v", replaced.Meta.Identifiers)
	}
	if _, ok := replaced.Meta.Identifiers["douban"]; ok {
		t.Fatalf("expected douban identifier to be gone after full replace, got: %#v", replaced.Meta.Identifiers)
	}

	untouched := patchBookOK(t, env, bookID, `{"title":"Identifiers Book Renamed"}`)
	if untouched.Meta.Title != "Identifiers Book Renamed" {
		t.Fatalf("title not updated: %#v", untouched.Meta)
	}
	if untouched.Meta.Identifiers["isbn"] != "999" {
		t.Fatalf("identifiers should be unchanged when omitted from PATCH body: %#v", untouched.Meta.Identifiers)
	}

	cleared := patchBookOK(t, env, bookID, `{"identifiers":{}}`)
	if len(cleared.Meta.Identifiers) != 0 {
		t.Fatalf("expected identifiers to be cleared, got: %#v", cleared.Meta.Identifiers)
	}

	apitest.PatchBook(t, env, bookID, `{"identifiers":{"":"x"}}`, http.StatusBadRequest)
}

func removeSourceFolder(t *testing.T, env *apitest.Env, bookID, sourceID string) {
	t.Helper()

	bookDir := filepath.Dir(env.BookMetaPath(t, bookID))
	if err := os.RemoveAll(filepath.Join(bookDir, shelf.SourcesFolder, sourceID)); err != nil {
		t.Fatalf("remove source folder: %v", err)
	}
}

func TestAPIDanglingCurrentSourceFallback(t *testing.T) {
	env := apitest.New(t)
	created := apitest.ImportTextBook(t, env, "Dangling Current Source", "", "dangle.txt", "surviving body")
	survivingID := created.Meta.CurrentSource

	danglingID := apitest.CreateBookSource(t, env, created.Meta.ID)
	rec := env.Put(apitest.SourceURL(created.Meta.ID, danglingID, "current"), nil)
	apitest.AssertStatus(t, rec, http.StatusNoContent)

	removeSourceFolder(t, env, created.Meta.ID, danglingID)

	content := env.Get(apitest.BookURL(created.Meta.ID, "content"))
	apitest.AssertStatus(t, content, http.StatusOK)
	if body := content.Body.String(); !strings.Contains(body, "surviving body") {
		t.Fatalf("content = %q, want the surviving source's text", body)
	}

	if got := apitest.CurrentSourceOf(t, env, created.Meta.ID); got != danglingID {
		t.Fatalf("current_source = %q, want reads to leave it at %q", got, danglingID)
	}
	if ids := apitest.SourceIDs(t, env, created.Meta.ID); !slices.Equal(ids, []string{survivingID}) {
		t.Fatalf("sources = %#v, want only %q", ids, survivingID)
	}
}

func TestAPIBookWithoutAnySourceReturns404(t *testing.T) {
	env := apitest.New(t)
	created := apitest.ImportTextBook(t, env, "Sourceless Book", "", "gone.txt", "body")

	removeSourceFolder(t, env, created.Meta.ID, created.Meta.CurrentSource)

	apitest.AssertStatus(t, env.Get(apitest.BookURL(created.Meta.ID, "content")), http.StatusNotFound)

	apitest.AssertStatus(t, env.Get(apitest.BookURL(created.Meta.ID)), http.StatusOK)
}
