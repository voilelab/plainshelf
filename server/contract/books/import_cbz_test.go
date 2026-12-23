package books_test

import (
	"archive/zip"
	"bytes"
	"errors"
	"image"
	"image/jpeg"
	"io/fs"
	"net/http"
	"net/url"
	"os"
	"path/filepath"
	"strings"
	"testing"

	"github.com/voilelab/plainshelf/internal/testutil"
	"github.com/voilelab/plainshelf/server"
	"github.com/voilelab/plainshelf/server/contract/apitest"
	"github.com/voilelab/plainshelf/shelf"
)

func TestAPIImportCBZ(t *testing.T) {
	archive := testutil.BuildCBZ(t, map[string][]byte{
		"2.png":         testutil.OnePixelPNG(),
		"ComicInfo.xml": []byte(`<ComicInfo><Title>Comic</Title><Writer>Author</Writer><Manga>YesAndRightToLeft</Manga></ComicInfo>`),
	})
	for _, media := range []string{"application/vnd.comicbook+zip", "application/x-cbz", "application/zip", "application/octet-stream", ""} {
		t.Run(media, func(t *testing.T) {
			env := apitest.New(t)
			book := apitest.ImportFileBook(t, env, "book.CBZ", media, string(archive))
			if book.Meta == nil || book.Meta.Format != "images" || book.Meta.Title != "Comic" || book.Meta.CurrentSource == "" {
				t.Fatalf("book = %+v", book)
			}
			source := apitest.GetJSON[shelf.SourceMeta](t, env, apitest.SourceURL(book.Meta.ID, book.Meta.CurrentSource))
			if source.Format != "images" || source.PageDirection != "rtl" {
				t.Fatalf("source = %+v", source)
			}
			rec := env.Get(apitest.SourceURL(book.Meta.ID, source.ID, "pages"))
			apitest.AssertStatus(t, rec, http.StatusOK)
		})
	}
	env := apitest.New(t)
	rec := apitest.PostBookImport(t, env, apitest.BookUpload("book.cbz", "application/zip", string(archive), [2]string{"title", "My title"}, [2]string{"folder", "Comics"}))
	apitest.AssertStatus(t, rec, http.StatusCreated)
	book := apitest.DecodeJSON[server.Book](t, rec)
	if book.Meta.Title != "My title" || strings.Join(book.Folder, "/") != "Comics" {
		t.Fatalf("book = %+v", book)
	}
}

func TestAPIImportCBZFailure(t *testing.T) {
	env := apitest.New(t)
	for _, tc := range []struct{ body, want string }{
		{"not a zip", "not a readable cbz"},
		{string(testutil.BuildCBZ(t, map[string][]byte{"../1.png": testutil.OnePixelPNG()})), "path traversal"},
		{string(testutil.BuildCBZ(t, map[string][]byte{"1.jpg": []byte("broken")})), "invalid image"},
	} {
		rec := apitest.PostBookImport(t, env, apitest.BookUpload("book.cbz", "application/zip", tc.body))
		apitest.AssertStatus(t, rec, http.StatusBadRequest)
		if !strings.Contains(rec.Body.String(), tc.want) {
			t.Fatalf("body = %q", rec.Body.String())
		}
	}
	if ids := apitest.ListedBookIDs(t, env); len(ids) != 0 {
		t.Fatalf("failed imports left books: %v", ids)
	}
}

func TestAPIImportCBZKeepsPageBytes(t *testing.T) {
	var jpg bytes.Buffer
	if err := jpeg.Encode(&jpg, image.NewRGBA(image.Rect(0, 0, 2, 2)), nil); err != nil {
		t.Fatal(err)
	}
	pages := map[string][]byte{"1.jpg": jpg.Bytes(), "2.png": testutil.OnePixelPNG()}
	env := apitest.New(t)
	book := apitest.ImportFileBook(t, env, "pages.cbz", "application/zip", string(testutil.BuildCBZ(t, pages)))
	sourceID := book.Meta.CurrentSource

	list := apitest.GetJSON[shelf.PageList](t, env, apitest.SourceURL(book.Meta.ID, sourceID, "pages"))
	if len(list.Pages) != 2 {
		t.Fatalf("pages = %+v, want two", list)
	}
	for i, original := range []string{"1.jpg", "2.png"} {
		name := list.Pages[i].Name
		if filepath.Ext(name) != filepath.Ext(original) {
			t.Errorf("page %d stored as %q, want the %s type kept", i, name, filepath.Ext(original))
		}
		rec := env.Get(apitest.AssetURL(book.Meta.ID, sourceID, name))
		apitest.AssertStatus(t, rec, http.StatusOK)
		if !bytes.Equal(rec.Body.Bytes(), pages[original]) {
			t.Errorf("page %d bytes differ from %s, want them served untranscoded", i, original)
		}
	}
}

func TestAPIImportCBZWithoutTempDir(t *testing.T) {
	env := apitest.New(t)
	archive := testutil.BuildCBZ(t, map[string][]byte{"1.png": testutil.OnePixelPNG()})
	t.Setenv("TMPDIR", filepath.Join(t.TempDir(), "missing"))

	rec := apitest.PostBookImport(t, env, apitest.BookUpload("book.cbz", "application/zip", string(archive)))
	apitest.AssertStatus(t, rec, http.StatusInternalServerError)
	if ids := apitest.ListedBookIDs(t, env); len(ids) != 0 {
		t.Errorf("import without a temp dir left books: %v", ids)
	}
	assertNoBookPackages(t, env)
}

func TestLocalCBZImportKeepsCause(t *testing.T) {
	env := apitest.New(t)
	path := filepath.Join(t.TempDir(), "broken.cbz")
	if err := os.WriteFile(path, []byte("not a zip"), 0o644); err != nil {
		t.Fatal(err)
	}

	_, err := env.App.ImportFromLocalPath(apitest.DefaultShelfID, path, nil, "")
	if !errors.Is(err, zip.ErrFormat) {
		t.Fatalf("ImportFromLocalPath err = %v, want it to wrap zip.ErrFormat", err)
	}
	if ids := apitest.ListedBookIDs(t, env); len(ids) != 0 {
		t.Errorf("failed local import left books: %v", ids)
	}
	assertNoBookPackages(t, env)
}

func assertNoBookPackages(t *testing.T, env *apitest.Env) {
	t.Helper()

	entries, err := os.ReadDir(filepath.Join(env.LibRoot, "books"))
	if err != nil && !errors.Is(err, fs.ErrNotExist) {
		t.Fatal(err)
	}
	if len(entries) != 0 {
		t.Errorf("books/ holds %v after a failed import, want it empty", entries)
	}
}

func TestAPIImportCBZKeepsArchive(t *testing.T) {
	archive := testutil.BuildCBZ(t, map[string][]byte{"1.png": testutil.OnePixelPNG()})
	env := apitest.New(t)
	book := apitest.ImportFileBook(t, env, "Volume 1.cbz", "application/zip", string(archive))

	sources := apitest.GetJSON[[]shelf.SourceMeta](t, env, apitest.BookURL(book.Meta.ID, "sources"))
	if len(sources) != 2 || sources[0].Format != "cbz" || sources[1].Format != "images" {
		t.Fatalf("sources = %+v, want the cbz original then the images source", sources)
	}
	original := sources[0]
	if book.Meta.CurrentSource != sources[1].ID || book.Meta.Format != "images" {
		t.Fatalf("book = %+v, want the images source current", book.Meta)
	}

	asset := env.Get(apitest.AssetURL(book.Meta.ID, original.ID, url.PathEscape("Volume 1.cbz")))
	apitest.AssertStatus(t, asset, http.StatusOK)
	if got := asset.Header().Get("Content-Type"); got != "application/vnd.comicbook+zip" {
		t.Fatalf("Content-Type = %q, want application/vnd.comicbook+zip", got)
	}
	if !bytes.Equal(asset.Body.Bytes(), archive) {
		t.Fatal("kept archive differs from the upload")
	}

	rec := env.Put(apitest.SourceURL(book.Meta.ID, original.ID, "current"), nil)
	apitest.AssertErrorEnvelope(t, rec, http.StatusConflict, "ARCHIVE_NOT_CURRENT",
		"an epub or cbz source keeps the imported original; read the source made from it instead")
	rec = env.PatchContent(apitest.SourceURL(book.Meta.ID, original.ID, "content"), apitest.PlainTextContentType, strings.NewReader("other.cbz\n"))
	apitest.AssertStatus(t, rec, http.StatusConflict)

	after := apitest.GetJSON[server.Book](t, env, apitest.BookURL(book.Meta.ID))
	if after.Meta.CurrentSource != sources[1].ID {
		t.Fatalf("current source = %q after a refused switch, want %q", after.Meta.CurrentSource, sources[1].ID)
	}
}

func TestAPIImportCBZSeries(t *testing.T) {
	for _, tc := range []struct {
		name, info string
		want       *shelf.BookSeries
	}{
		{"series and number", `<Series>Saga</Series><Number>3</Number>`, &shelf.BookSeries{Name: "Saga", Index: 3}},
		{"special number", `<Series>Saga</Series><Number>Special</Number>`, nil},
	} {
		t.Run(tc.name, func(t *testing.T) {
			env := apitest.New(t)
			archive := testutil.BuildCBZ(t, map[string][]byte{
				"1.png":         testutil.OnePixelPNG(),
				"ComicInfo.xml": []byte("<ComicInfo>" + tc.info + "</ComicInfo>"),
			})
			imported := apitest.ImportFileBook(t, env, "book.cbz", "application/zip", string(archive))
			assertSeries(t, "GET book", apitest.GetJSON[server.Book](t, env, apitest.BookURL(imported.Meta.ID)).Meta.Series, tc.want)
		})
	}
}

func TestAPIImportCBZNoSeriesKey(t *testing.T) {
	env := apitest.New(t)
	archive := testutil.BuildCBZ(t, map[string][]byte{"1.png": testutil.OnePixelPNG()})
	imported := apitest.ImportFileBook(t, env, "book.cbz", "application/zip", string(archive))
	raw, err := os.ReadFile(env.BookMetaPath(t, imported.Meta.ID))
	if err != nil {
		t.Fatal(err)
	}
	if bytes.Contains(raw, []byte(`"series"`)) {
		t.Fatalf("book.json = %s, want no series key", raw)
	}
}
