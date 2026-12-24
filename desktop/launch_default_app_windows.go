package main

import (
	"errors"
	"runtime"
	"syscall"

	"github.com/voilelab/plainshelf/internal/util"
	"golang.org/x/sys/windows"
)

func launchDefaultApp(path string) error {
	file, err := windows.UTF16PtrFromString(path)
	if err != nil {
		return util.Errorf("opening file: %w", err)
	}

	runtime.LockOSThread()
	defer runtime.UnlockOSThread()
	// ShellExecuteW may delegate to shell extensions that need COM; S_FALSE means it was already initialized.
	err = windows.CoInitializeEx(0, windows.COINIT_APARTMENTTHREADED|windows.COINIT_DISABLE_OLE1DDE)
	if err == nil || errors.Is(err, syscall.Errno(windows.S_FALSE)) {
		defer windows.CoUninitialize()
	}

	err = windows.ShellExecute(0, nil, file, nil, nil, windows.SW_SHOWNORMAL)
	if errors.Is(err, windows.ERROR_NO_ASSOCIATION) {
		return util.Errorf("%w: %w", errNoDefaultApp, err)
	}
	if err != nil {
		return util.Errorf("opening file: %w", err)
	}
	return nil
}
