package shelf

import (
	"errors"
	"slices"
	"sync"
	"time"

	"github.com/voilelab/plainshelf/internal/fsutil"
	"github.com/voilelab/plainshelf/internal/util"
)

type ShelfData struct {
	ID   string
	Name string

	conf ShelfConf

	*Shelf
}

type ShelfConfWithID struct {
	ID string `yaml:"id"`

	Name string `yaml:"name"`

	ShelfConf `yaml:",inline"`
}

var errManagerClosed = util.NewError("shelf manager is closed")

var ErrShelfNotFound = util.NewError("shelf not found")

var ErrShelfBusy = util.NewError("the shelf is still in use")

var ErrOfflineDirInUse = util.NewError("an open virtual shelf still uses these offline copies")

const defaultDrainTimeout = 30 * time.Second

type managedShelf struct {
	data       *ShelfData
	offlineDir string

	users   int
	drained chan struct{}
	claimed bool
}

func (o *managedShelf) closing() bool { return o.drained != nil }

func (o *managedShelf) stopClosing() {
	o.drained = nil
	o.claimed = false
}

type ShelfManager struct {
	DrainTimeout time.Duration

	shelves   map[string]*managedShelf
	opening   map[string]string
	movedDirs []string
	closed    bool
	lock      sync.RWMutex
}

func NewShelfManager() *ShelfManager {
	return &ShelfManager{
		DrainTimeout: defaultDrainTimeout,
		shelves:      make(map[string]*managedShelf),
		opening:      make(map[string]string),
	}
}

type ShelfLease struct {
	Shelf *ShelfData

	manager *ShelfManager
	entry   *managedShelf
	once    sync.Once
}

func (sm *ShelfManager) Acquire(id string) (*ShelfLease, error) {
	sm.lock.Lock()
	defer sm.lock.Unlock()

	entry, exists := sm.shelves[id]
	if !exists {
		return nil, util.Errorf("%w: %q", ErrShelfNotFound, id)
	}
	if entry.closing() {
		return nil, util.Errorf("%w", ErrShelfInitializing)
	}
	entry.users++
	return &ShelfLease{Shelf: entry.data, manager: sm, entry: entry}, nil
}

func (l *ShelfLease) Retain() *ShelfLease {
	l.manager.lock.Lock()
	defer l.manager.lock.Unlock()
	l.entry.users++
	return &ShelfLease{Shelf: l.Shelf, manager: l.manager, entry: l.entry}
}

func (l *ShelfLease) Release() {
	l.once.Do(func() {
		l.manager.lock.Lock()
		defer l.manager.lock.Unlock()
		l.entry.users--
		if l.entry.users == 0 && l.entry.closing() {
			close(l.entry.drained)
		}
	})
}

func (sm *ShelfManager) claimForClosing(id string) (*managedShelf, error) {
	sm.lock.Lock()
	entry, exists := sm.shelves[id]
	switch {
	case !exists:
		sm.lock.Unlock()
		return nil, util.Errorf("shelf with ID %q does not exist", id)
	case sm.closed:
		sm.lock.Unlock()
		return nil, errManagerClosed
	case entry.closing():
		sm.lock.Unlock()
		return nil, util.Errorf("%w: %q", ErrShelfBusy, id)
	}
	drained := make(chan struct{})
	entry.drained = drained
	if entry.users == 0 {
		close(drained)
	}
	sm.lock.Unlock()

	timer := time.NewTimer(sm.DrainTimeout)
	defer timer.Stop()
	select {
	case <-drained:
	case <-timer.C:
	}

	sm.lock.Lock()
	defer sm.lock.Unlock()
	if sm.closed {
		return nil, errManagerClosed
	}
	if entry.users > 0 {
		entry.stopClosing()
		return nil, util.Errorf("%w: %q", ErrShelfBusy, id)
	}
	entry.claimed = true
	return entry, nil
}

func (sm *ShelfManager) AddShelf(conf ShelfConfWithID) error {
	return sm.openAndAdd(conf, "", func() (*Shelf, error) {
		return NewShelf(&conf.ShelfConf)
	})
}

func (sm *ShelfManager) AddVirtualShelf(conf ShelfConfWithID, root fsutil.ReadFS, offlineDir string) error {
	conf.ReadOnly = true
	return sm.openAndAdd(conf, offlineDir, func() (*Shelf, error) {
		return NewShelfFromFS(&conf.ShelfConf, root, offlineDir)
	})
}

func (sm *ShelfManager) openAndAdd(conf ShelfConfWithID, offlineDir string, open func() (*Shelf, error)) error {
	if err := sm.reserveID(conf.ID, offlineDir); err != nil {
		return err
	}

	s, err := open()

	sm.lock.Lock()
	defer sm.lock.Unlock()
	delete(sm.opening, conf.ID)
	if err != nil {
		return util.Errorf("%w", err)
	}
	if sm.closed {
		return errors.Join(errManagerClosed, s.Close())
	}

	if conf.Name == "" {
		conf.Name = conf.ID
	}
	sm.shelves[conf.ID] = &managedShelf{data: newShelfData(s, conf), offlineDir: offlineDir}
	return nil
}

func newShelfData(s *Shelf, conf ShelfConfWithID) *ShelfData {
	return &ShelfData{Shelf: s, Name: conf.Name, ID: conf.ID, conf: conf.ShelfConf}
}

func (sm *ShelfManager) reserveID(id, offlineDir string) error {
	if id == "" {
		return util.Errorf("shelf ID cannot be empty")
	}

	sm.lock.Lock()
	defer sm.lock.Unlock()

	if sm.closed {
		return errManagerClosed
	}
	_, exists := sm.shelves[id]
	_, opening := sm.opening[id]
	if exists || opening {
		return util.Errorf("duplicate shelf ID: %q", id)
	}
	if offlineDir != "" && slices.Contains(sm.movedDirs, offlineDir) {
		return util.Errorf("%w", ErrOfflineDirInUse)
	}
	sm.opening[id] = offlineDir
	return nil
}

func (sm *ShelfManager) WithUnusedOfflineDirs(change func() error, dirs ...string) error {
	if err := sm.reserveOfflineDirs(dirs); err != nil {
		return err
	}
	defer func() {
		sm.lock.Lock()
		defer sm.lock.Unlock()
		sm.movedDirs = slices.DeleteFunc(sm.movedDirs, func(dir string) bool { return slices.Contains(dirs, dir) })
	}()
	return change()
}

func (sm *ShelfManager) reserveOfflineDirs(dirs []string) error {
	sm.lock.Lock()
	defer sm.lock.Unlock()

	used := slices.Clone(sm.movedDirs)
	for _, entry := range sm.shelves {
		used = append(used, entry.offlineDir)
	}
	for _, dir := range sm.opening {
		used = append(used, dir)
	}
	for _, dir := range dirs {
		if slices.Contains(used, dir) {
			return util.Errorf("%w", ErrOfflineDirInUse)
		}
	}
	sm.movedDirs = append(sm.movedDirs, dirs...)
	return nil
}

func (sm *ShelfManager) Close() error {
	sm.lock.Lock()
	defer sm.lock.Unlock()

	sm.closed = true
	errs := make([]error, 0)

	for _, entry := range sm.shelves {
		if entry.claimed {
			continue
		}
		if e := entry.data.Close(); e != nil {
			errs = append(errs, e)
		}
	}

	err := errors.Join(errs...)
	if err != nil {
		return util.Errorf("%w", err)
	}
	return nil
}

func (sm *ShelfManager) GetShelf(id string) (*ShelfData, bool) {
	sm.lock.RLock()
	defer sm.lock.RUnlock()

	entry, exists := sm.shelves[id]
	if !exists {
		return nil, false
	}
	return entry.data, true
}

func (sm *ShelfManager) GetAllShelves() []ShelfData {
	sm.lock.RLock()
	defer sm.lock.RUnlock()

	shelves := make([]ShelfData, 0, len(sm.shelves))
	for _, entry := range sm.shelves {
		shelves = append(shelves, *entry.data)
	}
	return shelves
}

func (sm *ShelfManager) UpdateShelf(conf ShelfConfWithID) error {
	reopen, err := sm.updateInPlace(conf)
	if err != nil || !reopen {
		return err
	}
	return sm.reopenShelf(conf)
}

func (sm *ShelfManager) updateInPlace(conf ShelfConfWithID) (reopen bool, err error) {
	sm.lock.Lock()
	defer sm.lock.Unlock()

	entry, exists := sm.shelves[conf.ID]
	if !exists {
		return false, util.Errorf("shelf with ID %q does not exist", conf.ID)
	}
	if entry.closing() {
		return false, util.Errorf("%w: %q", ErrShelfBusy, conf.ID)
	}
	current := entry.data

	if conf.LibRoot != current.conf.LibRoot {
		return false, util.Errorf("shelf %q lib_root cannot be changed from %q to %q", conf.ID, current.conf.LibRoot, conf.LibRoot)
	}
	if (conf.Source == nil) != (current.conf.Source == nil) || (conf.Source != nil && *conf.Source != *current.conf.Source) {
		return false, util.Errorf("shelf %q source cannot be changed", conf.ID)
	}

	if conf.ReadOnly != current.conf.ReadOnly {
		if current.IsVirtual() {
			return false, util.Errorf("shelf %q is virtual and always read-only", conf.ID)
		}
		return true, nil
	}

	if err := current.SetIntervals(conf.ScanInterval, conf.BookCheckInterval); err != nil {
		return false, util.Errorf("%w", err)
	}

	entry.data = newShelfData(current.Shelf, conf)
	return false, nil
}

func (sm *ShelfManager) reopenShelf(conf ShelfConfWithID) error {
	entry, err := sm.claimForClosing(conf.ID)
	if err != nil {
		return err
	}
	previous := ShelfConfWithID{ID: conf.ID, Name: entry.data.Name, ShelfConf: entry.data.conf}

	if err := sm.closeClaimed(entry); err != nil {
		return util.Errorf("closing shelf %q: %w", conf.ID, err)
	}

	next, err := NewShelf(&conf.ShelfConf)
	if err == nil {
		return sm.replaceClaimed(newShelfData(next, conf))
	}
	restored, restoreErr := NewShelf(&previous.ShelfConf)
	if restoreErr != nil {
		sm.forget(conf.ID)
		return util.Errorf("reopening shelf %q: %w; the previous configuration no longer opens either (%v), so the shelf is now closed", conf.ID, err, restoreErr)
	}
	return errors.Join(util.Errorf("reopening shelf %q: %w", conf.ID, err), sm.replaceClaimed(newShelfData(restored, previous)))
}

func (sm *ShelfManager) closeClaimed(entry *managedShelf) error {
	if err := entry.data.Close(); err != nil {
		sm.lock.Lock()
		defer sm.lock.Unlock()
		entry.stopClosing()
		return util.Errorf("%w", err)
	}
	return nil
}

func (sm *ShelfManager) replaceClaimed(data *ShelfData) error {
	sm.lock.Lock()
	defer sm.lock.Unlock()
	if sm.closed {
		delete(sm.shelves, data.ID)
		return errors.Join(errManagerClosed, data.Close())
	}
	sm.shelves[data.ID] = &managedShelf{data: data}
	return nil
}

func (sm *ShelfManager) forget(id string) {
	sm.lock.Lock()
	defer sm.lock.Unlock()
	delete(sm.shelves, id)
}

func (sm *ShelfManager) RemoveShelf(id string) error {
	entry, err := sm.claimForClosing(id)
	if err != nil {
		return err
	}
	if err := sm.closeClaimed(entry); err != nil {
		return err
	}
	sm.forget(id)
	return nil
}
