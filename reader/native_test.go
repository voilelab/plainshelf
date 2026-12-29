package main

import (
	"context"
	"path/filepath"
	"slices"
	"testing"

	"github.com/voilelab/plainshelf/internal/nativetext"
	"github.com/voilelab/plainshelf/internal/preferences"
	"github.com/wailsapp/wails/v3/pkg/application"
)

type fakeNative struct {
	dir         string
	prompts     []uint
	errors      []string
	titlesAsked []string
	errorWins   []uint
	reloads     []uint
	focuses     []uint
	created     []uint
	current     uint
	titles      map[uint]string
}

func (f *fakeNative) newWindow(title string, prepare func(win uint)) uint {
	win := uint(len(f.created) + 1)
	f.setTitle(win, title)
	prepare(win)
	f.created = append(f.created, win)
	f.current = win
	return win
}

func (f *fakeNative) currentWindow() uint { return f.current }

func (f *fakeNative) openDirectory(win uint, title string) (string, error) {
	f.titlesAsked = append(f.titlesAsked, title)
	f.prompts = append(f.prompts, win)
	return f.dir, nil
}

func (f *fakeNative) showError(win uint, title, _ string) error {
	f.errors = append(f.errors, title)
	f.errorWins = append(f.errorWins, win)
	return nil
}

func (f *fakeNative) setTitle(win uint, title string) {
	if f.titles == nil {
		f.titles = map[uint]string{}
	}
	f.titles[win] = title
}

func (f *fakeNative) reload(win uint) { f.reloads = append(f.reloads, win) }

func (f *fakeNative) focus(win uint) { f.focuses = append(f.focuses, win) }

type fakeWindowID uint

func (f fakeWindowID) ID() uint { return uint(f) }

func windowContext(t *testing.T, win uint) context.Context {
	t.Helper()
	return context.WithValue(t.Context(), application.WindowKey, fakeWindowID(win))
}

func TestOpenBookPackageNonBookShowsError(t *testing.T) {
	app, native := newTestApp(t)
	win := app.Launch(launchArgs{section: noLaunchSection})
	native.dir = t.TempDir()

	if _, err := app.openBookPackageIn(win); err == nil {
		t.Fatal("openBookPackageIn accepted a folder without book.json")
	}
	if !slices.Equal(native.errors, []string{"Cannot open this folder"}) || !slices.Equal(native.errorWins, []uint{win}) {
		t.Fatalf("shown errors = %q on %v, want the not-a-book dialog on window %d", native.errors, native.errorWins, win)
	}
	if len(native.reloads) != 0 {
		t.Fatalf("reloads = %v, want none", native.reloads)
	}
}

func TestOpenBookPackageFillsEmptyWindow(t *testing.T) {
	app, native := newTestApp(t)
	win := app.Launch(launchArgs{section: noLaunchSection})
	native.dir = writeBookPackage(t, testBookID)

	bookID, err := app.openBookPackageIn(win)
	if err != nil {
		t.Fatal(err)
	}
	if bookID != testBookID || !slices.Equal(native.reloads, []uint{win}) || len(native.created) != 1 {
		t.Fatalf("book %q, reloads %v, windows %v; want the empty window reloaded", bookID, native.reloads, native.created)
	}
	if boot := app.bootConfig(win); boot.BookID != testBookID {
		t.Fatalf("boot = %+v, want %s", boot, testBookID)
	}
}

func TestWindowTitleFollowsBook(t *testing.T) {
	app, native := newTestApp(t)
	win := app.Launch(launchArgs{section: noLaunchSection})
	if got := native.titles[win]; got != "PlainShelf Reader" {
		t.Fatalf("empty window title = %q, want PlainShelf Reader", got)
	}

	native.dir = writeBookPackage(t, testBookID)
	if _, err := app.openBookPackageIn(win); err != nil {
		t.Fatal(err)
	}
	if got := native.titles[win]; got != "Dune · PlainShelf Reader" {
		t.Fatalf("title after opening a book = %q, want the book title", got)
	}
}

func TestLaunchedWindowTitleHasBook(t *testing.T) {
	app, native := newTestApp(t)
	win := launchBook(t, app, "")
	if got := native.titles[win]; got != "Dune · PlainShelf Reader" {
		t.Fatalf("launched window title = %q, want the book title", got)
	}
}

func TestOpenBookPackageCancelDoesNothing(t *testing.T) {
	app, native := newTestApp(t)
	win := app.Launch(launchArgs{section: noLaunchSection})

	if bookID, err := app.openBookPackageIn(win); bookID != "" || err != nil {
		t.Fatalf("openBookPackageIn = %q, %v; want empty, nil", bookID, err)
	}
	if len(native.reloads) != 0 || len(native.errors) != 0 || len(native.created) != 1 {
		t.Fatalf("cancel changed windows: %+v", native)
	}
}

func TestOpenBookPackageUsesCallerWindow(t *testing.T) {
	app, native := newTestApp(t)
	app.Launch(launchArgs{section: noLaunchSection})
	second := app.Launch(launchArgs{section: noLaunchSection})
	native.dir = t.TempDir()

	if _, err := app.OpenBookPackage(windowContext(t, second)); err == nil {
		t.Fatal("OpenBookPackage accepted a folder without book.json")
	}
	if !slices.Equal(native.prompts, []uint{second}) || !slices.Equal(native.errorWins, []uint{second}) {
		t.Fatalf("prompts %v, errors on %v; want both on window %d", native.prompts, native.errorWins, second)
	}
}

func TestWindowReadyPromptsForBookOnce(t *testing.T) {
	app, native := newTestApp(t)
	win := app.Launch(launchArgs{section: noLaunchSection})

	app.windowReady(win)
	app.windowReady(win)

	if !slices.Equal(native.prompts, []uint{win}) {
		t.Fatalf("book prompts = %v, want one on window %d", native.prompts, win)
	}
}

func TestWindowReadyWithBookSkipsPrompt(t *testing.T) {
	app, native := newTestApp(t)
	win := launchBook(t, app, "")

	app.windowReady(win)

	if len(native.prompts) != 0 {
		t.Fatalf("book prompts = %v, want none for a window with a book", native.prompts)
	}
}

func TestApplicationMenuOpenBook(t *testing.T) {
	application.New(application.Options{Name: "PlainShelf Reader"})
	app, native := newTestApp(t)
	win := launchBook(t, app, "")
	specs := applicationMenu(app, nativetext.Text{})

	for _, spec := range specs {
		for _, item := range spec.items {
			if item.label != "Open Book…" {
				continue
			}
			if item.accel != "CmdOrCtrl+O" {
				t.Fatalf("Open Book accelerator = %q, want CmdOrCtrl+O", item.accel)
			}
			item.action()
			if !slices.Equal(native.prompts, []uint{win}) {
				t.Fatalf("Open Book prompts = %v, want one on the current window %d", native.prompts, win)
			}
			if _, err := toWailsMenu(specs, nativetext.Text{}); err != nil {
				t.Fatalf("toWailsMenu: %v", err)
			}
			return
		}
	}
	t.Fatal("Open Book menu item not found")
}

func TestNativeTextFollowsLocale(t *testing.T) {
	for _, tc := range []struct {
		locale, file, open, prompt, failure string
	}{
		{"", "File", "Open Book…", "Open a book", "Cannot open this folder"},
		{"en", "File", "Open Book…", "Open a book", "Cannot open this folder"},
		{"zh-Hant", "檔案", "開啟書籍…", "開啟書籍", "無法開啟這個資料夾"},
	} {
		t.Run(tc.locale, func(t *testing.T) {
			app, native := newTestApp(t)
			app.preferences = preferences.NewStore(filepath.Join(t.TempDir(), "preferences.json"), preferences.AppReader)
			if err := app.SetPreference(preferences.LocaleKey, tc.locale); err != nil {
				t.Fatal(err)
			}

			file := applicationMenu(app, app.text())[1]
			if file.label != tc.file || file.items[0].label != tc.open || file.items[0].accel != "CmdOrCtrl+O" {
				t.Errorf("file menu = %q with %q (%s), want %q with %q", file.label, file.items[0].label, file.items[0].accel, tc.file, tc.open)
			}

			native.dir = t.TempDir()
			if _, err := app.openBookPackageIn(app.Launch(launchArgs{section: noLaunchSection})); err == nil {
				t.Fatal("opened a folder without book.json")
			}
			if !slices.Equal(native.titlesAsked, []string{tc.prompt}) || !slices.Equal(native.errors, []string{tc.failure}) {
				t.Errorf("dialogs = %q then %q, want %q then %q", native.titlesAsked, native.errors, tc.prompt, tc.failure)
			}
		})
	}
}
