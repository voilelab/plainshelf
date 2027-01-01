package shelf

import (
	"errors"
	"testing"
	"time"
)

func managerWithShelf(t *testing.T) (*ShelfManager, ShelfConfWithID) {
	t.Helper()
	sm := NewShelfManager()
	t.Cleanup(func() { _ = sm.Close() })
	conf := ShelfConfWithID{ID: "primary", Name: "Primary", LibRoot: t.TempDir()}
	if err := sm.AddShelf(conf); err != nil {
		t.Fatal(err)
	}
	waitShelfReady(t, sm, conf.ID)
	return sm, conf
}

func acquireShelf(t *testing.T, sm *ShelfManager, id string) *ShelfLease {
	t.Helper()
	lease, err := sm.Acquire(id)
	if err != nil {
		t.Fatalf("Acquire(%q): %v", id, err)
	}
	t.Cleanup(lease.Release)
	return lease
}

func waitShelfClosing(t *testing.T, sm *ShelfManager, id string) {
	t.Helper()
	for deadline := time.Now().Add(5 * time.Second); time.Now().Before(deadline); time.Sleep(time.Millisecond) {
		lease, err := sm.Acquire(id)
		if errors.Is(err, ErrShelfInitializing) {
			return
		}
		if err != nil {
			t.Fatal(err)
		}
		lease.Release()
	}
	t.Fatalf("shelf %q never started closing", id)
}

func TestReopenWaitsForLeases(t *testing.T) {
	sm, conf := managerWithShelf(t)
	first := acquireShelf(t, sm, conf.ID)
	second := first.Retain()

	conf.ReadOnly = true
	updated := make(chan error, 1)
	go func() { updated <- sm.UpdateShelf(conf) }()
	waitShelfClosing(t, sm, conf.ID)

	first.Release()
	first.Release()
	if _, err := second.Shelf.NewBook(nil, "Written while closing"); err != nil {
		t.Fatalf("writing through a held lease: %v", err)
	}
	select {
	case err := <-updated:
		t.Fatalf("UpdateShelf returned %v with a lease still held", err)
	default:
	}

	second.Release()
	if err := <-updated; err != nil {
		t.Fatalf("UpdateShelf: %v", err)
	}
	if second.Shelf.ReadOnly() {
		t.Fatal("the update changed the shelf a lease already handed out")
	}
	if !acquireShelf(t, sm, conf.ID).Shelf.ReadOnly() {
		t.Fatal("a new lease does not see the read-only shelf")
	}
}

func TestBusyShelfStaysAsItWas(t *testing.T) {
	sm, conf := managerWithShelf(t)
	sm.DrainTimeout = 10 * time.Millisecond
	lease := acquireShelf(t, sm, conf.ID)

	readOnly := conf
	readOnly.ReadOnly = true
	if err := sm.UpdateShelf(readOnly); !errors.Is(err, ErrShelfBusy) {
		t.Fatalf("UpdateShelf = %v, want ErrShelfBusy", err)
	}
	if err := sm.RemoveShelf(conf.ID); !errors.Is(err, ErrShelfBusy) {
		t.Fatalf("RemoveShelf = %v, want ErrShelfBusy", err)
	}
	if _, err := acquireShelf(t, sm, conf.ID).Shelf.NewBook(nil, "Still writable"); err != nil {
		t.Fatalf("writing after the refusals: %v", err)
	}

	renamed := conf
	renamed.Name = "Renamed"
	if err := sm.UpdateShelf(renamed); err != nil {
		t.Fatalf("renaming a shelf in use: %v", err)
	}
	if lease.Shelf.Name != conf.Name {
		t.Fatalf("the rename changed held data to %q", lease.Shelf.Name)
	}
}

func TestSecondCloseWhileClosing(t *testing.T) {
	sm, conf := managerWithShelf(t)
	lease := acquireShelf(t, sm, conf.ID)
	removed := make(chan error, 1)
	go func() { removed <- sm.RemoveShelf(conf.ID) }()
	waitShelfClosing(t, sm, conf.ID)

	if err := sm.UpdateShelf(conf); !errors.Is(err, ErrShelfBusy) {
		t.Fatalf("UpdateShelf during a removal = %v, want ErrShelfBusy", err)
	}
	if err := sm.RemoveShelf(conf.ID); !errors.Is(err, ErrShelfBusy) {
		t.Fatalf("second RemoveShelf = %v, want ErrShelfBusy", err)
	}
	lease.Release()
	if err := <-removed; err != nil {
		t.Fatalf("RemoveShelf: %v", err)
	}
	if _, err := sm.Acquire(conf.ID); !errors.Is(err, ErrShelfNotFound) {
		t.Fatalf("Acquire after removal = %v, want ErrShelfNotFound", err)
	}
}

func TestManagerCloseDuringDrain(t *testing.T) {
	sm, conf := managerWithShelf(t)
	lease := acquireShelf(t, sm, conf.ID)
	removed := make(chan error, 1)
	go func() { removed <- sm.RemoveShelf(conf.ID) }()
	waitShelfClosing(t, sm, conf.ID)

	if err := sm.Close(); err != nil {
		t.Fatal(err)
	}
	lease.Release()
	if err := <-removed; !errors.Is(err, errManagerClosed) {
		t.Fatalf("RemoveShelf after Close = %v, want errManagerClosed", err)
	}
}

func TestOfflineDirReservation(t *testing.T) {
	sm := NewShelfManager()
	err := sm.WithUnusedOfflineDirs(func() error {
		if err := sm.reserveID("remote", "a"); !errors.Is(err, ErrOfflineDirInUse) {
			t.Errorf("opening a shelf on a directory being moved = %v, want ErrOfflineDirInUse", err)
		}
		return nil
	}, "a", "b")
	if err != nil {
		t.Fatal(err)
	}
	if err := sm.reserveID("remote", "a"); err != nil {
		t.Fatalf("opening after the move: %v", err)
	}
	if err := sm.WithUnusedOfflineDirs(func() error { return nil }, "a"); !errors.Is(err, ErrOfflineDirInUse) {
		t.Fatalf("moving the directory of an opening shelf = %v, want ErrOfflineDirInUse", err)
	}
}
