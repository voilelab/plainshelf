package main

import (
	"errors"
	"io/fs"
	"path/filepath"
	"slices"
	"strings"
	"testing"
	"time"

	"github.com/voilelab/plainshelf/internal/nativetext"
	"github.com/voilelab/plainshelf/internal/util"
	"github.com/voilelab/plainshelf/shelf"
)

func assertNoInternalNames(t *testing.T, message string) {
	t.Helper()
	for _, internal := range []string{"main.", "github.com/"} {
		if strings.Contains(message, internal) {
			t.Errorf("message shows %q:\n%s", internal, message)
		}
	}
}

func TestShelfWarningHidesInternals(t *testing.T) {
	locked := func(e shelf.ShelfLockedError) error {
		e.LockPath = "/nas/app/library.lock"
		if e.SelfHeld || e.SameHost || e.Exited {
			e.Holder = &shelf.LockHolder{Host: "nas", PID: 42, Acquired: time.Unix(0, 0)}
		}
		return &e
	}
	failures := map[string]shelfOpenFailure{
		"missing folder":  {err: &fs.PathError{Op: "stat", Path: "/usb", Err: fs.ErrNotExist}},
		"no books folder": {err: &shelf.BooksFolderMissingError{LibRoot: "/usb"}},
		"no permission":   {err: &fs.PathError{Op: "mkdir", Path: "/usb", Err: fs.ErrPermission}},
		"bad path":        {err: &fs.PathError{Op: "mkdir", Path: "/usb", Err: errors.New("not a directory")}},
		"unknown holder":  {err: locked(shelf.ShelfLockedError{})},
		"self held":       {err: locked(shelf.ShelfLockedError{SameHost: true, SelfHeld: true})},
		"stale lock":      {err: locked(shelf.ShelfLockedError{SameHost: true, Exited: true})},
		"other process":   {err: locked(shelf.ShelfLockedError{SameHost: true})},
		"other computer":  {err: &shelf.ShelfLockedError{LockPath: "/nas", Holder: &shelf.LockHolder{Host: "nas", PID: 42}}},
		"locks missing":   {err: &shelf.LockUnsupportedError{LockPath: "/nas", Err: errors.ErrUnsupported}},
		"other local":     {err: util.NewError("duplicate shelf ID")},
		"missing secret":  {remote: true, err: util.Errorf("credential: %w", errSecretNotFound)},
		"locked keychain": {remote: true, err: util.NewError("keychain is locked")},
	}
	for name, failure := range failures {
		t.Run(name, func(t *testing.T) {
			failure.name = "Remote"
			failure.err = util.Errorf("shelf %q: %w", "remote", failure.err)

			english := shelfWarningMessage(nativetext.Text{}, []shelfOpenFailure{failure})
			chinese := shelfWarningMessage(nativetext.For("zh-Hant"), []shelfOpenFailure{failure})
			for _, message := range []string{english, chinese} {
				assertNoInternalNames(t, message)
				if !strings.Contains(message, "Remote") {
					t.Errorf("message does not name the shelf:\n%s", message)
				}
			}
			if hasHan(english) || !strings.Contains(english, "Settings → Shelves") {
				t.Errorf("English message = %s", english)
			}
			for paragraph := range strings.SplitSeq(chinese, "\n\n") {
				if !hasHan(paragraph) {
					t.Errorf("untranslated paragraph %q", paragraph)
				}
			}
		})
	}
}

func TestVirtualShelfWarning(t *testing.T) {
	native := &fakeNative{}
	a := desktopAppWithSecrets(t, newFakeSecrets())
	a.native = native
	a.preferences = newLocalizedApp(t, native, "zh-Hant").preferences
	a.shelfOpenFailures = openVirtualShelves(a.app, []desktopShelfEntry{{
		ID: "nas", Name: "客廳 NAS",
		Source: &shelf.SourceConf{Type: shelf.SourceWebDAV, URL: "http://127.0.0.1:1/dav/", Credential: "host:nas"},
	}})

	a.DomReady(t.Context())

	if len(native.messages) != 1 || native.quits != 0 {
		t.Fatalf("messages = %+v, quits = %d; want one warning", native.messages, native.quits)
	}
	got := native.messages[0]
	want := "「客廳 NAS」：鑰匙圈裡沒有它的 token 或密碼。請重新連線這個書架，再輸入一次。\n\n請到「設定 → 書架」重試或移除。"
	if got.kind != warningDialog || got.title != "有書架無法開啟" || got.message != want {
		t.Fatalf("warning = %+v, want %q", got, want)
	}
}

func TestStartupFailureDialog(t *testing.T) {
	configPath := filepath.Join(t.TempDir(), "shelves.json")
	for name, tc := range map[string]struct {
		err  error
		want string
	}{
		"broken shelf list": {&shelfConfigError{path: configPath, err: errors.New("syntax")}, configPath},
		"unusable path":     {&fs.PathError{Op: "mkdir", Path: "/data", Err: fs.ErrPermission}, "/data"},
		"other":             {errors.New("store locked"), "PlainShelf"},
	} {
		for _, locale := range []string{"en", "zh-Hant"} {
			t.Run(name+" "+locale, func(t *testing.T) {
				native := &fakeNative{}
				app := newLocalizedApp(t, native, locale)
				app.startupErr = util.Errorf("%w", tc.err)

				app.DomReady(t.Context())

				if len(native.messages) != 1 || native.quits != 1 {
					t.Fatalf("messages = %+v, quits = %d; want one error and a quit", native.messages, native.quits)
				}
				got := native.messages[0]
				assertNoInternalNames(t, got.message)
				if got.kind != errorDialog || !strings.Contains(got.message, tc.want) || hasHan(got.title) != (locale == "zh-Hant") {
					t.Fatalf("startup failure dialog = %+v", got)
				}
			})
		}
	}
}

func TestFileDialogsFollowLocale(t *testing.T) {
	for locale, want := range map[string][]string{
		"":        {"Select books to import", "Books", "Select shelf directory", "Save book", "TXT Files (*.txt)"},
		"zh-Hant": {"選擇要匯入的書籍", "書籍", "選擇書架資料夾", "儲存書籍", "TXT 檔案 (*.txt)"},
	} {
		t.Run(locale, func(t *testing.T) {
			native := &fakeNative{}
			app := newLocalizedApp(t, native, locale)
			if _, err := app.OpenBookFiles(); err != nil {
				t.Fatal(err)
			}
			if _, err := app.OpenShelfDirectory(); err != nil {
				t.Fatal(err)
			}
			if err := app.saveDownload("Dune.txt", nil); err != nil {
				t.Fatal(err)
			}
			if !slices.Equal(native.dialogs, want) {
				t.Fatalf("dialogs = %q, want %q", native.dialogs, want)
			}
		})
	}
}
