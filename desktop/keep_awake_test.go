package main

import (
	"errors"
	"os"
	"path/filepath"
	"runtime"
	"strconv"
	"strings"
	"testing"
	"time"
)

type fakeAwake struct {
	holds, starts int
	err           error
}

func useFakeAwake(t *testing.T, goos string) *fakeAwake {
	t.Helper()
	oldGOOS, oldTool, oldStart := keepAwakeGOOS, keepAwakeTool, startKeepAwake
	t.Cleanup(func() { keepAwakeGOOS, keepAwakeTool, startKeepAwake = oldGOOS, oldTool, oldStart })
	f := &fakeAwake{}
	keepAwakeGOOS, keepAwakeTool = goos, os.Args[0]
	startKeepAwake = func() (func(), error) {
		f.starts++
		if f.err != nil {
			return nil, f.err
		}
		f.holds++
		return func() { f.holds-- }, nil
	}
	return f
}

func TestKeepAwakeFollowsListener(t *testing.T) {
	env := newLANShareEnv(t)
	f := useFakeAwake(t, "darwin")
	on := LANShareParams{Enabled: true, ShelfIDs: []string{"a"}, KeepAwake: true}

	st, err := env.share.apply(on)
	if err != nil {
		t.Fatal(err)
	}
	if !st.KeepAwake || !st.KeepAwakeAvailable || f.holds != 1 {
		t.Fatalf("enabled with keep-awake: status %+v, holds %d, want 1", st, f.holds)
	}
	if _, err := env.share.apply(LANShareParams{Enabled: true, ShelfIDs: []string{"a", "b"}, KeepAwake: true}); err != nil {
		t.Fatal(err)
	}
	if f.starts != 1 {
		t.Errorf("changing shelves restarted caffeinate: %d starts", f.starts)
	}
	if _, err := env.share.apply(LANShareParams{Enabled: true, ShelfIDs: []string{"a"}}); err != nil {
		t.Fatal(err)
	}
	if f.holds != 0 {
		t.Errorf("holds after unticking keep-awake = %d, want 0", f.holds)
	}
	if _, err := env.share.apply(on); err != nil {
		t.Fatal(err)
	}
	if err := env.share.disable(); err != nil {
		t.Fatal(err)
	}
	if f.holds != 0 {
		t.Errorf("holds after Stop Sharing = %d, want 0", f.holds)
	}
}

func TestKeepAwakeWaitsForListener(t *testing.T) {
	env := newLANShareEnv(t)
	f := useFakeAwake(t, "darwin")
	st, err := env.share.apply(LANShareParams{ShelfIDs: []string{"a"}, KeepAwake: true})
	if err != nil {
		t.Fatal(err)
	}
	if !st.KeepAwake || f.starts != 0 {
		t.Fatalf("sharing off: status %+v, starts %d, want saved choice and no start", st, f.starts)
	}
}

func TestKeepAwakeOnlyOnMac(t *testing.T) {
	env := newLANShareEnv(t)
	f := useFakeAwake(t, "linux")
	st, err := env.share.apply(LANShareParams{Enabled: true, ShelfIDs: []string{"a"}, KeepAwake: true})
	if err != nil {
		t.Fatal(err)
	}
	if st.KeepAwakeAvailable || f.starts != 0 {
		t.Fatalf("on linux: available %v, starts %d, want false and 0", st.KeepAwakeAvailable, f.starts)
	}
}

func TestKeepAwakeNeedsCaffeinate(t *testing.T) {
	useFakeAwake(t, "darwin")
	keepAwakeTool = filepath.Join(t.TempDir(), "caffeinate")
	if keepAwakeAvailable() {
		t.Fatal("available without the caffeinate binary")
	}
}

func TestKeepAwakeFailureKeepsSharing(t *testing.T) {
	env := newLANShareEnv(t)
	f := useFakeAwake(t, "darwin")
	f.err = errors.New("boom")
	st, err := env.share.apply(LANShareParams{Enabled: true, ShelfIDs: []string{"a"}, KeepAwake: true})
	if err != nil {
		t.Fatal(err)
	}
	if !st.Running || !strings.Contains(st.Error, "boom") {
		t.Fatalf("status = %+v, want running with the caffeinate error", st)
	}
	f.err = nil
	st, err = env.share.apply(LANShareParams{Enabled: true, ShelfIDs: []string{"a"}, KeepAwake: true})
	if err != nil {
		t.Fatal(err)
	}
	if st.Error != "" || f.holds != 1 {
		t.Fatalf("retry: error %q, holds %d, want cleared and 1", st.Error, f.holds)
	}
}

func TestKeepAwakeSurvivesRestart(t *testing.T) {
	env := newLANShareEnv(t)
	f := useFakeAwake(t, "darwin")
	if _, err := env.share.apply(LANShareParams{Enabled: true, ShelfIDs: []string{"a"}, KeepAwake: true}); err != nil {
		t.Fatal(err)
	}
	env.share.stop()
	if f.holds != 0 {
		t.Fatalf("holds after app stop = %d, want 0", f.holds)
	}
	env.share = env.reopen(t)
	env.share.startSaved()
	if f.holds != 1 {
		t.Fatalf("holds after restart = %d, want 1", f.holds)
	}
}

func TestCaffeinateReleaseEndsProcess(t *testing.T) {
	if runtime.GOOS == "windows" {
		t.Skip("needs a shell script")
	}
	oldTool := keepAwakeTool
	t.Cleanup(func() { keepAwakeTool = oldTool })
	dir := t.TempDir()
	started := filepath.Join(dir, "started")
	keepAwakeTool = filepath.Join(dir, "caffeinate")
	script := "#!/bin/sh\necho \"$@\" > " + started + "\nexec sleep 60\n"
	if err := os.WriteFile(keepAwakeTool, []byte(script), 0o755); err != nil {
		t.Fatal(err)
	}

	release, err := startCaffeinate()
	if err != nil {
		t.Fatal(err)
	}
	deadline := time.Now().Add(5 * time.Second)
	var args []byte
	for len(args) == 0 && time.Now().Before(deadline) {
		args, _ = os.ReadFile(started)
		time.Sleep(10 * time.Millisecond)
	}
	want := "-i -w " + strconv.Itoa(os.Getpid())
	if got := strings.TrimSpace(string(args)); got != want {
		t.Errorf("caffeinate args = %q, want %q", got, want)
	}

	done := make(chan struct{})
	go func() {
		release()
		close(done)
	}()
	select {
	case <-done:
	case <-time.After(5 * time.Second):
		t.Fatal("release did not end caffeinate")
	}
}
