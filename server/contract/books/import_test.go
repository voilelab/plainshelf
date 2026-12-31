package books_test

import (
	"maps"
	"net/http"
	"strconv"
	"strings"
	"testing"
	"unicode/utf8"

	"github.com/voilelab/plainshelf/server/contract/apitest"

	"github.com/voilelab/plainshelf/internal/testutil"
	"github.com/voilelab/plainshelf/server"
	"golang.org/x/text/encoding/japanese"
)

func TestAPIImportBookContract(t *testing.T) {
	env := apitest.New(t)

	created := apitest.ImportTextBook(t, env, "Imported Book", " /inbox/txt/ ", "upload.txt", "hello world")
	if created.Meta == nil || created.Meta.ID == "" || created.Meta.Title != "Imported Book" {
		t.Fatalf("unexpected imported book meta: %#v", created.Meta)
	}
	if strings.Join(created.Folder, "/") != "inbox/txt" {
		t.Fatalf("folder = %#v, want inbox/txt", created.Folder)
	}
	if created.Meta.CurrentSource == "" {
		t.Fatal("import response missing current_source")
	}

	rec := apitest.PostBookImport(t, env, apitest.FormUpload{
		Fields:    [][2]string{{"title", "Missing File"}},
		FileField: "file",
	})
	apitest.AssertStatus(t, rec, http.StatusBadRequest)

	rec = apitest.PostBookImport(t, env, apitest.BookUpload("book.doc", "text/plain", "not a supported upload"))
	apitest.AssertStatus(t, rec, http.StatusBadRequest)
}

func TestAPIImportUnsupportedEncodingContract(t *testing.T) {
	env := apitest.New(t)

	shiftJIS, err := japanese.ShiftJIS.NewEncoder().String(
		"これは日本語のテキストです。文字化けのテスト。")
	if err != nil {
		t.Fatalf("failed to encode Shift-JIS fixture: %v", err)
	}

	rec := apitest.PostBookImport(t, env, apitest.BookUpload("novel.txt", apitest.PlainTextContentType, shiftJIS))
	apitest.AssertStatus(t, rec, http.StatusBadRequest)
	if body := rec.Body.String(); !strings.Contains(body, "SHIFT_JIS") {
		t.Fatalf("400 body = %q, want it to name the detected encoding SHIFT_JIS", body)
	}
}

func TestAPIImportStripsBOMContract(t *testing.T) {
	env := apitest.New(t)

	book := apitest.ImportTextBook(t, env, "BOM Book", "", "bom.txt", "hello world")
	const wantContent = "hello world\n世界"

	rec := env.Get(apitest.BookURL(book.Meta.ID, "content"))
	apitest.AssertStatus(t, rec, http.StatusOK)
	content := rec.Body.String()
	if strings.HasPrefix(content, "\ufeff") {
		t.Fatalf("stored content still starts with a BOM: %q", content)
	}
	if content != wantContent {
		t.Fatalf("content = %q, want %q", content, wantContent)
	}

	books := apitest.GetJSON[[]server.Book](t, env, apitest.BooksURL()+"?include=char_count")
	var charCount int
	var found bool
	for _, b := range books {
		if b.Meta != nil && b.Meta.ID == book.Meta.ID {
			charCount = b.CharCount
			found = true
			break
		}
	}
	if !found {
		t.Fatalf("imported book %s missing from listing", book.Meta.ID)
	}
	if want := utf8.RuneCountInString(wantContent); charCount != want {
		t.Fatalf("char_count = %d, want %d (BOM must not be counted)", charCount, want)
	}
}

func TestAPIImportMarkdownBookContract(t *testing.T) {
	env := apitest.New(t)

	const markdown = "# Notes\n\nhello markdown"
	var markdownBook server.Book
	for _, tc := range []struct{ name, filename, contentType string }{
		{"markdown content type", "notes.md", "text/markdown; charset=utf-8"},
		{"text/plain content type", "plain-notes.md", apitest.PlainTextContentType},
		{"no content type", "no-content-type.md", ""},
		{"legacy x-markdown content type", "legacy-notes.md", "text/x-markdown; charset=utf-8"},
	} {
		imported := apitest.ImportFileBook(t, env, tc.filename, tc.contentType, markdown)
		if imported.Meta == nil || imported.Meta.Format != "md" {
			t.Fatalf("%s: unexpected imported book meta: %#v", tc.name, imported.Meta)
		}
		if markdownBook.Meta == nil {
			markdownBook = imported
		}
	}

	txtBook := apitest.ImportTextBook(t, env, "Plain Text", "", "plain.txt", "hello world")
	if txtBook.Meta == nil || txtBook.Meta.Format != "txt" {
		t.Fatalf("unexpected imported book meta: %#v", txtBook.Meta)
	}

	for _, imported := range []struct {
		book server.Book
		want string
	}{
		{markdownBook, "md"},
		{txtBook, "txt"},
	} {
		sourceMeta := apitest.GetJSON[map[string]any](t, env,
			apitest.SourceURL(imported.book.Meta.ID, imported.book.Meta.CurrentSource))
		if sourceMeta["format"] != imported.want || sourceMeta["schema_version"] != float64(1) {
			t.Fatalf("source meta = %#v, want schema 1 format %s", sourceMeta, imported.want)
		}
	}

	contentRec := env.Get(apitest.BookURL(markdownBook.Meta.ID, "content"))
	apitest.AssertStatus(t, contentRec, http.StatusOK)
	apitest.AssertContentType(t, contentRec, apitest.PlainTextContentType)
	if got := contentRec.Body.String(); got != markdown {
		t.Fatalf("content = %q, want raw markdown source", got)
	}
}

func TestAPIImportEPUBBookContract(t *testing.T) {
	env := apitest.New(t)
	archive := string(testutil.BuildTestEPUB(t))

	imported := apitest.ImportFileBook(t, env, "three-body.epub", "application/epub+zip", archive)
	if imported.Meta == nil {
		t.Fatal("import response missing meta")
	}

	if imported.Meta.Title != testutil.TestEPUBTitle {
		t.Fatalf("title = %q, want %q", imported.Meta.Title, testutil.TestEPUBTitle)
	}

	if imported.Meta.Format != "md" {
		t.Fatalf("format = %q, want md", imported.Meta.Format)
	}
	if len(imported.Meta.Authors) != 1 || imported.Meta.Authors[0] != "林望舒" {
		t.Fatalf("authors = %#v, want [林望舒]", imported.Meta.Authors)
	}
	if imported.Meta.Language != "zh-Hant" {
		t.Fatalf("language = %q, want zh-Hant", imported.Meta.Language)
	}

	if imported.Meta.Comments != "一部關於旅途的短篇小說。" {
		t.Fatalf("comments = %q, want the epub description", imported.Meta.Comments)
	}
	if got := imported.Meta.Identifiers["isbn"]; got != "urn:isbn:9781234567897" {
		t.Fatalf("identifiers[isbn] = %q", got)
	}
	if imported.Meta.Cover == "" {
		t.Fatal("imported book has no cover")
	}
	if imported.Meta.CurrentSource == "" {
		t.Fatal("imported book has no current source")
	}

	rec := env.Get(apitest.BookURL(imported.Meta.ID, "content"))
	apitest.AssertStatus(t, rec, http.StatusOK)
	content := rec.Body.String()
	for _, want := range []string{
		"# " + testutil.TestEPUBTitle,
		"一部關於旅途的短篇小說。",
		"## 啟程",
		"他走出了車站。",
		"## 歸途",
		"回程的路上。",
	} {
		if !strings.Contains(content, want) {
			t.Fatalf("content is missing %q:\n%s", want, content)
		}
	}

	if strings.Contains(content, "第一章") || strings.Contains(content, "第二章") {
		t.Fatalf("content still contains in-document headings:\n%s", content)
	}

	rec = env.Get(apitest.SourceURL(imported.Meta.ID, imported.Meta.CurrentSource))
	apitest.AssertStatus(t, rec, http.StatusOK)
	apitest.AssertJSONContentType(t, rec)
	assertSourceFormat(t, apitest.DecodeJSON[map[string]any](t, rec), "md")

	rec = env.Get(apitest.BookURL(imported.Meta.ID, "cover"))
	apitest.AssertStatus(t, rec, http.StatusOK)
	if rec.Body.Len() == 0 {
		t.Fatal("cover endpoint returned an empty body")
	}
}

func TestAPIImportEPUBBookStrategyContract(t *testing.T) {
	env := apitest.New(t)
	archive := string(testutil.BuildTestEPUB(t))

	plain := apitest.ImportEPUBWithStrategy(t, env, "plain.epub", archive,
		`{"preset":"plain","include_description":false}`)
	if plain.Meta.Format != "txt" {
		t.Fatalf("format = %q, want txt for the plain preset", plain.Meta.Format)
	}

	rec := env.Get(apitest.BookURL(plain.Meta.ID, "content"))
	apitest.AssertStatus(t, rec, http.StatusOK)
	content := rec.Body.String()
	if strings.Contains(content, "#") {
		t.Fatalf("plain preset emitted markdown markers:\n%s", content)
	}
	if strings.Contains(content, "一部關於旅途的短篇小說。") {
		t.Fatalf("include_description=false still wrote the description into the text:\n%s", content)
	}
	if !strings.Contains(content, "啟程") {
		t.Fatalf("plain preset lost the chapter titles:\n%s", content)
	}

	plainSourceMeta := apitest.GetJSON[map[string]any](t, env, apitest.SourceURL(plain.Meta.ID, plain.Meta.CurrentSource))
	assertSourceFormat(t, plainSourceMeta, "txt")
}

func assertSourceFormat(t *testing.T, sourceMeta map[string]any, wantFormat string) {
	t.Helper()

	if format, _ := sourceMeta["format"].(string); format != wantFormat {
		t.Fatalf("source format = %q, want %s", format, wantFormat)
	}
	if version, _ := sourceMeta["schema_version"].(float64); version != 1 {
		t.Fatalf("source schema_version = %v, want 1", sourceMeta["schema_version"])
	}
	if _, ok := sourceMeta["split_config"]; ok {
		t.Fatalf("imported source wrote split_config = %#v, want it absent", sourceMeta["split_config"])
	}
}

func TestAPIImportTextWithoutTitle(t *testing.T) {
	env := apitest.New(t)
	book := apitest.ImportFileBook(t, env, "plain.txt", "text/plain", "hello")
	if book.Meta.Title != "plain.txt" {
		t.Fatalf("title = %q, want the file name", book.Meta.Title)
	}
}

func TestAPIImportRejectionMessages(t *testing.T) {
	env := apitest.New(t)
	for _, tc := range []struct{ strategy, want string }{
		{`{"preset":"custom"}`, "unsupported epub import preset: \"custom\"\n"},
		{`{`, "invalid strategy field\n"},
	} {
		t.Run(tc.strategy, func(t *testing.T) {
			upload := apitest.BookUpload("a.epub", "application/epub+zip", "not a book", [2]string{"strategy", tc.strategy})
			rec := apitest.PostBookImport(t, env, upload)
			apitest.AssertStatus(t, rec, http.StatusBadRequest)
			if rec.Body.String() != tc.want {
				t.Fatalf("body = %q, want %q", rec.Body.String(), tc.want)
			}
		})
	}
}

func TestAPIImportFailureCodes(t *testing.T) {
	shiftJIS, err := japanese.ShiftJIS.NewEncoder().String("これは日本語のテキストです。文字化けのテスト。")
	if err != nil {
		t.Fatal(err)
	}
	pages := map[string][]byte{}
	for i := range 2001 {
		pages[strconv.Itoa(i)+".png"] = nil
	}
	env := apitest.New(t)
	for _, tc := range []struct {
		name, filename, media, body, strategy string
		code, message                         string
		params                                map[string]string
	}{
		{"damaged epub", "a.epub", "application/epub+zip", "not a book", "", "IMPORT_FILE_DAMAGED", "failed to import epub: ", nil},
		{"damaged cbz", "a.cbz", "application/zip", "not a book", "", "IMPORT_FILE_DAMAGED", "failed to import cbz: ", nil},
		{"broken cbz page", "a.cbz", "application/zip", string(testutil.BuildCBZ(t, map[string][]byte{"1.jpg": []byte("broken")})), "", "IMPORT_FILE_DAMAGED", "failed to import cbz: ", nil},
		{"damaged pdf", "a.pdf", "application/pdf", "not a book", "", "IMPORT_FILE_DAMAGED", "failed to import pdf: ", nil},
		{"too many pages", "a.cbz", "application/zip", string(testutil.BuildCBZ(t, pages)), "", "IMPORT_CONTENT_TOO_LARGE", "failed to import cbz: ", nil},
		{"prose as comic", "a.epub", "application/epub+zip", string(testutil.BuildTestEPUB(t)), `{"preset":"images"}`, "IMPORT_NOT_COMIC", "failed to import epub: ", nil},
		{"unsupported type", "a.doc", "text/plain", "text", "", "IMPORT_UNSUPPORTED_TYPE", "book file must be one of: ", nil},
		{"unsupported encoding", "a.txt", "text/plain", shiftJIS, "", "IMPORT_UNSUPPORTED_ENCODING", "unsupported text encoding: SHIFT_JIS", map[string]string{"encoding": "SHIFT_JIS"}},
	} {
		t.Run(tc.name, func(t *testing.T) {
			rec := apitest.PostBookImport(t, env, apitest.BookUpload(tc.filename, tc.media, tc.body, [2]string{"strategy", tc.strategy}))
			apitest.AssertStatus(t, rec, http.StatusBadRequest)
			apitest.AssertJSONContentType(t, rec)
			got := apitest.DecodeJSON[apitest.ErrorEnvelope](t, rec).Error
			if got.Code != tc.code || !strings.HasPrefix(got.Message, tc.message) || !maps.Equal(got.Params, tc.params) {
				t.Fatalf("error = %+v, want code %s, message prefix %q, params %v", got, tc.code, tc.message, tc.params)
			}
		})
	}
}
