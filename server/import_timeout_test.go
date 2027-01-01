package server

import (
	"bytes"
	"io"
	"mime/multipart"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"testing"
	"time"

	"github.com/voilelab/plainshelf/internal/testutil"
)

func TestImportSlowUploadTimeouts(t *testing.T) {
	for _, tc := range []struct {
		name                      string
		readTimeout, writeTimeout time.Duration
		wantStatus, wantBooks     int
	}{
		{"upload outlasts write timeout", 10 * time.Second, 500 * time.Millisecond, http.StatusCreated, 1},
		{"upload outlasts read timeout", 500 * time.Millisecond, 10 * time.Second, http.StatusBadRequest, 0},
	} {
		t.Run(tc.name, func(t *testing.T) {
			app := newTestApp(t)
			tmp := t.TempDir()
			t.Setenv("TMPDIR", tmp)
			mux := http.NewServeMux()
			mux.HandleFunc("POST /api/shelves/{shelf_id}/books/import", app.handlers.imports.importBook)
			srv := httptest.NewUnstartedServer(withShelfLeases(mux))
			srv.Config.ReadTimeout = tc.readTimeout
			srv.Config.WriteTimeout = tc.writeTimeout
			srv.Start()
			t.Cleanup(srv.Close)

			body, contentType := slowCBZUpload(t, 8, 150*time.Millisecond)
			resp, err := http.Post(srv.URL+"/api/shelves/default_shelf/books/import", contentType, body)
			if err != nil {
				t.Fatalf("upload: %v", err)
			}
			defer resp.Body.Close()
			if resp.StatusCode != tc.wantStatus {
				msg, _ := io.ReadAll(resp.Body)
				t.Fatalf("status = %d (%q), want %d", resp.StatusCode, msg, tc.wantStatus)
			}
			books, err := os.ReadDir(filepath.Join(app.conf.Shelves[0].LibRoot, "books"))
			if err != nil && !os.IsNotExist(err) {
				t.Fatal(err)
			}
			if len(books) != tc.wantBooks {
				t.Fatalf("books = %v, want %d", books, tc.wantBooks)
			}
			if left, err := os.ReadDir(tmp); err != nil || len(left) != 0 {
				t.Fatalf("temporary files remain: %v, %v", left, err)
			}
		})
	}
}

func slowCBZUpload(t *testing.T, pieces int, pause time.Duration) (io.Reader, string) {
	t.Helper()
	var form bytes.Buffer
	w := multipart.NewWriter(&form)
	part, err := w.CreateFormFile("file", "comic.cbz")
	if err != nil {
		t.Fatal(err)
	}
	if _, err := part.Write(testutil.BuildCBZ(t, map[string][]byte{"1.png": testutil.OnePixelPNG()})); err != nil {
		t.Fatal(err)
	}
	if err := w.Close(); err != nil {
		t.Fatal(err)
	}
	pr, pw := io.Pipe()
	t.Cleanup(func() { pr.Close() })
	data := form.Bytes()
	go func() {
		step := (len(data) + pieces - 1) / pieces
		for start := 0; start < len(data); start += step {
			time.Sleep(pause)
			if _, err := pw.Write(data[start:min(start+step, len(data))]); err != nil {
				return
			}
		}
		pw.Close()
	}()
	return pr, w.FormDataContentType()
}
