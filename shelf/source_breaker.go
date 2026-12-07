package shelf

import (
	"errors"
	"io"
	"io/fs"
	"sync"
	"time"

	"github.com/voilelab/plainshelf/internal/fsutil"
	"github.com/voilelab/plainshelf/internal/util"
)

var sourceRetryAfter = 30 * time.Second

type sourceBreaker struct {
	inner fsutil.ReadFS

	mu        sync.Mutex
	downUntil time.Time
	lastErr   error
}

type zipSourceBreaker struct {
	*sourceBreaker
}

func newSourceBreaker(inner fsutil.ReadFS) *sourceBreaker {
	return &sourceBreaker{inner: inner}
}

func (b *sourceBreaker) fs() fsutil.ReadFS {
	if _, ok := b.inner.(fsutil.ZipOpener); ok {
		return zipSourceBreaker{b}
	}
	return b
}

func (b *sourceBreaker) reset() {
	if b == nil {
		return
	}
	b.mu.Lock()
	defer b.mu.Unlock()
	b.downUntil, b.lastErr = time.Time{}, nil
}

func (b *sourceBreaker) admit(op, name string) error {
	b.mu.Lock()
	defer b.mu.Unlock()
	now := time.Now()
	if now.Before(b.downUntil) {
		return util.Errorf("%s %q skipped while the source is down: %w", op, name, b.lastErr)
	}
	if !b.downUntil.IsZero() {
		b.downUntil = now.Add(sourceRetryAfter)
	}
	return nil
}

func (b *sourceBreaker) record(err error) {
	b.mu.Lock()
	defer b.mu.Unlock()
	if isSourceDown(err) {
		b.downUntil, b.lastErr = time.Now().Add(sourceRetryAfter), err
		return
	}
	b.downUntil, b.lastErr = time.Time{}, nil
}

func isSourceDown(err error) bool {
	return errors.Is(err, fsutil.ErrSourceUnavailable) && !errors.Is(err, fsutil.ErrSourceUnauthorized)
}

func (b *sourceBreaker) Open(name string) (fs.File, error) {
	if err := b.admit("open", name); err != nil {
		return nil, err
	}
	f, err := b.inner.Open(name)
	b.record(err)
	return f, err
}

func (b *sourceBreaker) ReadDir(name string) ([]fs.DirEntry, error) {
	if err := b.admit("readdir", name); err != nil {
		return nil, err
	}
	entries, err := b.inner.ReadDir(name)
	b.record(err)
	return entries, err
}

func (b *sourceBreaker) Stat(name string) (fs.FileInfo, error) {
	if err := b.admit("stat", name); err != nil {
		return nil, err
	}
	info, err := b.inner.Stat(name)
	b.record(err)
	return info, err
}

func (b zipSourceBreaker) OpenZip(names ...string) (io.ReadCloser, error) {
	first := ""
	if len(names) > 0 {
		first = names[0]
	}
	if err := b.admit("openzip", first); err != nil {
		return nil, err
	}
	rc, err := b.inner.(fsutil.ZipOpener).OpenZip(names...)
	b.record(err)
	return rc, err
}
