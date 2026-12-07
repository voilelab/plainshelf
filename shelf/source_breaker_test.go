package shelf

import (
	"errors"
	"io/fs"
	"os"
	"slices"
	"testing"
	"time"

	"github.com/voilelab/plainshelf/internal/fsutil"
	"github.com/voilelab/plainshelf/internal/util"
)

type scriptedFS struct {
	err   error
	calls int
}

func (f *scriptedFS) Open(string) (fs.File, error)          { f.calls++; return nil, f.err }
func (f *scriptedFS) ReadDir(string) ([]fs.DirEntry, error) { f.calls++; return nil, f.err }
func (f *scriptedFS) Stat(string) (fs.FileInfo, error)      { f.calls++; return nil, f.err }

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
	if inner.calls != 1 {
		t.Fatalf("source calls while down = %d, want 1", inner.calls)
	}

	time.Sleep(60 * time.Millisecond)
	inner.err = fs.ErrNotExist
	if _, err := b.Stat("a"); !errors.Is(err, fs.ErrNotExist) {
		t.Fatalf("Stat after the retry delay = %v, want ErrNotExist", err)
	}
	if _, err := b.Stat("a"); !errors.Is(err, fs.ErrNotExist) {
		t.Fatalf("Stat after recovery = %v, want ErrNotExist", err)
	}
	if inner.calls != 3 {
		t.Errorf("source calls after recovery = %d, want 3", inner.calls)
	}
}

func TestBreakerIgnoresUnauthorized(t *testing.T) {
	inner := &scriptedFS{err: util.Errorf("%w: %w", fsutil.ErrSourceUnauthorized, fsutil.ErrSourceUnavailable)}
	b := newSourceBreaker(inner)
	_, _ = b.Open("a")
	_, _ = b.Open("a")
	if inner.calls != 2 {
		t.Errorf("source calls after 401s = %d, want 2", inner.calls)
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
