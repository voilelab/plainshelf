package shelf

import (
	"io/fs"
	"strings"
	"sync"
	"testing"

	"github.com/voilelab/plainshelf/internal/fsutil"
)

type statRecordingFS struct {
	fsutil.FS
	mu    sync.Mutex
	names []string
}

func (f *statRecordingFS) Stat(name string) (fs.FileInfo, error) {
	f.mu.Lock()
	f.names = append(f.names, name)
	f.mu.Unlock()
	return f.FS.Stat(name)
}

func (f *statRecordingFS) statsUnder(prefix string) []string {
	f.mu.Lock()
	defer f.mu.Unlock()
	var under []string
	for _, name := range f.names {
		if strings.HasPrefix(name, prefix) {
			under = append(under, name)
		}
	}
	return under
}

func (f *statRecordingFS) reset() {
	f.mu.Lock()
	f.names = nil
	f.mu.Unlock()
}

func TestAddingBookSkipsOtherBooks(t *testing.T) {
	s := newTestShelf(t, &ShelfConf{LibRoot: t.TempDir(), LockMode: "none", ScanInterval: "1h"})
	recorder := &statRecordingFS{FS: writeRootForTest(t, s)}
	s.dbRoot = recorder
	for _, title := range []string{"One", "Two", "Three"} {
		if _, err := s.NewBook(FolderPath{"Existing"}, title); err != nil {
			t.Fatal(err)
		}
	}
	source, err := s.NewBook(FolderPath{"Source"}, "Copied")
	if err != nil {
		t.Fatal(err)
	}

	for name, add := range map[string]func() (*Book, error){
		"create": func() (*Book, error) { return s.NewBook(FolderPath{"New"}, "Created") },
		"copy":   func() (*Book, error) { return s.CopyBook(source.ID(), FolderPath{"New"}) },
	} {
		recorder.reset()
		if _, err := add(); err != nil {
			t.Fatalf("%s: %v", name, err)
		}
		if stats := recorder.statsUnder(booksFolder + "/Existing/"); len(stats) != 0 {
			t.Errorf("%s checked books it does not touch: %v", name, stats)
		}
	}
}
