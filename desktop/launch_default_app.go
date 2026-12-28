//go:build !windows

package main

import (
	"bytes"
	"errors"
	"os/exec"
	"path/filepath"
	"runtime"
	"strings"
	"time"

	"github.com/voilelab/plainshelf/internal/util"
)

const launchFailureWindow = 3 * time.Second

func launchDefaultApp(path string) error {
	if runtime.GOOS == "darwin" {
		return launchWithOpen("open", path)
	}
	return launchWithXDGOpen("xdg-open", path)
}

func launchWithOpen(opener, path string) error {
	var stderr bytes.Buffer
	cmd := exec.Command(opener, path)
	cmd.Stderr = &stderr
	err := cmd.Run()
	if err == nil {
		return nil
	}
	message := strings.TrimSpace(stderr.String())
	if strings.Contains(message, "No application knows how to open") || strings.Contains(message, "kLSApplicationNotFoundErr") {
		return util.Errorf("%w: %s", errNoDefaultApp, message)
	}
	return util.Errorf("opening file: %w: %s", err, message)
}

// xdg-open (xdg-utils) runs the program in the foreground on desktops it does
// not recognize, so it can stay alive until the user closes that program.
func launchWithXDGOpen(opener, path string) error {
	cmd := exec.Command(opener, path)
	if err := cmd.Start(); err != nil {
		return util.Errorf("opening file: %w", err)
	}
	exited := make(chan error, 1)
	go func() { exited <- cmd.Wait() }()

	select {
	case err := <-exited:
		if err == nil {
			return nil
		}
		if xdgFoundNoApp(err, path) {
			return util.Errorf("%w: %w", errNoDefaultApp, err)
		}
		return util.Errorf("opening file: %w", err)
	case <-time.After(launchFailureWindow):
		return nil
	}
}

// xdg-open(1) exits 3 when a required tool could not be found.
const xdgToolNotFound = 3

func xdgFoundNoApp(openErr error, path string) bool {
	var exit *exec.ExitError
	if errors.As(openErr, &exit) && exit.ExitCode() == xdgToolNotFound {
		return true
	}
	mimeType := map[string]string{".epub": "application/epub+zip", ".pdf": "application/pdf"}[filepath.Ext(path)]
	handler, err := exec.Command("xdg-mime", "query", "default", mimeType).Output()
	return err == nil && len(bytes.TrimSpace(handler)) == 0
}
