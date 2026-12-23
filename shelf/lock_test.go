package shelf

import (
	"errors"
	"os"
	"path/filepath"
	"strings"
	"sync"
	"sync/atomic"
	"syscall"
	"testing"
	"time"
)

const lockWaitProbe = 50 * time.Millisecond

func TestFlockAcquireTimesOutWhenHeld(t *testing.T) {
	lockPath := filepath.Join(t.TempDir(), "app", "library.lock")
	first := newFlockLock(lockPath, time.Second)
	second := newFlockLock(lockPath, 20*time.Millisecond)
	t.Cleanup(func() {
		_ = second.Close()
		_ = first.Close()
	})

	if err := first.Acquire(); err != nil {
		t.Fatalf("first Acquire: %v", err)
	}
	if err := second.Acquire(); !errors.Is(err, ErrShelfLocked) {
		t.Fatalf("second Acquire error = %v, want ErrShelfLocked", err)
	}
	if err := first.Close(); err != nil {
		t.Fatalf("first Close: %v", err)
	}
	if err := second.Acquire(); err != nil {
		t.Fatalf("second Acquire after the first closed: %v", err)
	}
}

func TestStructuralWritesWaitForEachOther(t *testing.T) {
	s := &Shelf{}
	lockShelfForWrite(s)

	var entered atomic.Bool
	done := make(chan struct{})
	go func() {
		lockShelfForWrite(s)
		entered.Store(true)
		s.structMu.Unlock()
		close(done)
	}()

	time.Sleep(lockWaitProbe)
	if entered.Load() {
		t.Fatal("a second structural write entered while the first still held the lock")
	}
	s.structMu.Unlock()
	<-done
}

func TestTransfersBothWaysDoNotDeadlock(t *testing.T) {
	a, b := &Shelf{}, &Shelf{}
	var wg sync.WaitGroup
	for range 50 {
		for _, pair := range [][2]*Shelf{{a, b}, {b, a}} {
			wg.Go(func() {
				_, unlock := lockForTransfer(pair[0], pair[1])
				unlock()
			})
		}
	}

	finished := make(chan struct{})
	go func() {
		wg.Wait()
		close(finished)
	}()
	select {
	case <-finished:
	case <-time.After(5 * time.Second):
		t.Fatal("transfers A to B and B to A deadlocked")
	}
}

func TestSecondOpenFailsWhileShelfOpen(t *testing.T) {
	root := t.TempDir()
	first := openShelfWithoutCleanup(t, &ShelfConf{LibRoot: root})
	firstOpen := true
	defer func() {
		if firstOpen {
			_ = first.Close()
		}
	}()

	tempMarker := filepath.Join(root, appFolder, appTmpFolder, "in-use")
	if err := os.WriteFile(tempMarker, nil, 0o644); err != nil {
		t.Fatal(err)
	}

	conf := &ShelfConf{LibRoot: root, LockTimeout: "50ms"}
	if second, err := NewShelf(conf); !errors.Is(err, ErrShelfLocked) {
		if second != nil {
			_ = second.Close()
		}
		t.Fatalf("second NewShelf error = %v, want ErrShelfLocked", err)
	}
	if _, err := os.Stat(tempMarker); err != nil {
		t.Fatalf("a refused open removed the open shelf's temporary files: %v", err)
	}

	book, err := first.NewBook(nil, "Held")
	if err != nil {
		t.Fatalf("NewBook: %v", err)
	}
	if _, err := first.GetBook(book.ID()); err != nil {
		t.Fatalf("GetBook: %v", err)
	}
	if _, err := first.MoveBook(book.ID(), FolderPath{"moved"}); err != nil {
		t.Fatalf("MoveBook: %v", err)
	}
	if second, err := NewShelf(conf); !errors.Is(err, ErrShelfLocked) {
		if second != nil {
			_ = second.Close()
		}
		t.Fatalf("NewShelf after reads and writes on the open shelf: error = %v, want ErrShelfLocked", err)
	}

	for _, unlocked := range []*ShelfConf{
		{LibRoot: root, LockMode: "none"},
		{LibRoot: root, ReadOnly: true},
	} {
		s := openShelfWithoutCleanup(t, unlocked)
		if err := s.Close(); err != nil {
			t.Fatalf("Close %+v: %v", unlocked, err)
		}
	}

	firstOpen = false
	if err := first.Close(); err != nil {
		t.Fatalf("first Close: %v", err)
	}
	reopened := openShelfWithoutCleanup(t, conf)
	if err := reopened.Close(); err != nil {
		t.Fatalf("reopened Close: %v", err)
	}
}

func holdLock(t *testing.T) (string, ShelfLock) {
	t.Helper()
	lockPath := filepath.Join(t.TempDir(), "app", "library.lock")
	first := newFlockLock(lockPath, time.Second)
	if err := first.Acquire(); err != nil {
		t.Fatalf("first Acquire: %v", err)
	}
	t.Cleanup(func() { _ = first.Close() })
	return lockPath, first
}

func refusedLock(t *testing.T, lockPath string) *ShelfLockedError {
	t.Helper()
	second := newFlockLock(lockPath, 20*time.Millisecond)
	t.Cleanup(func() { _ = second.Close() })
	locked, ok := errors.AsType[*ShelfLockedError](second.Acquire())
	if !ok {
		t.Fatal("second Acquire did not return *ShelfLockedError")
	}
	return locked
}

func TestLockHolderRecordedAndRemoved(t *testing.T) {
	lockPath, first := holdLock(t)
	host, _ := os.Hostname()

	holder, err := readLockHolder(lockPath)
	if err != nil {
		t.Fatalf("readLockHolder: %v", err)
	}
	if holder.PID != os.Getpid() || holder.Host != host || holder.Acquired.IsZero() {
		t.Fatalf("holder = %+v, want this process on %q with a time", holder, host)
	}

	locked := refusedLock(t, lockPath)
	if !locked.SelfHeld || locked.Holder == nil || locked.Holder.PID != os.Getpid() {
		t.Fatalf("refusal = %+v, want it held by this process", locked)
	}
	if !errors.Is(locked, ErrShelfLocked) {
		t.Fatal("ShelfLockedError does not match ErrShelfLocked")
	}

	if err := first.Close(); err != nil {
		t.Fatal(err)
	}
	if _, err := os.Stat(holderPath(lockPath)); !errors.Is(err, os.ErrNotExist) {
		t.Fatalf("holder file after Close: %v, want it removed", err)
	}
}

func TestLockRefusalNamesOtherHolder(t *testing.T) {
	lockPath, _ := holdLock(t)
	host, _ := os.Hostname()
	since := time.Date(2026, 12, 20, 9, 30, 0, 0, time.UTC)

	for _, tt := range []struct {
		name   string
		holder LockHolder
		want   []string
	}{
		{"live process on this host", LockHolder{Host: host, PID: os.Getppid(), Acquired: since},
			[]string{"is open in another process", lockPath, "2026-12-20T09:30:00Z", "Close that PlainShelf"}},
		{"other machine", LockHolder{Host: "nas-reader", PID: 4242, Acquired: since},
			[]string{"PID 4242 on nas-reader", "Close PlainShelf on that machine", "end that session on the NAS"}},
	} {
		t.Run(tt.name, func(t *testing.T) {
			if err := writeLockHolder(lockPath, tt.holder); err != nil {
				t.Fatal(err)
			}
			msg := refusedLock(t, lockPath).Error()
			for _, part := range append(tt.want, "Do not delete the lock file") {
				if !strings.Contains(msg, part) {
					t.Errorf("message %q lacks %q", msg, part)
				}
			}
			if strings.Contains(msg, "retry") {
				t.Errorf("message %q still asks to retry", msg)
			}
		})
	}
}

func TestLockRefusalWithoutHolderFile(t *testing.T) {
	lockPath, _ := holdLock(t)
	if err := os.Remove(holderPath(lockPath)); err != nil {
		t.Fatal(err)
	}
	locked := refusedLock(t, lockPath)
	if locked.Holder != nil {
		t.Fatalf("Holder = %+v, want nil", locked.Holder)
	}
	if msg := locked.Error(); !strings.Contains(msg, "locked by another process") || !strings.Contains(msg, lockPath) {
		t.Fatalf("message %q does not say another process holds %s", msg, lockPath)
	}
}

func TestRefusedOpenKeepsHolderAndLock(t *testing.T) {
	lockPath, _ := holdLock(t)
	before, err := os.ReadFile(holderPath(lockPath))
	if err != nil {
		t.Fatal(err)
	}
	refusedLock(t, lockPath)
	after, err := os.ReadFile(holderPath(lockPath))
	if err != nil || string(after) != string(before) {
		t.Fatalf("holder file after a refused open = %q (%v), want %q", after, err, before)
	}
	refusedLock(t, lockPath)
}

func TestLockUnsupportedIsNotATimeout(t *testing.T) {
	for _, cause := range []error{syscall.EOPNOTSUPP, errors.ErrUnsupported} {
		err := lockAcquireError("/shelf/app/library.lock", cause)
		if !errors.Is(err, ErrShelfLockUnsupported) || errors.Is(err, ErrShelfLocked) {
			t.Fatalf("%v: error %v, want ErrShelfLockUnsupported only", cause, err)
		}
		if !strings.Contains(err.Error(), "lock_mode: none") {
			t.Fatalf("message %q does not offer lock_mode: none", err)
		}
	}
	if err := lockAcquireError("/shelf/app/library.lock", os.ErrPermission); errors.Is(err, ErrShelfLockUnsupported) {
		t.Fatalf("permission error classified as unsupported: %v", err)
	}
}
