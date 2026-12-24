//go:build !windows

package main

import (
	"errors"
	"os"
	"path/filepath"
	"testing"
)

func writeScript(t *testing.T, dir, name, body string) string {
	t.Helper()
	path := filepath.Join(dir, name)
	if err := os.WriteFile(path, []byte("#!/bin/sh\n"+body+"\n"), 0o755); err != nil {
		t.Fatal(err)
	}
	return path
}

func TestLaunchDefaultAppErrors(t *testing.T) {
	cases := []struct {
		name     string
		launch   func(opener, path string) error
		opener   string
		mimeApp  string
		wantErr  bool
		wantNone bool
	}{
		{name: "open succeeds", launch: launchWithOpen, opener: "exit 0"},
		{name: "open finds no app", launch: launchWithOpen, wantErr: true, wantNone: true,
			opener: `echo "No application knows how to open URL file:///b.epub (kLSApplicationNotFoundErr)" >&2; exit 1`},
		{name: "open fails otherwise", launch: launchWithOpen, wantErr: true,
			opener: `echo "The file does not exist." >&2; exit 1`},
		{name: "xdg-open succeeds", launch: launchWithXDGOpen, opener: "exit 0"},
		{name: "xdg-open has no tool", launch: launchWithXDGOpen, opener: "exit 3", mimeApp: "viewer.desktop",
			wantErr: true, wantNone: true},
		{name: "xdg-open has no handler", launch: launchWithXDGOpen, opener: "exit 4", wantErr: true, wantNone: true},
		{name: "xdg-open handler fails", launch: launchWithXDGOpen, opener: "exit 4", mimeApp: "viewer.desktop",
			wantErr: true},
		{name: "xdg-open stays running", launch: launchWithXDGOpen, opener: "exec sleep 5"},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			bin := t.TempDir()
			opener := writeScript(t, bin, "opener", tc.opener)
			writeScript(t, bin, "xdg-mime", "echo "+tc.mimeApp)
			t.Setenv("PATH", bin+string(os.PathListSeparator)+os.Getenv("PATH"))

			err := tc.launch(opener, "/copies/b.epub")
			if (err != nil) != tc.wantErr || errors.Is(err, errNoDefaultApp) != tc.wantNone {
				t.Fatalf("launch = %v, want error %t, no app %t", err, tc.wantErr, tc.wantNone)
			}
		})
	}
}

func TestLaunchMissingOpener(t *testing.T) {
	missing := filepath.Join(t.TempDir(), "xdg-open")
	if err := launchWithXDGOpen(missing, "/copies/b.epub"); err == nil {
		t.Fatal("launching without xdg-open succeeded, want an error")
	}
}
