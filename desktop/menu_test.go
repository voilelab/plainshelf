package main

import (
	"path/filepath"
	"testing"
	"unicode"

	"github.com/voilelab/plainshelf/internal/nativetext"
	"github.com/voilelab/plainshelf/internal/preferences"
)

func TestApplicationMenuAppRoleOnMacOnly(t *testing.T) {
	t.Parallel()

	app := NewDesktopApp(&fakeNative{})
	if got := applicationMenu(app, nativetext.Text{}, "darwin")[0].role; got != appMenuRole {
		t.Fatalf("darwin first menu role = %v, want app menu", got)
	}
	for _, spec := range applicationMenu(app, nativetext.Text{}, "windows") {
		if spec.role == appMenuRole {
			t.Fatal("windows menu includes the macOS app menu")
		}
	}
}

func TestApplicationMenuActionsRunScripts(t *testing.T) {
	t.Parallel()

	tests := []struct {
		label string
		want  string
	}{
		{label: "Previous Page", want: historyNavigationScript(-1)},
		{label: "Next Page", want: historyNavigationScript(1)},
		{label: "Zoom In", want: zoomScript("in")},
		{label: "Zoom Out", want: zoomScript("out")},
		{label: "Reset Zoom", want: zoomScript("reset")},
	}

	for _, tc := range tests {
		t.Run(tc.label, func(t *testing.T) {
			t.Parallel()

			native := &fakeNative{}
			findMenuItem(t, applicationMenu(NewDesktopApp(native), nativetext.Text{}, "linux"), tc.label).action()
			if len(native.scripts) != 1 || native.scripts[0] != tc.want {
				t.Fatalf("%s ran scripts %q, want [%q]", tc.label, native.scripts, tc.want)
			}
		})
	}
}

func newLocalizedApp(t *testing.T, native *fakeNative, locale string) *DesktopApp {
	t.Helper()
	app := NewDesktopApp(native)
	app.preferences = preferences.NewStore(filepath.Join(t.TempDir(), "preferences.json"), preferences.AppDesktop)
	if err := app.SetPreference(preferences.LocaleKey, locale); err != nil {
		t.Fatal(err)
	}
	return app
}

func hasHan(s string) bool {
	for _, r := range s {
		if unicode.Is(unicode.Han, r) {
			return true
		}
	}
	return false
}

func findMenuItem(t *testing.T, specs []menuSpec, label string) menuItem {
	t.Helper()
	for _, spec := range specs {
		for _, item := range spec.items {
			if item.label == label {
				return item
			}
		}
	}
	t.Fatalf("menu item %q not found", label)
	return menuItem{}
}
