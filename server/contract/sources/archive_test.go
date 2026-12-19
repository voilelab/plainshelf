package sources_test

import (
	"bytes"
	"net/http"
	"net/url"
	"strings"
	"testing"

	"github.com/voilelab/plainshelf/internal/testutil"
	"github.com/voilelab/plainshelf/server"
	"github.com/voilelab/plainshelf/server/contract/apitest"
	"github.com/voilelab/plainshelf/shelf"
)

func TestAPIEPUBOriginalStaysArchived(t *testing.T) {
	archive := testutil.BuildTestEPUB(t)
	env := apitest.New(t)
	book := apitest.ImportFileBook(t, env, "Novel.epub", "application/epub+zip", string(archive))

	sources := apitest.GetJSON[[]shelf.SourceMeta](t, env, apitest.BookURL(book.Meta.ID, "sources"))
	if len(sources) != 2 || sources[0].Format != "epub" || sources[1].Format != "md" {
		t.Fatalf("sources = %+v, want the epub original then the md source", sources)
	}
	original, readable := sources[0], sources[1]
	if book.Meta.CurrentSource != readable.ID || book.Meta.Format != "md" {
		t.Fatalf("book = %+v, want the md source current", book.Meta)
	}

	asset := env.Get(apitest.AssetURL(book.Meta.ID, original.ID, url.PathEscape("Novel.epub")))
	apitest.AssertStatus(t, asset, http.StatusOK)
	if got := asset.Header().Get("Content-Type"); got != "application/epub+zip" {
		t.Fatalf("Content-Type = %q, want application/epub+zip", got)
	}
	if !bytes.Equal(asset.Body.Bytes(), archive) {
		t.Fatal("kept EPUB differs from the upload")
	}

	content := env.Get(apitest.BookURL(book.Meta.ID, "content"))
	apitest.AssertStatus(t, content, http.StatusOK)
	if strings.Contains(content.Body.String(), "Novel.epub") {
		t.Fatalf("book content reads the original's file name: %q", content.Body.String())
	}

	rec := env.Put(apitest.SourceURL(book.Meta.ID, original.ID, "current"), nil)
	apitest.AssertErrorEnvelope(t, rec, http.StatusConflict, "ARCHIVE_NOT_CURRENT",
		"an epub or cbz source keeps the imported original; read the source made from it instead")
	rec = env.PatchContent(apitest.SourceURL(book.Meta.ID, original.ID, "content"), apitest.PlainTextContentType, strings.NewReader("other.epub\n"))
	apitest.AssertErrorEnvelope(t, rec, http.StatusConflict, "FILE_SOURCE_READ_ONLY",
		"a pdf, epub or cbz source keeps its original file; its content cannot be changed")

	after := apitest.GetJSON[server.Book](t, env, apitest.BookURL(book.Meta.ID))
	if after.Meta.CurrentSource != readable.ID {
		t.Fatalf("current source = %q after a refused switch, want %q", after.Meta.CurrentSource, readable.ID)
	}
}
