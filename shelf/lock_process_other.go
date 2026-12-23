//go:build !unix && !windows

package shelf

func processExited(int) bool { return false }

func isNoLocksErrno(error) bool { return false }
