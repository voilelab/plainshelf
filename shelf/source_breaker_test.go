package shelf

import (
	"errors"
	"io/fs"
	"os"
	"slices"
	"sync"
	"sync/atomic"
	"testing"
	"time"

	"github.com/voilelab/plainshelf/internal/fsutil"
	"github.com/voilelab/plainshelf/internal/util"
)

type scriptedFS struct {
	mu    sync.Mutex
	err   error
	calls int

	block     chan struct{}
	blockNext atomic.Bool
}

func (f *scriptedFS) set(err error) {
	f.mu.Lock()
	f.err = err
	f.mu.Unlock()
}

func (f *scriptedFS) answer() error {
	if f.blockNext.Load() {
		<-f.block
	}
	f.mu.Lock()
	defer f.mu.Unlock()
	f.calls++
	return f.err
}

func (f *scriptedFS) count() int {
	f.mu.Lock()
	defer f.mu.Unlock()
	return f.calls
}

func (f *scriptedFS) Open(string) (fs.File, error)          { return nil, f.answer() }
func (f *scriptedFS) ReadDir(string) ([]fs.DirEntry, error) { return nil, f.answer() }
func (f *scriptedFS) Stat(string) (fs.FileInfo, error)      { return nil, f.answer() }

func setSourceRetryAfter(t *testing.T, d time.Duration) {
	t.Helper()
	old := sourceRetryAfter
	sourceRetryAfter = d
	t.Cleanup(func() { sourceRetryAfter = old })
}

func TestBreakerSkipsSourceWhileDown(t *testing.T) {
	setSourceRetryAfter(t, 50*time.Millisecond)
	inner := &scriptedFS{err: util.Errorf("dial: %w", fsutil.ErrSourceUnavailable)}
	b := newSourceBreaker(inner)

	for range 3 {
		if _, err := b.Stat("a"); !errors.Is(err, fsutil.ErrSourceUnavailable) {
			t.Fatalf("Stat = %v, want ErrSourceUnavailable", err)
		}
	}
	if got := inner.count(); got != 1 {
		t.Fatalf("source calls while down = %d, want 1", got)
	}

	time.Sleep(60 * time.Millisecond)
	inner.set(fs.ErrNotExist)
	if _, err := b.Stat("a"); !errors.Is(err, fsutil.ErrSourceUnavailable) {
		t.Fatalf("Stat after the retry delay = %v, want a fast ErrSourceUnavailable while probing", err)
	}
	deadline := time.Now().Add(5 * time.Second)
	for {
		_, err := b.Stat("a")
		if errors.Is(err, fs.ErrNotExist) {
			break
		}
		if time.Now().After(deadline) {
			t.Fatalf("Stat after the background probe = %v, want ErrNotExist", err)
		}
		time.Sleep(time.Millisecond)
	}
}

func TestBreakerProbeDoesNotBlockReads(t *testing.T) {
	setSourceRetryAfter(t, time.Millisecond)
	release := make(chan struct{})
	t.Cleanup(func() { close(release) })
	inner := &scriptedFS{err: util.Errorf("dial: %w", fsutil.ErrSourceUnavailable), block: release}
	b := newSourceBreaker(inner)
	_, _ = b.Stat("a")
	time.Sleep(5 * time.Millisecond)
	inner.blockNext.Store(true)

	start := time.Now()
	for range 3 {
		if _, err := b.Open("a"); !errors.Is(err, fsutil.ErrSourceUnavailable) {
			t.Fatalf("Open while the probe hangs = %v, want ErrSourceUnavailable", err)
		}
	}
	if elapsed := time.Since(start); elapsed > time.Second {
		t.Errorf("reads waited %v on a hanging probe", elapsed)
	}
}

func TestBreakerIgnoresUnauthorized(t *testing.T) {
	inner := &scriptedFS{err: util.Errorf("%w: %w", fsutil.ErrSourceUnauthorized, fsutil.ErrSourceUnavailable)}
	b := newSourceBreaker(inner)
	_, _ = b.Open("a")
	_, _ = b.Open("a")
	if got := inner.count(); got != 2 {
		t.Errorf("source calls after 401s = %d, want 2", got)
	}
}

func TestDownSourceIsAskedOnce(t *testing.T) {
	fixture := seedOfflineSource(t)
	offlineDir := t.TempDir()
	online, _, _ := openOffline(t, fixture.libRoot, offlineDir, false)
	if _, err := online.DownloadBook(fixture.ids["Dune"]); err != nil {
		t.Fatalf("DownloadBook: %v", err)
	}
	if err := online.Close(); err != nil {
		t.Fatalf("Close: %v", err)
	}

	rt, err := os.OpenRoot(fixture.libRoot)
	if err != nil {
		t.Fatalf("OpenRoot: %v", err)
	}
	t.Cleanup(func() { rt.Close() })
	down := &switchFS{inner: fsutil.NewRootFS(rt)}
	down.down.Store(true)
	counter := &countingFS{inner: down}

	s, err := NewShelfFromFS(&ShelfConf{ScanInterval: "1h"}, counter, offlineDir)
	if err != nil {
		t.Fatalf("NewShelfFromFS: %v", err)
	}
	t.Cleanup(func() { s.Close() })
	if err := s.WaitReady(t.Context()); err != nil {
		t.Fatalf("WaitReady: %v", err)
	}
	if got, want := listedTitles(t, s), []string{"Dune", "Solaris"}; !slices.Equal(got, want) {
		t.Errorf("offline listing = %v, want %v", got, want)
	}
	if text, err := readCurrentText(t, s, fixture.ids["Dune"]); err != nil || text != "Dune text" {
		t.Errorf("downloaded book offline = %q, %v", text, err)
	}
	if _, err := readCurrentText(t, s, fixture.ids["Solaris"]); !errors.Is(err, ErrBookNotDownloaded) {
		t.Errorf("book without a copy offline: error = %v, want %v", err, ErrBookNotDownloaded)
	}
	if calls := counter.take(); len(calls) != 1 {
		t.Errorf("source calls while down = %v, want only the first", calls)
	}
}

func TestRescanProbesTrippedSource(t *testing.T) {
	fixture := seedOfflineSource(t)
	s, source, _ := openOffline(t, fixture.libRoot, t.TempDir(), false)

	source.down.Store(true)
	if _, err := readCurrentText(t, s, fixture.ids["Solaris"]); !errors.Is(err, ErrBookNotDownloaded) {
		t.Fatalf("read while down = %v, want %v", err, ErrBookNotDownloaded)
	}
	source.down.Store(false)

	if _, err := s.RescanUnthrottled(); err != nil {
		t.Fatalf("Rescan after the source came back: %v", err)
	}
	if text, err := readCurrentText(t, s, fixture.ids["Solaris"]); err != nil || text != "Solaris text" {
		t.Errorf("read after rescan = %q, %v", text, err)
	}
}
