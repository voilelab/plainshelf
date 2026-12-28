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
	inner      fsutil.ReadFS
	retryAfter time.Duration

	mu        sync.Mutex
	downUntil time.Time
	lastErr   error
	probing   bool
	refused   bool
}

type zipSourceBreaker struct {
	*sourceBreaker
}

func newSourceBreaker(inner fsutil.ReadFS) *sourceBreaker {
	return &sourceBreaker{inner: inner, retryAfter: sourceRetryAfter}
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
	if b.downUntil.IsZero() {
		return nil
	}
	if now := time.Now(); !now.Before(b.downUntil) && !b.probing {
		b.probing = true
		b.downUntil = now.Add(b.retryAfter)
		go b.probe()
	}
	return util.Errorf("%s %q skipped while the source is down: %w", op, name, b.lastErr)
}

func (b *sourceBreaker) probe() {
	_, err := b.inner.Stat(".")
	b.record(err)
	b.mu.Lock()
	b.probing = false
	b.mu.Unlock()
}

func (b *sourceBreaker) record(err error) {
	b.mu.Lock()
	defer b.mu.Unlock()
	b.refused = errors.Is(err, fsutil.ErrSourceUnauthorized)
	if isSourceDown(err) {
		b.downUntil, b.lastErr = time.Now().Add(b.retryAfter), err
		return
	}
	b.downUntil, b.lastErr = time.Time{}, nil
}

func (b *sourceBreaker) credentialRefused() bool {
	if b == nil {
		return false
	}
	b.mu.Lock()
	defer b.mu.Unlock()
	return b.refused
}

func (b *sourceBreaker) down() bool {
	if b == nil {
		return false
	}
	b.mu.Lock()
	defer b.mu.Unlock()
	return !b.downUntil.IsZero()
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
