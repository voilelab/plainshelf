//go:build unix

package shelf

import (
	"errors"
	"os"
	"os/exec"
	"strings"
	"syscall"
	"testing"
)

func TestLockRefusalCallsExitedHolderStale(t *testing.T) {
	cmd := exec.Command(os.Args[0], "-test.run=^$")
	if err := cmd.Run(); err != nil {
		t.Fatal(err)
	}
	lockPath, _ := holdLock(t)
	host, _ := os.Hostname()
	if err := writeLockHolder(lockPath, LockHolder{Host: host, PID: cmd.Process.Pid}); err != nil {
		t.Fatal(err)
	}

	locked := refusedLock(t, lockPath)
	if !locked.Exited {
		t.Fatalf("refusal = %+v, want the exited holder flagged", locked)
	}
	msg := locked.Error()
	for _, part := range []string{"probably stale", "no longer running", "drop the old connection", "Do not delete the lock file"} {
		if !strings.Contains(msg, part) {
			t.Errorf("message %q lacks %q", msg, part)
		}
	}
}

func TestLockENOLCKIsUnsupported(t *testing.T) {
	if err := lockAcquireError("/shelf/app/library.lock", syscall.ENOLCK); !errors.Is(err, ErrShelfLockUnsupported) {
		t.Fatalf("ENOLCK: %v, want ErrShelfLockUnsupported", err)
	}
}
