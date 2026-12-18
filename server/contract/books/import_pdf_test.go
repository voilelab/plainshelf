package books_test

import (
	"bytes"
	"io"
	"net/http"
	"net/url"
	"os"
	"path/filepath"
	"strings"
	"testing"

	"github.com/voilelab/plainshelf/server"
	"github.com/voilelab/plainshelf/server/contract/apitest"
	"github.com/voilelab/plainshelf/server/task"
	"github.com/voilelab/plainshelf/shelf"
)

const testPDF = "%PDF-1.4\n%\xe2\xe3\xcf\xd3\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n"

func importPDF(t *testing.T, env *apitest.Env, filename string) (server.Book, shelf.SourceMeta) {
	t.Helper()
	book := apitest.ImportFileBook(t, env, filename, "application/pdf", testPDF)
	source := apitest.GetJSON[shelf.SourceMeta](t, env, apitest.SourceURL(book.Meta.ID, book.Meta.CurrentSource))
	return book, source
}

func TestAPIImportPDF(t *testing.T) {
	for _, media := range []string{"application/pdf", "application/x-pdf", "application/octet-stream", ""} {
		t.Run(media, func(t *testing.T) {
			env := apitest.New(t)
			book := apitest.ImportFileBook(t, env, "Field Notes.PDF", media, testPDF)
			if book.Meta.Format != "pdf" || book.Meta.Title != "Field Notes" || book.Meta.CurrentSource == "" {
				t.Fatalf("book = %+v, want a pdf book titled from the file name", book.Meta)
			}
			source := apitest.GetJSON[shelf.SourceMeta](t, env, apitest.SourceURL(book.Meta.ID, book.Meta.CurrentSource))
			if source.Format != "pdf" || source.CharCount != 0 || source.SchemaVersion != 1 {
				t.Fatalf("source = %+v, want format pdf, char_count 0, schema v1", source)
			}

			content := env.Get(apitest.SourceURL(book.Meta.ID, source.ID, "content"))
			apitest.AssertStatus(t, content, http.StatusOK)
			if content.Body.String() != "Field Notes.pdf\n" {
				t.Fatalf("source.txt = %q, want one line naming the stored file", content.Body.String())
			}

			asset := env.Get(apitest.AssetURL(book.Meta.ID, source.ID, url.PathEscape("Field Notes.pdf")))
			apitest.AssertStatus(t, asset, http.StatusOK)
			if got := asset.Header().Get("Content-Type"); got != "application/pdf" {
				t.Fatalf("Content-Type = %q, want application/pdf", got)
			}
			if asset.Body.String() != testPDF {
				t.Fatalf("asset bytes differ from the upload")
			}
		})
	}
}

func TestAPIPDFBookContentIsOriginal(t *testing.T) {
	env := apitest.New(t)
	book, _ := importPDF(t, env, "paper.pdf")
	rec := env.Get(apitest.BookURL(book.Meta.ID, "content"))
	apitest.AssertStatus(t, rec, http.StatusOK)
	if got := rec.Header().Get("Content-Type"); got != "application/pdf" {
		t.Fatalf("Content-Type = %q, want application/pdf", got)
	}
	if rec.Body.String() != testPDF {
		t.Fatal("book content differs from the uploaded PDF")
	}
}

func TestAPIImportPDFTitleAndFolder(t *testing.T) {
	env := apitest.New(t)
	rec := apitest.PostBookImport(t, env, apitest.BookUpload("paper.pdf", "application/pdf", testPDF,
		[2]string{"title", "My paper"}, [2]string{"folder", "Papers"}))
	apitest.AssertStatus(t, rec, http.StatusCreated)
	book := apitest.DecodeJSON[server.Book](t, rec)
	if book.Meta.Title != "My paper" || strings.Join(book.Folder, "/") != "Papers" {
		t.Fatalf("book = %+v, want the given title and folder", book)
	}
}

func TestAPIImportPDFAssetNameFallback(t *testing.T) {
	env := apitest.New(t)
	book, source := importPDF(t, env, "a:b?.pdf")
	content := env.Get(apitest.SourceURL(book.Meta.ID, source.ID, "content"))
	if content.Body.String() != "book.pdf\n" {
		t.Fatalf("source.txt = %q, want the portable fallback name", content.Body.String())
	}
	apitest.AssertStatus(t, env.Get(apitest.AssetURL(book.Meta.ID, source.ID, "book.pdf")), http.StatusOK)
}

func TestAPIImportPDFRejectsFake(t *testing.T) {
	env := apitest.New(t)
	for _, tc := range []struct{ name, media, body, want string }{
		{"text renamed", "application/pdf", "just some text", "failed to import pdf"},
		{"empty", "application/pdf", "", "failed to import pdf"},
		{"zip renamed", "application/pdf", "PK\x03\x04", "failed to import pdf"},
		{"wrong media type", "text/plain", testPDF, "application/pdf"},
	} {
		t.Run(tc.name, func(t *testing.T) {
			rec := apitest.PostBookImport(t, env, apitest.BookUpload("fake.pdf", tc.media, tc.body))
			apitest.AssertStatus(t, rec, http.StatusBadRequest)
			if !strings.Contains(rec.Body.String(), tc.want) {
				t.Fatalf("body = %q, want it to mention %q", rec.Body.String(), tc.want)
			}
		})
	}
	if ids := apitest.ListedBookIDs(t, env); len(ids) != 0 {
		t.Fatalf("refused imports left books: %v", ids)
	}
	assertNoBookPackages(t, env)
}

func TestAPIImportPDFAboveTextLimit(t *testing.T) {
	t.Setenv("TMPDIR", t.TempDir())
	env := apitest.New(t)
	payload := io.MultiReader(strings.NewReader(testPDF), io.LimitReader(zeroReader{}, apitest.MaxTextUploadSize))
	body, contentType := streamedUpload(t, "big.pdf", "application/pdf", 0, payload)
	rec := env.RequestTyped(http.MethodPost, apitest.ShelfURL("books", "import"), contentType, body)
	apitest.AssertStatus(t, rec, http.StatusCreated)
}

func TestLocalPDFImport(t *testing.T) {
	env := apitest.New(t)
	dir := t.TempDir()
	good := filepath.Join(dir, "local.pdf")
	fake := filepath.Join(dir, "fake.pdf")
	if err := os.WriteFile(good, []byte(testPDF), 0o644); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(fake, []byte("plain text"), 0o644); err != nil {
		t.Fatal(err)
	}

	if _, err := env.App.ImportFromLocalPath(apitest.DefaultShelfID, fake, nil, ""); err == nil {
		t.Fatal("ImportFromLocalPath accepted a file that is not a PDF")
	}
	if ids := apitest.ListedBookIDs(t, env); len(ids) != 0 {
		t.Fatalf("refused local import left books: %v", ids)
	}

	book, err := env.App.ImportFromLocalPath(apitest.DefaultShelfID, good, nil, "")
	if err != nil {
		t.Fatalf("ImportFromLocalPath: %v", err)
	}
	if meta := book.GetMeta(); meta.Format != "pdf" || meta.Title != "local" {
		t.Fatalf("book meta = %+v, want a pdf book titled local", meta)
	}
	asset := env.Get(apitest.AssetURL(book.ID(), book.CurrentSource(), "local.pdf"))
	apitest.AssertStatus(t, asset, http.StatusOK)
	if asset.Body.String() != testPDF {
		t.Fatal("locally imported bytes differ from the file")
	}
}

func TestAPIPDFSourceRefusesEdits(t *testing.T) {
	env := apitest.New(t)
	book, source := importPDF(t, env, "paper.pdf")
	bookID := book.Meta.ID

	rec := env.PatchContent(apitest.SourceURL(bookID, source.ID, "content"), apitest.PlainTextContentType, strings.NewReader("other.pdf\n"))
	apitest.AssertErrorEnvelope(t, rec, http.StatusConflict, "FILE_SOURCE_READ_ONLY", "a pdf, epub or cbz source keeps its original file; its content cannot be changed")

	rec = env.Put(apitest.AssetURL(bookID, source.ID, "paper.pdf"), bytes.NewReader([]byte("%PDF-2")))
	apitest.AssertStatus(t, rec, http.StatusConflict)
	rec = env.Delete(apitest.AssetURL(bookID, source.ID, "paper.pdf"))
	apitest.AssertStatus(t, rec, http.StatusConflict)

	rec = env.RequestTyped(http.MethodPost, apitest.BookURL(bookID, "sources"), "application/json", strings.NewReader(`{"content":"x.pdf\n","format":"pdf"}`))
	apitest.AssertStatus(t, rec, http.StatusBadRequest)
	apitest.PatchBook(t, env, bookID, `{"format":"txt"}`, http.StatusBadRequest)

	if after := env.Get(apitest.SourceURL(bookID, source.ID, "content")); after.Body.String() != "paper.pdf\n" {
		t.Fatalf("source.txt = %q after refused edits", after.Body.String())
	}
	if asset := env.Get(apitest.AssetURL(bookID, source.ID, "paper.pdf")); asset.Body.String() != testPDF {
		t.Fatal("original changed after refused edits")
	}
}

func TestAPIPDFSkippedByTextAndComicScans(t *testing.T) {
	env := apitest.New(t)
	importPDF(t, env, "first.pdf")
	importPDF(t, env, "second.pdf")

	apitest.AssertStatus(t, env.Get(apitest.ShelfURL("books", "duplicate")), http.StatusOK)
	apitest.AssertStatus(t, env.Get(apitest.SimilarURL()), http.StatusOK)
	apitest.AssertStatus(t, env.Get(apitest.ComicOverlapsURL()), http.StatusOK)

	accepted := apitest.SubmitTaskChain(t, env, apitest.ComicPageHashesURL(), nil, http.StatusAccepted)
	chain := apitest.WaitForTaskChain(t, env, accepted.TaskChainID)
	if comics := apitest.TaskResult[task.HashComicPagesResult](t, chain); chain.Status != "completed" || comics.Comics != 0 {
		t.Fatalf("comic hashing = %s %+v, want completed with no comics", chain.Status, comics)
	}
	accepted = apitest.SubmitTaskChain(t, env, apitest.SourceFingerprintsURL(), nil, http.StatusAccepted)
	chain = apitest.WaitForTaskChain(t, env, accepted.TaskChainID)
	if prints := apitest.TaskResult[task.FingerprintSourcesResult](t, chain); chain.Status != "completed" || prints.Sources != 0 {
		t.Fatalf("fingerprinting = %s %+v, want completed with no text sources", chain.Status, prints)
	}
	accepted = apitest.SubmitTaskChain(t, env, apitest.ContentStatsURL(), nil, http.StatusAccepted)
	chain = apitest.WaitForTaskChain(t, env, accepted.TaskChainID)
	if stats := apitest.TaskResult[task.RefreshContentStatsResult](t, chain); chain.Status != "completed" || stats.Total != 0 {
		t.Fatalf("content stats = %s %+v, want completed with nothing to count", chain.Status, stats)
	}
}
