package main

import (
	"path/filepath"
	"slices"
	"testing"
	"unicode"

	"github.com/voilelab/plainshelf/internal/nativetext"
	"github.com/voilelab/plainshelf/internal/preferences"
	"github.com/wailsapp/wails/v3/pkg/application"
)

func TestHistoryNavigationScript(t *testing.T) {
	t.Parallel()

	tests := []struct {
		name string
		step int
		want string
	}{
		{
			name: "previous page",
			step: -1,
			want: "window.history.back();",
		},
		{
			name: "next page",
			step: 1,
			want: "window.history.forward();",
		},
		{
			name: "unsupported step",
			step: 0,
			want: "",
		},
	}

	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			t.Parallel()

			if got := historyNavigationScript(tc.step); got != tc.want {
				t.Fatalf("historyNavigationScript(%d) = %q, want %q", tc.step, got, tc.want)
			}
		})
	}
}

func TestApplicationMenuAccelerators(t *testing.T) {
	t.Parallel()

	tests := []struct {
		goos      string
		label     string
		wantAccel string
	}{
		{goos: "darwin", label: "Previous Page", wantAccel: "CmdOrCtrl+Left"},
		{goos: "darwin", label: "Next Page", wantAccel: "CmdOrCtrl+Right"},
		{goos: "linux", label: "Previous Page", wantAccel: "OptionOrAlt+Left"},
		{goos: "windows", label: "Next Page", wantAccel: "OptionOrAlt+Right"},
		{goos: "windows", label: "Zoom In", wantAccel: "CmdOrCtrl+="},
		{goos: "darwin", label: "Reset Zoom", wantAccel: "CmdOrCtrl+0"},
	}

	for _, tc := range tests {
		t.Run(tc.goos+" "+tc.label, func(t *testing.T) {
			t.Parallel()

			item := findMenuItem(t, applicationMenu(NewDesktopApp(&fakeNative{}), nativetext.Text{}, tc.goos), tc.label)
			if item.accel != tc.wantAccel {
				t.Fatalf("%s on %s accelerator = %q, want %q", tc.label, tc.goos, item.accel, tc.wantAccel)
			}
		})
	}
}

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

func TestApplicationMenuTranslates(t *testing.T) {
	application.New(application.Options{Name: "PlainShelf"})
	for _, goos := range []string{"darwin", "linux", "windows"} {
		if _, err := toWailsMenu(applicationMenu(NewDesktopApp(&fakeNative{}), nativetext.Text{}, goos), nativetext.Text{}); err != nil {
			t.Fatalf("toWailsMenu on %s: %v", goos, err)
		}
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

func TestApplicationMenuFollowsLocale(t *testing.T) {
	for _, tc := range []struct {
		locale string
		labels []string
	}{
		{"", []string{"View", "Previous Page", "Next Page", "Zoom In", "Zoom Out", "Reset Zoom"}},
		{"en", []string{"View", "Previous Page", "Next Page", "Zoom In", "Zoom Out", "Reset Zoom"}},
		{"zh-Hant", []string{"檢視", "上一頁", "下一頁", "放大", "縮小", "重設縮放"}},
	} {
		t.Run(tc.locale, func(t *testing.T) {
			app := newLocalizedApp(t, &fakeNative{}, tc.locale)
			for _, goos := range []string{"darwin", "linux", "windows"} {
				specs := applicationMenu(app, app.text(), goos)
				view := specs[len(specs)-1]
				english := applicationMenu(app, nativetext.Text{}, goos)[len(specs)-1]
				labels := []string{view.label}
				for i, item := range view.items {
					labels = append(labels, item.label)
					if item.accel != english.items[i].accel {
						t.Errorf("%s %q accelerator = %q, want %q", goos, item.label, item.accel, english.items[i].accel)
					}
				}
				if !slices.Equal(labels, tc.labels) {
					t.Errorf("%s labels = %q, want %q", goos, labels, tc.labels)
				}
			}
		})
	}
}

func TestEditMenuTranslated(t *testing.T) {
	application.New(application.Options{Name: "PlainShelf"})
	menu, err := toWailsMenu([]menuSpec{{role: editMenuRole}}, nativetext.For("zh-Hant"))
	if err != nil {
		t.Fatal(err)
	}
	edit := menu.ItemAt(0)
	if edit.Label() != "編輯" {
		t.Fatalf("edit menu label = %q, want 編輯", edit.Label())
	}
	english := application.NewEditMenu().GetSubmenu()
	for i := 0; edit.GetSubmenu().ItemAt(i) != nil; i++ {
		item, original := edit.GetSubmenu().ItemAt(i), english.ItemAt(i)
		if original.Label() != "" && !hasHan(item.Label()) {
			t.Errorf("edit menu item %q is not translated", item.Label())
		}
		if item.GetAccelerator() != original.GetAccelerator() {
			t.Errorf("%q accelerator = %q, want %q", item.Label(), item.GetAccelerator(), original.GetAccelerator())
		}
	}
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

func TestZoomScript(t *testing.T) {
	t.Parallel()

	tests := []struct {
		name   string
		action string
		want   string
	}{
		{
			name:   "zoom in",
			action: "in",
			want:   "window.__plainshelfZoom && window.__plainshelfZoom('in');",
		},
		{
			name:   "zoom out",
			action: "out",
			want:   "window.__plainshelfZoom && window.__plainshelfZoom('out');",
		},
		{
			name:   "reset zoom",
			action: "reset",
			want:   "window.__plainshelfZoom && window.__plainshelfZoom('reset');",
		},
		{
			name:   "unknown action",
			action: "unknown",
			want:   "",
		},
	}

	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			t.Parallel()

			if got := zoomScript(tc.action); got != tc.want {
				t.Fatalf("zoomScript(%q) = %q, want %q", tc.action, got, tc.want)
			}
		})
	}
}
