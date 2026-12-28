package server

import (
	"bytes"
	"crypto/rand"
	"errors"
	"io"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"

	"github.com/voilelab/plainshelf/internal/testutil"
	"github.com/voilelab/plainshelf/shelf"
)

func importComic(t *testing.T, app *App, pages int, pageBytes int) (bookID, sourceID, assets string) {
	t.Helper()

	data := map[string][]byte{}
	for i := range pages {
		noise := make([]byte, pageBytes)
		_, _ = rand.Read(noise)
		data[string(rune('a'+i))+".png"] = append(testutil.PNGOfWidth(t, 1), noise...)
	}
	path := filepath.Join(t.TempDir(), "comic.cbz")
	if err := os.WriteFile(path, testutil.BuildCBZ(t, data), 0o600); err != nil {
		t.Fatal(err)
	}
	book, err := app.ImportFromLocalPath("default_shelf", path, nil, "")
	if err != nil {
		t.Fatal(err)
	}
	source, err := book.ResolveCurrentSource()
	if err != nil {
		t.Fatal(err)
	}
	root := app.conf.Shelves[0].LibRoot
	return book.ID(), source.ID(), filepath.Join(root, source.FolderPath(), shelf.SourceAssetsFolder)
}

func TestDownloadOutlastsWriteTimeout(t *testing.T) {
	const writeTimeout = time.Second
	app := newTestApp(t)
	bookID, sourceID, _ := importComic(t, app, 16, 2<<20)
	srv := httptest.NewUnstartedServer(app.Handler())
	srv.Config.WriteTimeout = writeTimeout
	srv.Start()
	t.Cleanup(srv.Close)

	started := time.Now()
	resp, err := http.Get(srv.URL + "/api/shelves/default_shelf/books/" + bookID + "/sources/" + sourceID + "/download")
	if err != nil {
		t.Fatal(err)
	}
	defer resp.Body.Close()
	var got bytes.Buffer
	for {
		_, err := io.CopyN(&got, resp.Body, 2<<20)
		if errors.Is(err, io.EOF) {
			break
		}
		if err != nil {
			t.Fatalf("download stopped after %d bytes and %s: %v", got.Len(), time.Since(started), err)
		}
		time.Sleep(150 * time.Millisecond)
	}
	if elapsed := time.Since(started); elapsed < 2*writeTimeout {
		t.Fatalf("download took %s, too short to outlast %s", elapsed, writeTimeout)
	}
}

func TestDownloadBrokenOffIsAnError(t *testing.T) {
	for name, download := range map[string]string{"source": "/sources/{source}/download", "whole book": "/package.zip"} {
		t.Run(name, func(t *testing.T) {
			app := newTestApp(t)
			bookID, sourceID, assets := importComic(t, app, 20, 1<<20)
			srv := httptest.NewServer(app.Handler())
			t.Cleanup(srv.Close)

			resp, err := http.Get(srv.URL + "/api/shelves/default_shelf/books/" + bookID + strings.ReplaceAll(download, "{source}", sourceID))
			if err != nil {
				t.Fatal(err)
			}
			defer resp.Body.Close()
			if err := os.RemoveAll(assets); err != nil {
				t.Fatal(err)
			}
			if n, err := io.Copy(io.Discard, resp.Body); err == nil {
				t.Fatalf("read %d bytes without an error, want the broken download to fail", n)
			}
		})
	}
}

func TestSafeFileTitle(t *testing.T) {
	for title, want := range map[string]string{
		`a/b\c:d*e?f"g<h>i|j`: "a-b-c-d-e-f-g-h-i-j",
		" two\n\tlines ":      "two lines",
		"..":                  "book",
		"..hidden":            "hidden",
	} {
		if got := safeFileTitle(title); got != want {
			t.Errorf("safeFileTitle(%q) = %q, want %q", title, got, want)
		}
	}
	long := safeFileTitle(strings.Repeat("霧", 200))
	if len(long) > maxDownloadTitleBytes || strings.Trim(long, "霧") != "" {
		t.Errorf("long title = %q (%d bytes), want whole characters within %d bytes", long, len(long), maxDownloadTitleBytes)
	}
}
