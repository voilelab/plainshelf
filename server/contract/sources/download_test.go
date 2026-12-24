package sources_test

import (
	"archive/zip"
	"bytes"
	"io"
	"mime"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strconv"
	"testing"

	"github.com/voilelab/plainshelf/internal/testutil"
	"github.com/voilelab/plainshelf/server/contract/apitest"
	"github.com/voilelab/plainshelf/shelf"
)

func downloadURL(bookID, sourceID string) string {
	return apitest.SourceURL(bookID, sourceID, "download")
}

func getDownload(t *testing.T, env *apitest.Env, bookID, sourceID, wantName, wantType string) []byte {
	t.Helper()

	rec := env.Get(downloadURL(bookID, sourceID))
	apitest.AssertStatus(t, rec, http.StatusOK)
	apitest.AssertContentType(t, rec, wantType)
	assertDownloadName(t, rec, wantName)
	return rec.Body.Bytes()
}

func assertDownloadName(t *testing.T, rec *httptest.ResponseRecorder, want string) {
	t.Helper()

	disposition, params, err := mime.ParseMediaType(rec.Header().Get("Content-Disposition"))
	if err != nil || disposition != "attachment" || params["filename"] != want {
		t.Fatalf("Content-Disposition = %q (%v), want an attachment named %q", rec.Header().Get("Content-Disposition"), err, want)
	}
}

type zipFile struct {
	name string
	data []byte
}

func unzip(t *testing.T, data []byte) []zipFile {
	t.Helper()

	zr, err := zip.NewReader(bytes.NewReader(data), int64(len(data)))
	if err != nil {
		t.Fatalf("open zip: %v", err)
	}
	var files []zipFile
	for _, entry := range zr.File {
		rc, err := entry.Open()
		if err != nil {
			t.Fatalf("open %s: %v", entry.Name, err)
		}
		body, err := io.ReadAll(rc)
		rc.Close()
		if err != nil {
			t.Fatalf("read %s: %v", entry.Name, err)
		}
		files = append(files, zipFile{entry.Name, body})
	}
	return files
}

func TestAPIDownloadTextSources(t *testing.T) {
	env := apitest.New(t)

	txt := apitest.ImportTextBook(t, env, "霧中: 風景", "", "a.txt", "body")
	id := env.CurrentSourceID(t, txt.Meta.ID)
	got := getDownload(t, env, txt.Meta.ID, id, "霧中- 風景.txt", "text/plain; charset=utf-8")
	if want := env.Get(apitest.SourceURL(txt.Meta.ID, id, "content")).Body.Bytes(); !bytes.Equal(got, want) {
		t.Fatalf("txt download = %q, want the source text %q", got, want)
	}

	md := apitest.ImportTextBook(t, env, "Plain", "", "b.md", "# One")
	id = env.CurrentSourceID(t, md.Meta.ID)
	text := getDownload(t, env, md.Meta.ID, id, "Plain.md", "text/plain; charset=utf-8")

	env.WriteSourceAsset(t, md.Meta.ID, id, "fig.png", []byte("fake png"))
	files := unzip(t, getDownload(t, env, md.Meta.ID, id, "Plain.zip", "application/zip"))
	if len(files) != 2 || files[0].name != "Plain.md" || !bytes.Equal(files[0].data, text) ||
		files[1].name != "assets/fig.png" || string(files[1].data) != "fake png" {
		t.Fatalf("illustrated md download = %q, want the text and assets/fig.png", files)
	}
}

func TestAPIDownloadOriginals(t *testing.T) {
	for _, tc := range []struct {
		name, media, wantType string
		data                  []byte
	}{
		{"Novel.epub", "application/epub+zip", "application/epub+zip", testutil.BuildTestEPUB(t)},
		{"Paper.pdf", "application/pdf", "application/pdf", []byte("%PDF-1.7\n\xff\xfe\x00binary")},
	} {
		t.Run(tc.name, func(t *testing.T) {
			env := apitest.New(t)
			book := apitest.ImportFileBook(t, env, tc.name, tc.media, string(tc.data))
			apitest.PatchBook(t, env, book.Meta.ID, `{"title":"Renamed"}`, http.StatusOK)
			original := apitest.GetJSON[[]shelf.SourceMeta](t, env, apitest.BookURL(book.Meta.ID, "sources"))[0]

			want := "Renamed" + filepath.Ext(tc.name)
			if got := getDownload(t, env, book.Meta.ID, original.ID, want, tc.wantType); !bytes.Equal(got, tc.data) {
				t.Fatalf("download of %s differs from the upload", tc.name)
			}

			head := env.Request(http.MethodHead, downloadURL(book.Meta.ID, original.ID), nil)
			apitest.AssertStatus(t, head, http.StatusOK)
			if got := head.Header().Get("Content-Length"); got != strconv.Itoa(len(tc.data)) || head.Body.Len() != 0 {
				t.Fatalf("HEAD = %s bytes announced, %d sent, want %d and 0", got, head.Body.Len(), len(tc.data))
			}
		})
	}
}

func TestAPIDownloadComic(t *testing.T) {
	env := apitest.New(t)
	pages := map[string][]byte{}
	for i := range 20 {
		pages["p"+strconv.Itoa(100+i)+".png"] = testutil.PNGOfWidth(t, i+1)
	}
	archive := testutil.BuildCBZ(t, pages)
	book := apitest.ImportFileBook(t, env, "Volume.cbz", "application/zip", string(archive))
	sources := apitest.GetJSON[[]shelf.SourceMeta](t, env, apitest.BookURL(book.Meta.ID, "sources"))
	original, readable := sources[0], sources[1]

	if got := getDownload(t, env, book.Meta.ID, original.ID, "Volume ("+original.ID+").cbz", "application/vnd.comicbook+zip"); !bytes.Equal(got, archive) {
		t.Fatal("original cbz download differs from the upload")
	}

	packed := getDownload(t, env, book.Meta.ID, readable.ID, "Volume.cbz", "application/vnd.comicbook+zip")
	want := make([][]byte, len(pages))
	for i := range want {
		want[i] = pages["p"+strconv.Itoa(100+i)+".png"]
	}
	assertComicPages(t, env, book.Meta.ID, readable.ID, want)

	again := apitest.ImportFileBook(t, env, "Again.cbz", "application/zip", string(packed))
	assertComicPages(t, env, again.Meta.ID, again.Meta.CurrentSource, want)
}

func assertComicPages(t *testing.T, env *apitest.Env, bookID, sourceID string, want [][]byte) {
	t.Helper()

	list := apitest.GetJSON[shelf.PageList](t, env, apitest.SourceURL(bookID, sourceID, "pages"))
	if len(list.Pages) != len(want) {
		t.Fatalf("pages = %d, want %d", len(list.Pages), len(want))
	}
	for i, page := range list.Pages {
		if got := env.Get(apitest.AssetURL(bookID, sourceID, page.Name)).Body.Bytes(); !bytes.Equal(got, want[i]) {
			t.Fatalf("page %d differs", i+1)
		}
	}
}

func TestAPIDownloadComicMissingPage(t *testing.T) {
	env := apitest.New(t)
	book := apitest.ImportFileBook(t, env, "Gap.cbz", "application/zip", string(testutil.BuildCBZ(t, map[string][]byte{
		"1.png": testutil.PNGOfWidth(t, 1), "2.png": testutil.PNGOfWidth(t, 2), "3.png": testutil.PNGOfWidth(t, 3),
	})))
	current := book.Meta.CurrentSource
	list := apitest.GetJSON[shelf.PageList](t, env, apitest.SourceURL(book.Meta.ID, current, "pages"))
	assets := filepath.Join(filepath.Dir(env.BookMetaPath(t, book.Meta.ID)), shelf.SourcesFolder, current, shelf.SourceAssetsFolder)
	remove := func(i int) {
		if err := os.Remove(filepath.Join(assets, list.Pages[i].Name)); err != nil {
			t.Fatal(err)
		}
	}

	remove(1)
	files := unzip(t, getDownload(t, env, book.Meta.ID, current, "Gap.cbz", "application/vnd.comicbook+zip"))
	if len(files) != 2 || files[0].name != "001.png" || files[1].name != "003.png" {
		t.Fatalf("entries = %v, want 001.png and 003.png", files)
	}

	remove(0)
	remove(2)
	apitest.AssertStatus(t, env.Get(downloadURL(book.Meta.ID, current)), http.StatusNotFound)
}

func TestAPIDownloadReadOnlyShelf(t *testing.T) {
	env := apitest.New(t)
	book := apitest.ImportFileBook(t, env, "Novel.epub", "application/epub+zip", string(testutil.BuildTestEPUB(t)))
	ids := apitest.GetJSON[[]shelf.SourceMeta](t, env, apitest.BookURL(book.Meta.ID, "sources"))
	booksDir := filepath.Join(env.LibRoot, "books")

	readOnly := apitest.New(t, apitest.WithLibRoot(env.LibRoot), apitest.WithReadOnlyShelf())
	before := testutil.TreeSnapshot(t, booksDir)
	for _, source := range ids {
		apitest.AssertStatus(t, readOnly.Get(downloadURL(book.Meta.ID, source.ID)), http.StatusOK)
	}
	if diff := testutil.SnapshotDiff(before, testutil.TreeSnapshot(t, booksDir)); diff != "" {
		t.Fatalf("download changed the shelf: %s", diff)
	}
}
