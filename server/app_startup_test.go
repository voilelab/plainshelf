package server

import (
	"os"
	"path/filepath"
	"testing"

	"github.com/voilelab/plainshelf/internal/logutil"
	"github.com/voilelab/plainshelf/server/store"
	"github.com/voilelab/plainshelf/shelf"
)

func TestNewAppReleasesStoreOnFailure(t *testing.T) {
	storePath := filepath.Join(t.TempDir(), "store")

	conf := &AppConf{
		Shelves: []*shelf.ShelfConfWithID{
			{
				ID:      "default_shelf",
				LibRoot: t.TempDir(),
			},
		},
		StorePath: storePath,

		Worker: &WorkerConf{
			Logger: logutil.LogConf{Level: "not-a-real-level"},
		},
	}

	app, err := NewApp(conf)
	if err == nil {
		app.Close()
		t.Fatal("NewApp succeeded, want failure from the invalid worker log level")
	}

	reopened, err := store.New(storePath)
	if err != nil {
		t.Fatalf("store still locked after failed startup: %v", err)
	}
	if err := reopened.Close(); err != nil {
		t.Fatalf("close reopened store: %v", err)
	}
}

func TestNewAppFailsOnOneBadShelf(t *testing.T) {
	notADir := filepath.Join(t.TempDir(), "file")
	if err := os.WriteFile(notADir, nil, 0o600); err != nil {
		t.Fatal(err)
	}

	app, err := NewApp(&AppConf{
		Shelves: []*shelf.ShelfConfWithID{
			{ID: "good", LibRoot: t.TempDir()},
			{ID: "bad", LibRoot: notADir},
		},
		StorePath: filepath.Join(t.TempDir(), "store"),
	})
	if err == nil {
		app.Close()
		t.Fatal("NewApp succeeded, want failure from the shelf that cannot be opened")
	}
}
