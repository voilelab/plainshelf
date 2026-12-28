package main

import (
	"path/filepath"
	"runtime"
	"testing"

	"github.com/voilelab/plainshelf/internal/preferences"
	"github.com/wailsapp/wails/v3/pkg/application"
)

func TestReaderPreferencesShareDesktopFile(t *testing.T) {
	if runtime.GOOS != "linux" {
		t.Skip("path isolation uses XDG_CONFIG_HOME")
	}
	t.Setenv("XDG_CONFIG_HOME", t.TempDir())
	app := NewReaderApp(nil, nil)
	t.Cleanup(func() { app.Shutdown(t.Context()) })

	if err := app.SetPreference("reader-font-size", "26"); err != nil {
		t.Fatal(err)
	}
	if err := app.SetPreference("reader-theme", "sepia"); err != nil {
		t.Fatal(err)
	}
	if err := app.SetPreference("plainshelf.shelf", "reader-shelf"); err != nil {
		t.Fatal(err)
	}

	path, err := preferences.DefaultPath()
	if err != nil {
		t.Fatal(err)
	}
	desktop, err := preferences.NewStore(path, preferences.AppDesktop).Read()
	if err != nil {
		t.Fatal(err)
	}
	if desktop["reader-font-size"] != "26" {
		t.Errorf("desktop reader-font-size = %q, want 26", desktop["reader-font-size"])
	}
	if desktop["reader-theme"] != "sepia" {
		t.Errorf("desktop reader-theme = %q, want sepia", desktop["reader-theme"])
	}
	if _, ok := desktop["plainshelf.shelf"]; ok {
		t.Errorf("reader shelf leaked into desktop: %v", desktop)
	}
	own, err := app.GetPreferences()
	if err != nil || own["plainshelf.shelf"] != "reader-shelf" {
		t.Fatalf("reader preferences = %v, %v", own, err)
	}
}

func TestReaderWindowOptions(t *testing.T) {
	store := preferences.NewStore(filepath.Join(t.TempDir(), "preferences.json"), preferences.AppReader)
	for _, tc := range []struct {
		name, saved         string
		x, y, width, height int
		position            application.WindowStartPosition
	}{
		{"unset", "", 0, 0, 1100, 900, application.WindowCentered},
		{"saved", `{"x":-40,"y":60,"width":1000,"height":700}`, -40, 60, 1000, 700, application.WindowXY},
		{"not JSON", "1000x700", 0, 0, 1100, 900, application.WindowCentered},
		{"no size", `{"x":10,"y":20}`, 0, 0, 1100, 900, application.WindowCentered},
		{"negative size", `{"x":0,"y":0,"width":-1000,"height":700}`, 0, 0, 1100, 900, application.WindowCentered},
	} {
		t.Run(tc.name, func(t *testing.T) {
			if err := store.Set(preferences.WindowKey, tc.saved); err != nil {
				t.Fatal(err)
			}
			got := windowOptions("", store)
			if got.X != tc.x || got.Y != tc.y || got.Width != tc.width || got.Height != tc.height || got.InitialPosition != tc.position {
				t.Fatalf("options = %d,%d %dx%d position %d, want %+v",
					got.X, got.Y, got.Width, got.Height, got.InitialPosition, tc)
			}
		})
	}
}
