package server

import (
	"bytes"
	"io"
	"log/slog"
	"net/http"
	"net/http/httptest"
	"path/filepath"
	"strings"
	"sync"
	"testing"
	"time"

	"github.com/voilelab/plainshelf/shelf"
)

func newStartedApp(t *testing.T) *App {
	t.Helper()
	app, err := NewApp(&AppConf{
		Shelves:   []*shelf.ShelfConfWithID{{ID: "default_shelf", LibRoot: t.TempDir()}},
		StorePath: t.TempDir(),
	})
	if err != nil {
		t.Fatal(err)
	}
	if err := app.Start(); err != nil {
		t.Fatal(err)
	}
	data, _ := app.shelfManager.GetShelf("default_shelf")
	if err := data.WaitReady(t.Context()); err != nil {
		t.Fatal(err)
	}
	return app
}

func serveStuck(t *testing.T, app *App, afterRelease func()) (release func()) {
	t.Helper()
	started, unblock := make(chan struct{}), make(chan struct{})
	handler := app.requests.wrap(http.HandlerFunc(func(http.ResponseWriter, *http.Request) {
		close(started)
		<-unblock
		afterRelease()
	}))
	go handler.ServeHTTP(httptest.NewRecorder(), httptest.NewRequest(http.MethodPut, "/api/stuck", nil))
	<-started
	release = sync.OnceFunc(func() { close(unblock) })
	t.Cleanup(release)
	return release
}

func closeAsync(app *App) <-chan error {
	closed := make(chan error, 1)
	go func() { closed <- app.Close() }()
	return closed
}

func TestAppCloseWaitsForRunningRequest(t *testing.T) {
	app := newStartedApp(t)
	app.requestDrain = time.Hour
	shelfErr := make(chan error, 1)
	release := serveStuck(t, app, func() {
		data, _ := app.shelfManager.GetShelf("default_shelf")
		_, err := data.RescanUnthrottled()
		shelfErr <- err
	})

	closed := closeAsync(app)
	select {
	case err := <-closed:
		t.Fatalf("Close returned %v while a request was still running", err)
	case <-time.After(100 * time.Millisecond):
	}

	release()
	if err := <-shelfErr; err != nil {
		t.Fatalf("rescan from the running request = %v, want the shelf still open", err)
	}
	if err := <-closed; err != nil {
		t.Fatalf("Close: %v", err)
	}
}

type lockedBuffer struct {
	mu  sync.Mutex
	buf bytes.Buffer
}

func (b *lockedBuffer) Write(p []byte) (int, error) {
	b.mu.Lock()
	defer b.mu.Unlock()
	return b.buf.Write(p)
}

func (b *lockedBuffer) String() string {
	b.mu.Lock()
	defer b.mu.Unlock()
	return b.buf.String()
}

func TestAppCloseLogsRequestPastDeadline(t *testing.T) {
	app := newStartedApp(t)
	app.requestDrain = 50 * time.Millisecond
	logs := &lockedBuffer{}
	app.Logger.Logger = slog.New(slog.NewTextHandler(logs, nil))
	serveStuck(t, app, func() {})

	select {
	case err := <-closeAsync(app):
		if err != nil {
			t.Fatalf("Close: %v", err)
		}
	case <-time.After(5 * time.Second):
		t.Fatal("Close did not return after the drain deadline")
	}
	if got := logs.String(); !strings.Contains(got, "PUT /api/stuck") {
		t.Errorf("close log = %q, want the running request's method and path", got)
	}
}

func TestAppCloseRejectsNewRequests(t *testing.T) {
	app := newStartedApp(t)
	api := app.Handler()
	dav := app.DAVExportHandler(filepath.Join(t.TempDir(), "dav.token"))
	if err := app.Close(); err != nil {
		t.Fatal(err)
	}

	for name, handler := range map[string]http.Handler{"api": api, "dav": dav} {
		rec := httptest.NewRecorder()
		handler.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/api/shelves", nil))
		if rec.Code != http.StatusServiceUnavailable {
			body, _ := io.ReadAll(rec.Body)
			t.Errorf("%s request after Close = %d %q, want 503", name, rec.Code, body)
		}
	}
}

func TestAppCloseWithoutRequestsIsImmediate(t *testing.T) {
	app := newStartedApp(t)
	app.requestDrain = time.Hour
	select {
	case err := <-closeAsync(app):
		if err != nil {
			t.Fatalf("Close: %v", err)
		}
	case <-time.After(5 * time.Second):
		t.Fatal("Close waited with no request running")
	}
}
