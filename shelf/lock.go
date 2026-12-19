package shelf

import (
	"context"
	"os"
	"path/filepath"
	"sync"
	"time"

	"github.com/gofrs/flock"
	"github.com/voilelab/plainshelf/internal/util"
)

type ShelfLock interface {
	Acquire() error
	Close() error
}

type writeLockedShelf struct {
	*Shelf
}

func lockShelfForWrite(s *Shelf) writeLockedShelf {
	s.structMu.Lock()
	return writeLockedShelf{s}
}

var transferMu sync.Mutex

func lockForTransfer(source, target *Shelf) (writeLockedShelf, func()) {
	transferMu.Lock()
	source.structMu.RLock()
	locked := lockShelfForWrite(target)
	return locked, func() {
		target.structMu.Unlock()
		source.structMu.RUnlock()
		transferMu.Unlock()
	}
}

type flockLock struct {
	path    string
	fl      *flock.Flock
	timeout time.Duration
}

func newFlockLock(lockFilePath string, timeout time.Duration) ShelfLock {
	return &flockLock{
		path:    lockFilePath,
		fl:      flock.New(lockFilePath),
		timeout: timeout,
	}
}

func (l *flockLock) Acquire() error {
	if err := os.MkdirAll(filepath.Dir(l.path), 0o755); err != nil {
		return util.Errorf("%w", err)
	}
	if l.timeout == 0 {
		if err := l.fl.Lock(); err != nil {
			return util.Errorf("%w", err)
		}
		return nil
	}
	ctx, cancel := context.WithTimeout(context.Background(), l.timeout)
	defer cancel()
	locked, err := l.fl.TryLockContext(ctx, lockRetryDelay)
	if err != nil {
		return util.Errorf("%w: %s: %w", ErrShelfLockTimeout, l.path, err)
	}
	if !locked {
		return util.Errorf("%w: another process holds %s", ErrShelfLockTimeout, l.path)
	}
	return nil
}

func (l *flockLock) Close() error {
	return l.fl.Close()
}

type noneLock struct{}

func newNoneLock() ShelfLock { return noneLock{} }

func (noneLock) Acquire() error { return nil }
func (noneLock) Close() error   { return nil }
