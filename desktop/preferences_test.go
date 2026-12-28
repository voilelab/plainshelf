package main

import (
	"path/filepath"
	"runtime"
	"testing"

	"github.com/voilelab/plainshelf/internal/preferences"
	"github.com/wailsapp/wails/v3/pkg/application"
)

func TestDesktopPreferencesUseSharedPath(t *testing.T) {
	if runtime.GOOS != "linux" {
		t.Skip("path isolation uses XDG_CONFIG_HOME")
	}
	t.Setenv("XDG_CONFIG_HOME", t.TempDir())
	a := NewDesktopApp(&fakeNative{})

	if err := a.SetPreference("app-zoom-level", "1.25"); err != nil {
		t.Fatal(err)
	}
	path, err := preferences.DefaultPath()
	if err != nil {
		t.Fatal(err)
	}
	reader, err := preferences.NewStore(path, preferences.AppReader).Read()
	if err != nil || reader["app-zoom-level"] != "1.25" {
		t.Fatalf("reader preferences = %v, %v", reader, err)
	}
	got, err := a.GetPreferences()
	if err != nil || got["app-zoom-level"] != "1.25" {
		t.Fatalf("desktop preferences = %v, %v", got, err)
	}
}

func TestDesktopWindowOptions(t *testing.T) {
	store := preferences.NewStore(filepath.Join(t.TempDir(), "preferences.json"), preferences.AppDesktop)
	for _, tc := range []struct {
		name, saved         string
		x, y, width, height int
		position            application.WindowStartPosition
	}{
		{"unset", "", 0, 0, 1600, 1200, application.WindowCentered},
		{"saved", `{"x":-40,"y":60,"width":1000,"height":700}`, -40, 60, 1000, 700, application.WindowXY},
		{"not JSON", "1000x700", 0, 0, 1600, 1200, application.WindowCentered},
		{"no size", `{"x":10,"y":20}`, 0, 0, 1600, 1200, application.WindowCentered},
		{"negative size", `{"x":0,"y":0,"width":-1000,"height":700}`, 0, 0, 1600, 1200, application.WindowCentered},
	} {
		t.Run(tc.name, func(t *testing.T) {
			if err := store.Set(preferences.WindowKey, tc.saved); err != nil {
				t.Fatal(err)
			}
			got := windowOptions(store)
			if got.X != tc.x || got.Y != tc.y || got.Width != tc.width || got.Height != tc.height || got.InitialPosition != tc.position {
				t.Fatalf("options = %d,%d %dx%d position %d, want %+v",
					got.X, got.Y, got.Width, got.Height, got.InitialPosition, tc)
			}
		})
	}
}
