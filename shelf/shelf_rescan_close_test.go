package shelf

import (
	"context"
	"errors"
	"io/fs"
	"os"
	"path/filepath"
	"strconv"
	"sync"
	"sync/atomic"
	"testing"
	"time"

	"github.com/voilelab/plainshelf/internal/fsutil"
)

type gateFS struct {
	fsutil.FS
	match   func(op, name string) bool
	armed   atomic.Bool
	hits    atomic.Int32
	started chan struct{}
	release chan struct{}
	first   sync.Once
}

func newGateFS(inner fsutil.FS, match func(op, name string) bool) *gateFS {
	return &gateFS{FS: inner, match: match, started: make(chan struct{}), release: make(chan struct{})}
}

func (f *gateFS) wait(op, name string) {
	if !f.armed.Load() || !f.match(op, name) {
		return
	}
	f.hits.Add(1)
	f.first.Do(func() {
		close(f.started)
		<-f.release
	})
}

func (f *gateFS) Open(name string) (fs.File, error) {
	f.wait("open", name)
	return f.FS.Open(name)
}

func (f *gateFS) ReadDir(name string) ([]fs.DirEntry, error) {
	f.wait("readdir", name)
	return f.FS.ReadDir(name)
}

func (f *gateFS) Stat(name string) (fs.FileInfo, error) {
	f.wait("stat", name)
	return f.FS.Stat(name)
}

func rootWriteFS(t *testing.T, dir string) fsutil.FS {
	t.Helper()
	root, err := os.OpenRoot(dir)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { _ = root.Close() })
	return fsutil.NewRootFS(root)
}

func rescanThenClose(t *testing.T, s *Shelf, gate *gateFS) error {
	t.Helper()
	release := sync.OnceFunc(func() { close(gate.release) })
	t.Cleanup(release)

	gate.armed.Store(true)
	rescanErr := make(chan error, 1)
	go func() {
		_, err := s.RescanUnthrottled()
		rescanErr <- err
	}()
	select {
	case <-gate.started:
	case <-time.After(5 * time.Second):
		t.Fatal("rescan did not reach the gated read")
	}

	closeErr := make(chan error, 1)
	go func() { closeErr <- s.Close() }()
	select {
	case <-s.backgroundCtx.Done():
	case <-time.After(time.Second):
		t.Fatal("Close did not cancel the rescan within one second")
	}
	select {
	case err := <-closeErr:
		t.Fatalf("Close returned %v while the rescan's read was in flight", err)
	case <-time.After(50 * time.Millisecond):
	}

	release()
	timeout := time.After(time.Second)
	select {
	case err := <-closeErr:
		if err != nil {
			t.Fatalf("Close: %v", err)
		}
	case <-timeout:
		t.Fatal("Close did not return within one second")
	}
	select {
	case err := <-rescanErr:
		return err
	case <-timeout:
		t.Fatal("Rescan did not return within one second")
	}
	return nil
}

func TestCloseCancelsRescan(t *testing.T) {
	dir := t.TempDir()
	conf := &ShelfConf{LibRoot: dir}
	seed := openShelfWithoutCleanup(t, conf)
	for i := range 10 {
		if _, err := seed.NewBook(FolderPath{strconv.Itoa(i)}, "Book "+strconv.Itoa(i)); err != nil {
			t.Fatal(err)
		}
	}
	if err := seed.Close(); err != nil {
		t.Fatal(err)
	}

	gate := newGateFS(rootWriteFS(t, dir), func(op, name string) bool {
		return op == "readdir" && name != booksFolder && filepath.Dir(name) == booksFolder
	})
	settings, err := parseShelfSettings(conf)
	if err != nil {
		t.Fatal(err)
	}
	s, err := startShelf(conf, settings, gate, nil, newNoneLock(), false, nil)
	if err != nil {
		t.Fatal(err)
	}
	if err := s.WaitReady(t.Context()); err != nil {
		t.Fatal(err)
	}
	now := time.Now()
	if err := os.Chtimes(filepath.Join(dir, booksFolder), now, now); err != nil {
		t.Fatal(err)
	}

	if err := rescanThenClose(t, s, gate); !errors.Is(err, context.Canceled) {
		t.Fatalf("Rescan = %v, want cancellation", err)
	}
	if got := gate.hits.Load(); got != 1 {
		t.Errorf("rescan read %d book folders, want only the in-flight read", got)
	}
	if got := len(s.listBookListingsFromCache()); got != 10 {
		t.Errorf("canceled rescan left %d books in the cache, want 10", got)
	}
	reopened := newTestShelf(t, conf)
	if got := len(reopened.listBookListingsFromCache()); got != 10 {
		t.Errorf("reopened shelf has %d books, want 10", got)
	}
}

func TestCloseCancelsRescanRetryInit(t *testing.T) {
	libRoot := seedExportedShelf(t, "Dune", "Solaris")
	gate := newGateFS(rootWriteFS(t, libRoot), func(string, string) bool { return true })
	source := &switchFS{inner: gate}
	source.down.Store(true)

	s, err := NewShelfFromFS(&ShelfConf{}, source, t.TempDir())
	if err != nil {
		t.Fatal(err)
	}
	if err := s.WaitReady(t.Context()); !errors.Is(err, fsutil.ErrSourceUnavailable) {
		t.Fatalf("WaitReady = %v, want ErrSourceUnavailable", err)
	}
	source.down.Store(false)

	if err := rescanThenClose(t, s, gate); !errors.Is(err, context.Canceled) {
		t.Fatalf("Rescan = %v, want cancellation", err)
	}
	if s.IsReady() {
		t.Error("a canceled retry marked the shelf ready")
	}
}

func TestRescanAfterCloseIsCanceled(t *testing.T) {
	s := openShelfWithoutCleanup(t, &ShelfConf{LibRoot: t.TempDir()})
	if err := s.Close(); err != nil {
		t.Fatal(err)
	}
	if _, err := s.Rescan(); !errors.Is(err, context.Canceled) {
		t.Fatalf("Rescan after Close = %v, want cancellation", err)
	}
}
