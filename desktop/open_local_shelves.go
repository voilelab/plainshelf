package main

import (
	"log"
	"sync"
	"time"

	"github.com/voilelab/plainshelf/internal/nativetext"
	"github.com/voilelab/plainshelf/server"
)

const (
	localLockWait    = 3 * time.Second
	minLocalLockWait = 100 * time.Millisecond

	localShelfNotOpenMsg = "The shelf is not open."
)

type openFailures struct {
	mu   sync.Mutex
	errs map[string]error
}

func (f *openFailures) set(shelfID string, err error) {
	f.mu.Lock()
	defer f.mu.Unlock()
	if f.errs == nil {
		f.errs = map[string]error{}
	}
	f.errs[shelfID] = err
}

func (f *openFailures) clear(shelfID string) {
	f.mu.Lock()
	defer f.mu.Unlock()
	delete(f.errs, shelfID)
}

func (f *openFailures) reason(text nativetext.Text, shelfID string) string {
	f.mu.Lock()
	defer f.mu.Unlock()
	if err, ok := f.errs[shelfID]; ok {
		return localOpenReason(text, err)
	}
	return text.Label(localShelfNotOpenMsg)
}

func (a *DesktopApp) openLocalShelves(app *server.App, entries []desktopShelfEntry) []shelfOpenFailure {
	deadline := time.Now().Add(localLockWait)
	var failures []shelfOpenFailure
	for _, entry := range entries {
		if err := a.openLocalShelf(app, entry, time.Until(deadline)); err != nil {
			failures = append(failures, shelfOpenFailure{name: entry.Name, err: err})
		}
	}
	return failures
}

func (a *DesktopApp) openLocalShelf(app *server.App, entry desktopShelfEntry, lockWait time.Duration) error {
	conf := toShelfConfWithID(entry)
	conf.RequireBooksFolder = true
	conf.LockTimeout = max(lockWait, minLocalLockWait).String()
	if err := app.AddShelf(conf); err != nil {
		log.Printf("Failed to open local shelf %q: %v", entry.ID, err)
		a.openFailures.set(entry.ID, err)
		return err
	}
	a.openFailures.clear(entry.ID)
	return nil
}
