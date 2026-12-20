package shelf

import (
	"context"
	"errors"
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
	holder  bool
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
	if err := l.lock(); err != nil {
		return err
	}
	l.holder = writeLockHolder(l.path, currentLockHolder(time.Now())) == nil
	return nil
}

func (l *flockLock) lock() error {
	if l.timeout == 0 {
		if err := l.fl.Lock(); err != nil {
			return lockAcquireError(l.path, err)
		}
		return nil
	}
	ctx, cancel := context.WithTimeout(context.Background(), l.timeout)
	defer cancel()
	locked, err := l.fl.TryLockContext(ctx, lockRetryDelay)
	if err != nil && !errors.Is(err, context.DeadlineExceeded) {
		return lockAcquireError(l.path, err)
	}
	if !locked {
		return lockedError(l.path)
	}
	return nil
}

func (l *flockLock) Close() error {
	if l.holder {
		_ = os.Remove(holderPath(l.path))
		l.holder = false
	}
	return l.fl.Close()
}

type noneLock struct{}

func newNoneLock() ShelfLock { return noneLock{} }

func (noneLock) Acquire() error { return nil }
func (noneLock) Close() error   { return nil }
