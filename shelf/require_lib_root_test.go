package shelf

import (
	"errors"
	"io/fs"
	"os"
	"path/filepath"
	"testing"
)

func TestNewShelfRequireLibRoot(t *testing.T) {
	missing := filepath.Join(t.TempDir(), "drive", "shelf")

	if _, err := NewShelf(&ShelfConf{LibRoot: missing, RequireLibRoot: true}); !errors.Is(err, fs.ErrNotExist) {
		t.Fatalf("NewShelf = %v, want fs.ErrNotExist", err)
	}
	if _, err := os.Lstat(filepath.Dir(missing)); !os.IsNotExist(err) {
		t.Fatalf("NewShelf created %s: %v", filepath.Dir(missing), err)
	}

	s, err := NewShelf(&ShelfConf{LibRoot: missing})
	if err != nil {
		t.Fatalf("NewShelf without RequireLibRoot: %v", err)
	}
	if err := s.Close(); err != nil {
		t.Fatal(err)
	}
}
