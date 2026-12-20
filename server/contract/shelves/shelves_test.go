package shelves_test

import (
	"errors"
	"net/http"
	"os"
	"path/filepath"
	"strings"
	"testing"

	"github.com/voilelab/plainshelf/server/contract/apitest"

	"github.com/voilelab/plainshelf/server"
	"github.com/voilelab/plainshelf/shelf"
)

func TestAPIShelvesReportShelfReadOnly(t *testing.T) {
	env := apitest.New(t, apitest.WithReadOnlySecondShelf(t.TempDir()))

	rec := env.Get("/api/shelves")
	apitest.AssertStatus(t, rec, http.StatusOK)

	shelves := apitest.DecodeJSON[[]server.ShelfInfo](t, rec)
	if len(shelves) != 2 {
		t.Fatalf("shelves = %d, want 2", len(shelves))
	}

	readOnlyByID := map[string]bool{}
	for _, info := range shelves {
		readOnlyByID[info.ID] = info.ReadOnly
	}

	if readOnlyByID[apitest.DefaultShelfID] {
		t.Errorf("shelf %q read_only = true, want false", apitest.DefaultShelfID)
	}
	if !readOnlyByID[apitest.SecondShelfID] {
		t.Errorf("shelf %q read_only = false, want true", apitest.SecondShelfID)
	}
}

func TestAPIShelvesReportServerReadOnly(t *testing.T) {
	env := apitest.New(t, apitest.WithReadOnlyServer())

	rec := env.Get("/api/shelves")
	apitest.AssertStatus(t, rec, http.StatusOK)

	shelves := apitest.DecodeJSON[[]server.ShelfInfo](t, rec)
	if len(shelves) == 0 {
		t.Fatal("shelves is empty, want at least one")
	}
	for _, info := range shelves {
		if !info.ReadOnly {
			t.Errorf("shelf %q read_only = false, want true", info.ID)
		}
	}
}

func TestAPIReadOnlyShelfKeepsServerMode(t *testing.T) {
	env := apitest.New(t, apitest.WithReadOnlyShelf())

	mode := apitest.GetJSON[map[string]any](t, env, "/api/mode")
	if got, want := mode["read_only"], any(false); got != want {
		t.Errorf("/api/mode read_only = %v, want %v", got, want)
	}
}

func TestAPISecondServerRefusedOnLockedShelf(t *testing.T) {
	env := apitest.New(t)

	conf := apitest.AppConf(t, apitest.WithLibRoot(env.LibRoot))
	conf.Shelves[0].LockTimeout = "50ms"
	app, err := server.NewApp(conf)
	if err == nil {
		_ = app.Close()
		t.Fatal("NewApp opened a shelf another server holds")
	}
	locked, ok := errors.AsType[*shelf.ShelfLockedError](err)
	if !ok {
		t.Fatalf("NewApp error = %v, want *shelf.ShelfLockedError", err)
	}
	lockPath := filepath.Join(env.LibRoot, "app", "library.lock")
	if locked.LockPath != lockPath || locked.Holder == nil || locked.Holder.PID != os.Getpid() {
		t.Fatalf("refusal = %+v, want %s held by PID %d", locked, lockPath, os.Getpid())
	}
	if !strings.Contains(err.Error(), lockPath) {
		t.Fatalf("error %q does not name %s", err, lockPath)
	}

	apitest.AssertStatus(t, env.Get("/api/shelves"), http.StatusOK)
}
