package server

import (
	"context"
	"errors"
	"net/http"
	"net/http/httptest"
	"sync"
	"testing"
	"time"

	"github.com/voilelab/plainshelf/internal/taskutil"
	"github.com/voilelab/plainshelf/shelf"
)

type heldTask struct {
	started, release chan struct{}
}

func (t *heldTask) Run(context.Context) error {
	close(t.started)
	<-t.release
	return nil
}

func (t *heldTask) Name() string            { return "held" }
func (t *heldTask) Title() string           { return "held" }
func (t *heldTask) Description() string     { return "held" }
func (t *heldTask) Percentage() float64     { return 0 }
func (t *heldTask) Status() taskutil.Status { return taskutil.StatusRunning }

func serveWithToken(app *App, method, url string) *httptest.ResponseRecorder {
	r := httptest.NewRequest(method, url, nil)
	r.Host = "localhost"
	r.Header.Set(app.SecurityTokenHeader(), app.SecurityToken())
	rec := httptest.NewRecorder()
	app.Handler().ServeHTTP(rec, r)
	return rec
}

func TestQueuedTaskKeepsItsShelfOpen(t *testing.T) {
	app := newStartedApp(t)
	t.Cleanup(func() { _ = app.Close() })
	other := shelf.ShelfConfWithID{ID: "other", LibRoot: t.TempDir()}
	if err := app.AddShelf(other); err != nil {
		t.Fatal(err)
	}
	gate := &heldTask{started: make(chan struct{}), release: make(chan struct{})}
	release := sync.OnceFunc(func() { close(gate.release) })
	t.Cleanup(release)
	if _, err := app.taskChains.Submit(&taskutil.TaskChain{Tasks: []taskutil.Task{gate}}); err != nil {
		t.Fatal(err)
	}
	<-gate.started

	const emptyTrash = "/api/shelves/default_shelf/trash/empty"
	if rec := serveWithToken(app, http.MethodPost, emptyTrash); rec.Code != http.StatusAccepted {
		t.Fatalf("empty trash = %d %s", rec.Code, rec.Body)
	}
	if rec := serveWithToken(app, http.MethodPost, emptyTrash); rec.Code != http.StatusConflict {
		t.Fatalf("second empty trash = %d %s", rec.Code, rec.Body)
	}

	app.shelfManager.DrainTimeout = 10 * time.Millisecond
	if err := app.RemoveShelf("default_shelf"); !errors.Is(err, shelf.ErrShelfBusy) {
		t.Fatalf("RemoveShelf with a queued task = %v, want ErrShelfBusy", err)
	}
	if err := app.RemoveShelf("other"); err != nil {
		t.Fatalf("RemoveShelf of a shelf no task uses: %v", err)
	}

	app.shelfManager.DrainTimeout = 5 * time.Second
	release()
	if err := app.RemoveShelf("default_shelf"); err != nil {
		t.Fatalf("RemoveShelf once the tasks ended: %v", err)
	}
}

func TestClosingShelfAnswersRetryLater(t *testing.T) {
	app := newStartedApp(t)
	t.Cleanup(func() { _ = app.Close() })
	lease, err := app.shelfManager.Acquire("default_shelf")
	if err != nil {
		t.Fatal(err)
	}
	removed := make(chan error, 1)
	go func() { removed <- app.RemoveShelf("default_shelf") }()

	deadline := time.Now().Add(5 * time.Second)
	for {
		rec := serveWithToken(app, http.MethodGet, "/api/shelves/default_shelf/books")
		if rec.Code == http.StatusServiceUnavailable {
			if rec.Header().Get("Retry-After") == "" {
				t.Error("the 503 has no Retry-After")
			}
			break
		}
		if time.Now().After(deadline) {
			t.Fatalf("status = %d while the shelf closes, want 503", rec.Code)
		}
	}
	lease.Release()
	if err := <-removed; err != nil {
		t.Fatal(err)
	}
	if rec := serveWithToken(app, http.MethodGet, "/api/shelves/default_shelf/books"); rec.Code != http.StatusNotFound {
		t.Fatalf("status = %d after removal, want 404", rec.Code)
	}
}
