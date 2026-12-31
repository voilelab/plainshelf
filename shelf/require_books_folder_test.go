package shelf

import (
	"errors"
	"os"
	"path/filepath"
	"testing"
)

func TestNewShelfRequireBooksFolder(t *testing.T) {
	libRoot := t.TempDir()

	_, err := NewShelf(&ShelfConf{LibRoot: libRoot, RequireBooksFolder: true})
	if missing, ok := errors.AsType[*BooksFolderMissingError](err); !ok || missing.LibRoot != libRoot {
		t.Fatalf("NewShelf = %v, want BooksFolderMissingError for %s", err, libRoot)
	}
	if entries, err := os.ReadDir(libRoot); err != nil || len(entries) != 0 {
		t.Fatalf("a refused open left %v, %v", entries, err)
	}

	for _, conf := range []ShelfConf{
		{LibRoot: libRoot, RequireBooksFolder: true, ReadOnly: true},
		{LibRoot: libRoot},
		{LibRoot: libRoot, RequireBooksFolder: true},
	} {
		s, err := NewShelf(&conf)
		if err != nil {
			t.Fatalf("NewShelf(%+v): %v", conf, err)
		}
		if err := s.Close(); err != nil {
			t.Fatal(err)
		}
	}
	if _, err := os.Stat(filepath.Join(libRoot, booksFolder)); err != nil {
		t.Fatalf("no shelf structure: %v", err)
	}
}
