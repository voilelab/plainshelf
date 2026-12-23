package shelf

import (
	"encoding/json/v2"
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"time"

	"github.com/voilelab/plainshelf/internal/jsonopt"
	"github.com/voilelab/plainshelf/internal/util"
)

const lockHolderFile = "library-lock-holder.json"

var ErrShelfLocked = util.NewError("shelf is open in another process")
var ErrShelfLockUnsupported = util.NewError("the shelf's filesystem does not support file locks")

type LockHolder struct {
	Host     string    `json:"host"`
	PID      int       `json:"pid"`
	Acquired time.Time `json:"acquired"`
}

type ShelfLockedError struct {
	LockPath string
	Holder   *LockHolder
	SameHost bool
	SelfHeld bool
	Exited   bool
}

func (e *ShelfLockedError) Unwrap() error { return ErrShelfLocked }

func (e *ShelfLockedError) Error() string {
	const keepLock = " Do not delete the lock file while another process holds it."
	if e.Holder == nil {
		return fmt.Sprintf("the shelf is locked by another process: %s is held, and the holder did not record who it is. "+
			"Close the other PlainShelf using this shelf, then open it again.%s", e.LockPath, keepLock)
	}
	holder := fmt.Sprintf("PID %d on %s, since %s", e.Holder.PID, e.Holder.Host, e.Holder.Acquired.Format(time.RFC3339))
	switch {
	case e.SelfHeld:
		return fmt.Sprintf("the shelf is already open in this PlainShelf: %s is held by this process (%s). "+
			"The same shelf folder is probably configured twice; remove one of them.", e.LockPath, holder)
	case e.Exited:
		return fmt.Sprintf("the shelf lock is probably stale: %s is still held, but its holder (%s) is no longer running. "+
			"A network drive can keep a lock after the process that took it is gone. "+
			"Wait for the drive to drop the old connection, or end that session on the NAS or file server, then open the shelf again.%s",
			e.LockPath, holder, keepLock)
	case e.SameHost:
		return fmt.Sprintf("the shelf is open in another process: %s is held by %s. "+
			"Close that PlainShelf, then open the shelf again.%s", e.LockPath, holder, keepLock)
	default:
		return fmt.Sprintf("the shelf is open in another process: %s is held by %s. "+
			"Close PlainShelf on that machine, then open the shelf again. "+
			"If that machine no longer runs PlainShelf, the network drive may still hold its lock: "+
			"wait for the drive to drop the old connection, or end that session on the NAS or file server.%s",
			e.LockPath, holder, keepLock)
	}
}

type LockUnsupportedError struct {
	LockPath string
	Err      error
}

func (e *LockUnsupportedError) Unwrap() []error { return []error{ErrShelfLockUnsupported, e.Err} }

func (e *LockUnsupportedError) Error() string {
	return fmt.Sprintf("the shelf's filesystem does not support file locks: locking %s failed (%v). "+
		"Mount the share with lock support, or set lock_mode: none and make sure only one PlainShelf writes to this shelf.",
		e.LockPath, e.Err)
}

func holderPath(lockPath string) string {
	return filepath.Join(filepath.Dir(lockPath), lockHolderFile)
}

func currentLockHolder(now time.Time) LockHolder {
	host, _ := os.Hostname()
	return LockHolder{Host: host, PID: os.Getpid(), Acquired: now.UTC().Truncate(time.Second)}
}

func writeLockHolder(lockPath string, holder LockHolder) error {
	data, err := json.Marshal(holder, jsonopt.Disk())
	if err != nil {
		return util.Errorf("%w", err)
	}
	target := holderPath(lockPath)
	tmp := target + ".tmp"
	if err := os.WriteFile(tmp, data, 0o644); err != nil {
		return util.Errorf("%w", err)
	}
	if err := os.Rename(tmp, target); err != nil {
		_ = os.Remove(tmp)
		return util.Errorf("%w", err)
	}
	return nil
}

func readLockHolder(lockPath string) (*LockHolder, error) {
	data, err := os.ReadFile(holderPath(lockPath))
	if err != nil {
		return nil, util.Errorf("%w", err)
	}
	var holder LockHolder
	if err := json.Unmarshal(data, &holder); err != nil {
		return nil, util.Errorf("%w", err)
	}
	if holder.PID <= 0 {
		return nil, util.NewError("lock holder has no PID")
	}
	return &holder, nil
}

func lockedError(lockPath string) error {
	e := &ShelfLockedError{LockPath: lockPath}
	holder, err := readLockHolder(lockPath)
	if err != nil {
		return e
	}
	e.Holder = holder
	host, _ := os.Hostname()
	e.SameHost = host != "" && host == holder.Host
	if e.SameHost {
		e.SelfHeld = holder.PID == os.Getpid()
		e.Exited = !e.SelfHeld && processExited(holder.PID)
	}
	return e
}

func lockAcquireError(lockPath string, err error) error {
	if isLockUnsupported(err) {
		return &LockUnsupportedError{LockPath: lockPath, Err: err}
	}
	return util.Errorf("locking %s: %w", lockPath, err)
}

func isLockUnsupported(err error) bool {
	return errors.Is(err, errors.ErrUnsupported) || isNoLocksErrno(err)
}
