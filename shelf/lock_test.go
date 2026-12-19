package shelf

import (
	"errors"
	"os"
	"path/filepath"
	"sync"
	"sync/atomic"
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
	if err := second.Acquire(); !errors.Is(err, ErrShelfLockTimeout) {
		t.Fatalf("second Acquire error = %v, want ErrShelfLockTimeout", err)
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
	if second, err := NewShelf(conf); !errors.Is(err, ErrShelfLockTimeout) {
		if second != nil {
			_ = second.Close()
		}
		t.Fatalf("second NewShelf error = %v, want ErrShelfLockTimeout", err)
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
	if second, err := NewShelf(conf); !errors.Is(err, ErrShelfLockTimeout) {
		if second != nil {
			_ = second.Close()
		}
		t.Fatalf("NewShelf after reads and writes on the open shelf: error = %v, want ErrShelfLockTimeout", err)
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
