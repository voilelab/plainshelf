package main

import (
	"path/filepath"
	"strings"
	"testing"
	"time"

	"github.com/voilelab/plainshelf/internal/readingclose"
	"github.com/voilelab/plainshelf/internal/readingprogress"
)

func holdProgressLock(t *testing.T, store *readingprogress.Store) (release func()) {
	t.Helper()
	locked, unlock, done := make(chan struct{}), make(chan struct{}), make(chan struct{})
	go func() {
		defer close(done)
		_, _ = store.Mutate(func(doc readingprogress.Document) readingprogress.Document {
			close(locked)
			<-unlock
			return doc
		})
	}()
	<-locked
	return func() {
		close(unlock)
		<-done
	}
}

func diskOffset(t *testing.T, store *readingprogress.Store, shelfID, bookID string) int64 {
	t.Helper()
	doc, _, err := store.Read()
	if err != nil {
		t.Fatal(err)
	}
	return doc.Shelves[shelfID][bookID].Offset
}

func newShutdownApp(t *testing.T, timeout time.Duration) (*DesktopApp, *readingprogress.Store, string) {
	app, store, addr, _ := newShutdownAppEnv(t, timeout)
	return app, store, addr
}

func newShutdownAppEnv(t *testing.T, timeout time.Duration) (*DesktopApp, *readingprogress.Store, string, *lanShareEnv) {
	t.Helper()
	env := newLANShareEnv(t)
	st, err := env.share.apply(LANShareParams{Enabled: true, ShelfIDs: []string{"a"}})
	if err != nil {
		t.Fatal(err)
	}
	store := readingprogress.NewStore(filepath.Join(t.TempDir(), "reading_progress.json"))
	app := &DesktopApp{
		app:            env.serverApp,
		lanShare:       env.share,
		progressStager: readingclose.NewStager(store, timeout),
	}
	addr := strings.TrimSuffix(strings.TrimPrefix(st.URL, "http://"), "/dav/")
	return app, store, addr, env
}

func TestShutdownWritesProgressThenStopsLAN(t *testing.T) {
	app, store, addr, env := newShutdownAppEnv(t, time.Second)
	app.StageReadingProgress("a", "book-a", 420, 1000)

	if prevent := app.beforeClose(t.Context()); prevent {
		t.Fatal("beforeClose must allow the close")
	}

	if got := diskOffset(t, store, "a", "book-a"); got != 420 {
		t.Fatalf("persisted offset = %d, want 420", got)
	}
	if lanDialable(addr) {
		t.Fatalf("LAN share still accepts connections on %s after shutdown", addr)
	}
	if live := env.adverts.liveAddrs(); len(live) != 0 {
		t.Fatalf("mDNS adverts after shutdown = %v, want none", live)
	}
}

func newCloseGuardApp(t *testing.T, ackTimeout time.Duration) (*DesktopApp, *fakeNative, string) {
	t.Helper()
	app, _, addr := newShutdownApp(t, time.Second)
	native := &fakeNative{}
	app.native = native
	app.closeGuard.ackTimeout = ackTimeout
	return app, native, addr
}

func (f *fakeNative) quitCount() int {
	f.mu.Lock()
	defer f.mu.Unlock()
	return f.quits
}

func waitForQuit(t *testing.T, native *fakeNative) {
	t.Helper()
	deadline := time.Now().Add(5 * time.Second)
	for native.quitCount() == 0 {
		if time.Now().After(deadline) {
			t.Fatal("app never quit")
		}
		time.Sleep(5 * time.Millisecond)
	}
}

func TestCloseWithUnsavedAsksFrontend(t *testing.T) {
	app, native, addr := newCloseGuardApp(t, 50*time.Millisecond)
	app.SetUnsavedChanges(true)

	if prevent := app.beforeClose(t.Context()); !prevent {
		t.Fatal("beforeClose must cancel the close while changes are unsaved")
	}
	app.AcknowledgeCloseRequest()

	if len(native.events) != 1 || native.events[0].name != closeRequestedEvent {
		t.Fatalf("emitted events = %+v, want one %s", native.events, closeRequestedEvent)
	}
	if native.shown != 1 {
		t.Fatalf("window shown %d times, want 1 so the question is visible", native.shown)
	}
	time.Sleep(200 * time.Millisecond)
	if got := native.quitCount(); got != 0 {
		t.Fatalf("quit calls after the frontend answered = %d, want 0", got)
	}
	if !lanDialable(addr) {
		t.Fatal("a cancelled close must leave the app running")
	}
}

func TestDiscardAndCloseShutsDown(t *testing.T) {
	app, native, addr := newCloseGuardApp(t, time.Minute)
	app.SetUnsavedChanges(true)
	app.beforeClose(t.Context())
	app.AcknowledgeCloseRequest()

	app.DiscardAndClose()

	if got := native.quitCount(); got != 1 {
		t.Fatalf("quit calls = %d, want 1", got)
	}
	if prevent := app.beforeClose(t.Context()); prevent {
		t.Fatal("beforeClose must allow the close after the user discards")
	}
	if lanDialable(addr) {
		t.Fatal("shutdown did not run after the user discarded")
	}
}

func TestCloseContinuesWithoutFrontendAck(t *testing.T) {
	app, native, _ := newCloseGuardApp(t, 50*time.Millisecond)
	app.SetUnsavedChanges(true)

	if prevent := app.beforeClose(t.Context()); !prevent {
		t.Fatal("beforeClose must wait for the frontend first")
	}
	waitForQuit(t, native)
	if prevent := app.beforeClose(t.Context()); prevent {
		t.Fatal("beforeClose must allow the close once the frontend timed out")
	}
}

func TestCloseAsksAgainAfterStaying(t *testing.T) {
	app, native, _ := newCloseGuardApp(t, 50*time.Millisecond)
	app.SetUnsavedChanges(true)
	app.beforeClose(t.Context())
	app.AcknowledgeCloseRequest()

	if prevent := app.beforeClose(t.Context()); !prevent {
		t.Fatal("a second close must ask again")
	}
	waitForQuit(t, native)
}

func TestCloseAllowedAfterSaving(t *testing.T) {
	app, native, _ := newCloseGuardApp(t, time.Minute)
	app.SetUnsavedChanges(true)
	app.SetUnsavedChanges(false)

	if prevent := app.beforeClose(t.Context()); prevent {
		t.Fatal("beforeClose must allow the close once everything is saved")
	}
	if len(native.events) != 0 {
		t.Fatalf("emitted events = %+v, want none", native.events)
	}
}

func TestShutdownTwiceIsNoop(t *testing.T) {
	app, store, _ := newShutdownApp(t, time.Second)
	app.StageReadingProgress("a", "book-a", 420, 1000)
	app.beforeClose(t.Context())

	app.StageReadingProgress("a", "book-a", 999, 2000)
	app.Shutdown()

	if got := diskOffset(t, store, "a", "book-a"); got != 420 {
		t.Fatalf("offset after second shutdown = %d, want 420 from the first", got)
	}
}

func TestShutdownWaitsOnProgressThenCloses(t *testing.T) {
	app, store, addr := newShutdownApp(t, readingclose.DefaultTimeout)
	app.StageReadingProgress("a", "book-a", 420, 1000)
	release := holdProgressLock(t, store)

	done := make(chan struct{})
	go func() {
		app.Shutdown()
		close(done)
	}()

	time.Sleep(200 * time.Millisecond)
	select {
	case <-done:
		t.Fatal("shutdown returned while the progress write was still blocked")
	default:
	}
	if !lanDialable(addr) {
		t.Fatal("LAN share stopped before the progress write finished")
	}

	select {
	case <-done:
	case <-time.After(5 * time.Second):
		t.Fatal("shutdown did not continue after the progress write timed out")
	}
	if lanDialable(addr) {
		t.Fatalf("LAN share still accepts connections on %s after a timed-out write", addr)
	}

	release()
	deadline := time.Now().Add(5 * time.Second)
	for diskOffset(t, store, "a", "book-a") != 420 {
		if time.Now().After(deadline) {
			t.Fatal("late progress write never landed")
		}
		time.Sleep(20 * time.Millisecond)
	}
}
