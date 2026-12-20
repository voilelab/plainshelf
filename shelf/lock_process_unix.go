//go:build unix

package shelf

import (
	"errors"
	"syscall"
)

func processExited(pid int) bool {
	return errors.Is(syscall.Kill(pid, 0), syscall.ESRCH)
}

func isNoLocksErrno(err error) bool {
	return errors.Is(err, syscall.ENOLCK)
}
