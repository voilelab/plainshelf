package main

import (
	"bytes"
	"errors"
	"os"
	"path/filepath"
	"testing"
	"time"

	"github.com/voilelab/plainshelf/internal/util"
	"github.com/voilelab/plainshelf/shelf"
)

func stubDefaultApp(t *testing.T, open func(path string) error) {
	t.Helper()
	original := openWithDefaultApp
	openWithDefaultApp = open
	t.Cleanup(func() { openWithDefaultApp = original })
}

func addFileSource(t *testing.T, book *shelf.Book, format string, body []byte) string {
	t.Helper()
	source, err := book.NewFileSource("original."+format, bytes.NewReader(body), shelf.NewSourceOptions{Format: format})
	if err != nil {
		t.Fatal(err)
	}
	return source.ID()
}

func bookWithOriginal(t *testing.T, format string, body []byte) (a *DesktopApp, bookID, sourceID string) {
	t.Helper()
	a = desktopAppWithSecrets(t, newFakeSecrets())
	a.openedCopiesDir = filepath.Join(t.TempDir(), "opened")
	shelfData := mustShelf(t, a, "local")
	if err := shelfData.WaitReady(t.Context()); err != nil {
		t.Fatal(err)
	}
	book, err := shelfData.NewBook(nil, "A/B: Notes")
	if err != nil {
		t.Fatal(err)
	}
	return a, book.ID(), addFileSource(t, book, format, body)
}

func setShelfReadOnly(t *testing.T, a *DesktopApp, shelfID string) {
	t.Helper()
	if err := a.ModifyShelf(ModifyShelfParams{ShelfID: shelfID, Name: "Local", ReadOnly: true}); err != nil {
		t.Fatal(err)
	}
	assertShelfReadOnly(t, a, shelfID, true)
}

func shelfOriginal(t *testing.T, a *DesktopApp, shelfID, bookID, sourceID string) string {
	t.Helper()
	download, err := a.app.OpenSourceDownload(shelfID, bookID, sourceID)
	if err != nil {
		t.Fatal(err)
	}
	defer download.Close()
	var buf bytes.Buffer
	if err := download.Write(&buf); err != nil {
		t.Fatal(err)
	}
	return buf.String()
}

func openedCopies(t *testing.T, a *DesktopApp) []os.DirEntry {
	t.Helper()
	entries, err := os.ReadDir(a.openedCopiesDir)
	if err != nil && !errors.Is(err, os.ErrNotExist) {
		t.Fatal(err)
	}
	return entries
}

func TestOpenExternallyEditsShelfFile(t *testing.T) {
	saves := map[string]func(path string) error{
		"in place": func(path string) error { return os.WriteFile(path, []byte("edited elsewhere"), 0o600) },
		"by rename": func(path string) error {
			if err := os.WriteFile(path+".tmp", []byte("edited elsewhere"), 0o600); err != nil {
				return err
			}
			return os.Rename(path+".tmp", path)
		},
	}
	for _, format := range []string{shelf.BookFormatEPUB, shelf.BookFormatPDF} {
		for name, save := range saves {
			t.Run(format+" "+name, func(t *testing.T) {
				a, bookID, sourceID := bookWithOriginal(t, format, []byte("%PDF-1.7 original"))
				stubDefaultApp(t, save)

				result, err := a.OpenSourceExternally("local", bookID, sourceID)
				if err != nil || result != (ExternalOpenResult{}) {
					t.Fatalf("OpenSourceExternally = %+v, %v; want the shelf file opened", result, err)
				}
				if got := shelfOriginal(t, a, "local", bookID, sourceID); got != "edited elsewhere" {
					t.Errorf("shelf file = %q, want the external edit", got)
				}
				if copies := openedCopies(t, a); len(copies) != 0 {
					t.Errorf("copies = %v, want none for a writable shelf", copies)
				}
			})
		}
	}
}

func TestOpenExternallyReadOnlyShelf(t *testing.T) {
	a, bookID, sourceID := bookWithOriginal(t, shelf.BookFormatPDF, []byte("%PDF-1.7 original"))
	setShelfReadOnly(t, a, "local")
	stubDefaultApp(t, func(path string) error {
		if got, want := filepath.Base(path), "A-B- Notes.pdf"; got != want {
			t.Errorf("copy name = %q, want %q", got, want)
		}
		info, err := os.Stat(path)
		if err != nil {
			return err
		}
		if info.Mode().Perm()&0o222 != 0 {
			t.Errorf("copy mode = %v, want it read-only", info.Mode())
		}
		if err := os.Remove(path); err != nil {
			return err
		}
		return os.WriteFile(path, []byte("edited elsewhere"), 0o600)
	})

	result, err := a.OpenSourceExternally("local", bookID, sourceID)
	if err != nil || result != (ExternalOpenResult{ReadOnlyCopy: true}) {
		t.Fatalf("OpenSourceExternally = %+v, %v; want a read-only copy opened", result, err)
	}
	if got := shelfOriginal(t, a, "local", bookID, sourceID); got != "%PDF-1.7 original" {
		t.Errorf("shelf file = %q, want it untouched", got)
	}
}

func TestOpenExternallyVirtualShelf(t *testing.T) {
	body := []byte("PK\x03\x04 remote epub")
	exporter, url, token := davExportApp(t)
	source, ok := exporter.ShelfManager().GetShelf("default_shelf")
	if !ok {
		t.Fatal("exported shelf missing")
	}
	if err := source.WaitReady(t.Context()); err != nil {
		t.Fatal(err)
	}
	book, err := source.NewBook(nil, "Remote")
	if err != nil {
		t.Fatal(err)
	}
	sourceID := addFileSource(t, book, shelf.BookFormatEPUB, body)
	if _, err := source.ExportBookCache(); err != nil {
		t.Fatal(err)
	}

	a := desktopAppWithSecrets(t, newFakeSecrets())
	a.openedCopiesDir = filepath.Join(t.TempDir(), "opened")
	err = a.AddShelf(AddShelfParams{
		Name:   "Living room",
		Remote: ShelfSourceParams{Source: shelf.SourcePlainShelf, URL: url, Secret: token},
	})
	if err != nil {
		t.Fatal(err)
	}
	if err := mustShelf(t, a, "living-room").WaitReady(t.Context()); err != nil {
		t.Fatal(err)
	}
	var got []byte
	stubDefaultApp(t, func(path string) (err error) {
		got, err = os.ReadFile(path)
		return err
	})

	result, err := a.OpenSourceExternally("living-room", book.ID(), sourceID)
	if err != nil || result != (ExternalOpenResult{ReadOnlyCopy: true}) {
		t.Fatalf("OpenSourceExternally = %+v, %v; want a read-only copy opened", result, err)
	}
	if !bytes.Equal(got, body) {
		t.Fatalf("opened %q, want the remote original", got)
	}
}

func TestOpenExternallyLaunchErrors(t *testing.T) {
	for _, readOnly := range []bool{false, true} {
		a, bookID, sourceID := bookWithOriginal(t, shelf.BookFormatPDF, []byte("%PDF-1.7 original"))
		if readOnly {
			setShelfReadOnly(t, a, "local")
		}
		cases := map[string]error{
			ExternalOpenNoApp:        util.Errorf("wrapped: %w", errNoDefaultApp),
			ExternalOpenLaunchFailed: errors.New("exit status 4"),
		}
		for code, launchErr := range cases {
			stubDefaultApp(t, func(string) error { return launchErr })
			result, err := a.OpenSourceExternally("local", bookID, sourceID)
			if err != nil || result.Code != code {
				t.Errorf("after %v: %+v, %v; want code %s", launchErr, result, err, code)
			}
		}
		if left := openedCopies(t, a); len(left) != 0 {
			t.Errorf("copies left after failed launches: %v", left)
		}
		if got := shelfOriginal(t, a, "local", bookID, sourceID); got != "%PDF-1.7 original" {
			t.Errorf("shelf file after failed launches = %q, want it untouched", got)
		}
	}
}

func TestOpenExternallyOnlyEPUBAndPDF(t *testing.T) {
	for _, readOnly := range []bool{false, true} {
		a, bookID, sourceID := bookWithOriginal(t, shelf.BookFormatCBZ, []byte("PK\x03\x04 cbz"))
		if readOnly {
			setShelfReadOnly(t, a, "local")
		}
		stubDefaultApp(t, func(path string) error {
			t.Errorf("launched %q", path)
			return nil
		})
		if _, err := a.OpenSourceExternally("local", bookID, sourceID); err == nil {
			t.Errorf("a CBZ was accepted (read-only %t), want an error", readOnly)
		}
	}
}

func TestOpenExternallyRefusesSymlink(t *testing.T) {
	a, bookID, sourceID := bookWithOriginal(t, shelf.BookFormatPDF, []byte("%PDF-1.7 original"))
	stubDefaultApp(t, func(path string) error {
		target := filepath.Join(t.TempDir(), "elsewhere.pdf")
		return errors.Join(os.Rename(path, target), os.Symlink(target, path))
	})
	if _, err := a.OpenSourceExternally("local", bookID, sourceID); err != nil {
		t.Fatal(err)
	}
	if _, err := a.OpenSourceExternally("local", bookID, sourceID); err == nil {
		t.Error("a symlink in place of the original was opened, want an error")
	}
}

func TestRemoveStaleCopies(t *testing.T) {
	now := time.Now()
	old := now.Add(-openedCopyMaxAge - time.Hour)
	copiesDir := t.TempDir()
	add := func(name string, dirTime, fileTime time.Time) string {
		dir := filepath.Join(copiesDir, name)
		file := filepath.Join(dir, "book.epub")
		if err := os.Mkdir(dir, 0o700); err != nil {
			t.Fatal(err)
		}
		if err := os.WriteFile(file, []byte("x"), 0o600); err != nil {
			t.Fatal(err)
		}
		if err := errors.Join(os.Chtimes(file, fileTime, fileTime), os.Chtimes(dir, dirTime, dirTime)); err != nil {
			t.Fatal(err)
		}
		return dir
	}
	stale := add("stale", old, old)
	recent := add("recent", now, now)
	edited := add("edited", old, now)

	removeStaleCopies(copiesDir, now)
	removeStaleCopies(filepath.Join(copiesDir, "missing"), now)

	if _, err := os.Stat(stale); !errors.Is(err, os.ErrNotExist) {
		t.Errorf("stale copy: %v, want it removed", err)
	}
	for _, dir := range []string{recent, edited} {
		if _, err := os.Stat(filepath.Join(dir, "book.epub")); err != nil {
			t.Errorf("%s copy: %v, want it kept", filepath.Base(dir), err)
		}
	}
}
