package main

import (
	"os"
	"os/exec"
	"runtime"
	"strconv"

	"github.com/voilelab/plainshelf/internal/util"
)

var (
	keepAwakeGOOS  = runtime.GOOS
	keepAwakeTool  = "/usr/bin/caffeinate"
	startKeepAwake = startCaffeinate
)

func keepAwakeAvailable() bool {
	if keepAwakeGOOS != "darwin" {
		return false
	}
	_, err := os.Stat(keepAwakeTool)
	return err == nil
}

// caffeinate(8): -i blocks idle system sleep only; -w exits with this process, crash included.
func startCaffeinate() (func(), error) {
	cmd := exec.Command(keepAwakeTool, "-i", "-w", strconv.Itoa(os.Getpid()))
	if err := cmd.Start(); err != nil {
		return nil, util.Errorf("%w", err)
	}
	done := make(chan struct{})
	go func() {
		_ = cmd.Wait()
		close(done)
	}()
	return func() {
		_ = cmd.Process.Kill()
		<-done
	}, nil
}
