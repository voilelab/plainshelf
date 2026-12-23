package books_test

import (
	"bytes"
	"net/http"
	"os"
	"strings"
	"testing"

	"github.com/voilelab/plainshelf/server"
	"github.com/voilelab/plainshelf/server/contract/apitest"

	"github.com/voilelab/plainshelf/internal/testutil"
	"github.com/voilelab/plainshelf/shelf"
)

func TestAPIImportEPUBDroppedImages(t *testing.T) {
	tests := []struct {
		name    string
		archive []byte
		want    string
	}{
		{

			archive: testutil.BuildIllustratedTestEPUB(t),
			want:    "",
		},
		{

			name:    "unstorable illustration is still reported",
			archive: testutil.BuildUnstorableImageTestEPUB(t),
			want:    "Converted from EPUB. 1 embedded image was dropped.",
		},
		{

			name:    "epub without illustrations records nothing",
			archive: testutil.BuildTestEPUB(t),
			want:    "",
		},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			env := apitest.New(t)
			imported := apitest.ImportFileBook(t, env, "book.epub", "application/epub+zip", string(tt.archive))

			if imported.Meta == nil || imported.Meta.CurrentSource == "" {
				t.Fatal("imported book has no current source")
			}

			source := apitest.GetJSON[shelf.SourceMeta](t, env,
				apitest.SourceURL(imported.Meta.ID, imported.Meta.CurrentSource))
			if source.Comment != tt.want {
				t.Errorf("source comment = %q, want %q", source.Comment, tt.want)
			}
		})
	}
}

func TestAPIImportEPUBImageAssets(t *testing.T) {
	env := apitest.New(t)
	imported := apitest.ImportFileBook(t, env, "book.epub", "application/epub+zip",
		string(testutil.BuildIllustratedTestEPUB(t)))

	if imported.Meta == nil || imported.Meta.CurrentSource == "" {
		t.Fatal("imported book has no current source")
	}
	bookID, sourceID := imported.Meta.ID, imported.Meta.CurrentSource

	rec := env.Get(apitest.SourceURL(bookID, sourceID, "content"))
	apitest.AssertStatus(t, rec, http.StatusOK)
	content := rec.Body.String()

	for _, name := range []string{"img-0001.png", "img-0002.png"} {
		link := "![](" + shelf.SourceAssetsFolder + "/" + name + ")"
		if !strings.Contains(content, link) {
			t.Fatalf("converted text does not contain %q:\n%s", link, content)
		}

		rec = env.Get(apitest.AssetURL(bookID, sourceID, name))
		apitest.AssertStatus(t, rec, http.StatusOK)
		if got := rec.Header().Get("Content-Type"); got != "image/png" {
			t.Errorf("asset %s Content-Type = %q, want image/png", name, got)
		}
		if !bytes.Equal(rec.Body.Bytes(), testutil.OnePixelPNG()) {
			t.Errorf("asset %s bytes do not match the archive entry", name)
		}
	}

	if imported.Meta.Format != "md" {
		t.Errorf("imported format = %q, want md", imported.Meta.Format)
	}
}

func TestAPIImportEPUBKeepImagesOff(t *testing.T) {
	env := apitest.New(t)

	rec := env.Post("/api/setting/epub_import_strategy",
		strings.NewReader(`{"preset":"markdown","include_description":true,"keep_images":false}`))
	apitest.AssertStatus(t, rec, http.StatusNoContent)

	imported := apitest.ImportEPUBWithStrategy(t, env, "book.epub",
		string(testutil.BuildIllustratedTestEPUB(t)),
		`{"preset":"markdown","include_description":true}`)

	bookID, sourceID := imported.Meta.ID, imported.Meta.CurrentSource

	rec = env.Get(apitest.SourceURL(bookID, sourceID, "content"))
	apitest.AssertStatus(t, rec, http.StatusOK)
	if strings.Contains(rec.Body.String(), "![") {
		t.Fatalf("images were stored despite keep_images=false:\n%s", rec.Body.String())
	}

	apitest.AssertStatus(t, env.Get(apitest.AssetURL(bookID, sourceID, "img-0001.png")), http.StatusNotFound)
}

func TestAPIImportEPUBSeries(t *testing.T) {
	const saga = `<meta property="belongs-to-collection" id="c1">Saga</meta><meta refines="#c1" property="group-position">1.5</meta>`
	want := &shelf.BookSeries{Name: "Saga", Index: 1.5}
	for _, tc := range []struct {
		name    string
		archive []byte
		want    *shelf.BookSeries
	}{
		{"text", testutil.BuildTestEPUBWithMeta(t, saga), want},
		{"images", testutil.BuildComicTestEPUBWithMeta(t, 1, saga), want},
		{"invalid index", testutil.BuildTestEPUBWithMeta(t, `<meta name="calibre:series" content="Saga"/><meta name="calibre:series_index" content="Special"/>`), nil},
	} {
		t.Run(tc.name, func(t *testing.T) {
			env := apitest.New(t)
			strategy := `{"preset":"markdown"}`
			if tc.name == "images" {
				strategy = imagesStrategy
			}
			imported := apitest.ImportEPUBWithStrategy(t, env, "book.epub", string(tc.archive), strategy)
			assertSeries(t, "GET book", apitest.GetJSON[server.Book](t, env, apitest.BookURL(imported.Meta.ID)).Meta.Series, tc.want)
		})
	}
}

func TestAPIImportEPUBNoSeriesKey(t *testing.T) {
	env := apitest.New(t)
	imported := apitest.ImportFileBook(t, env, "book.epub", "application/epub+zip", string(testutil.BuildTestEPUB(t)))
	raw, err := os.ReadFile(env.BookMetaPath(t, imported.Meta.ID))
	if err != nil {
		t.Fatal(err)
	}
	if bytes.Contains(raw, []byte(`"series"`)) {
		t.Fatalf("book.json = %s, want no series key", raw)
	}
}
