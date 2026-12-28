package main

import (
	"errors"
	"fmt"
	"io/fs"
	"log"
	"sync"
	"time"

	"github.com/voilelab/plainshelf/server"
	"github.com/voilelab/plainshelf/shelf"
)

const (
	localLockWait    = 3 * time.Second
	minLocalLockWait = 100 * time.Millisecond

	localShelfNotOpenMsg = "The shelf is not open."
)

type openFailures struct {
	mu      sync.Mutex
	reasons map[string]string
}

func (f *openFailures) set(shelfID, reason string) {
	f.mu.Lock()
	defer f.mu.Unlock()
	if f.reasons == nil {
		f.reasons = map[string]string{}
	}
	f.reasons[shelfID] = reason
}

func (f *openFailures) clear(shelfID string) {
	f.mu.Lock()
	defer f.mu.Unlock()
	delete(f.reasons, shelfID)
}

func (f *openFailures) reason(shelfID string) string {
	f.mu.Lock()
	defer f.mu.Unlock()
	if reason, ok := f.reasons[shelfID]; ok {
		return reason
	}
	return localShelfNotOpenMsg
}

func (a *DesktopApp) openLocalShelves(app *server.App, entries []desktopShelfEntry) []error {
	deadline := time.Now().Add(localLockWait)
	var errs []error
	for _, entry := range entries {
		if err := a.openLocalShelf(app, entry, time.Until(deadline)); err != nil {
			errs = append(errs, fmt.Errorf("shelf %q: %w", entry.Name, err))
		}
	}
	return errs
}

func (a *DesktopApp) openLocalShelf(app *server.App, entry desktopShelfEntry, lockWait time.Duration) error {
	conf := toShelfConfWithID(entry)
	conf.LockTimeout = max(lockWait, minLocalLockWait).String()
	if err := app.AddShelf(conf); err != nil {
		log.Printf("Failed to open local shelf %q: %v", entry.ID, err)
		reason := shelfOpenReason(err)
		a.openFailures.set(entry.ID, reason.Error())
		return reason
	}
	a.openFailures.clear(entry.ID)
	return nil
}

func shelfOpenReason(err error) error {
	if locked, ok := errors.AsType[*shelf.ShelfLockedError](err); ok {
		return locked
	}
	if unsupported, ok := errors.AsType[*shelf.LockUnsupportedError](err); ok {
		return unsupported
	}
	if pathErr, ok := errors.AsType[*fs.PathError](err); ok {
		if errors.Is(pathErr, fs.ErrNotExist) {
			return fmt.Errorf("the folder %s was not found. Reconnect its drive or put the folder back, then retry", pathErr.Path)
		}
		return pathErr
	}
	return err
}
