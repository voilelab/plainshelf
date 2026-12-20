//go:build windows

package shelf

import (
	"errors"
	"os"
	"syscall"
)

const errInvalidParameter = syscall.Errno(87)

func processExited(pid int) bool {
	p, err := os.FindProcess(pid)
	if err != nil {
		return errors.Is(err, errInvalidParameter)
	}
	_ = p.Release()
	return false
}

func isNoLocksErrno(error) bool { return false }
