package main

import (
	"bytes"
	"crypto/sha256"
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

func bookWithOriginal(t *testing.T, title, format string, body []byte) (a *DesktopApp, bookID, sourceID string) {
	t.Helper()
	a = startedDesktopAppWithShelf(t, "alpha")
	a.openedCopiesDir = filepath.Join(t.TempDir(), "opened")
	book, err := mustShelf(t, a, "alpha").NewBook(nil, title)
	if err != nil {
		t.Fatal(err)
	}
	return a, book.ID(), addFileSource(t, book, format, body)
}

func shelfOriginalHash(t *testing.T, a *DesktopApp, shelfID, bookID, sourceID string) [sha256.Size]byte {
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
	return sha256.Sum256(buf.Bytes())
}

func openedCopies(t *testing.T, a *DesktopApp) []os.DirEntry {
	t.Helper()
	entries, err := os.ReadDir(a.openedCopiesDir)
	if err != nil && !errors.Is(err, os.ErrNotExist) {
		t.Fatal(err)
	}
	return entries
}

func TestOpenExternallyKeepsOriginal(t *testing.T) {
	bodies := map[string][]byte{
		shelf.BookFormatEPUB: []byte("PK\x03\x04 epub bytes"),
		shelf.BookFormatPDF:  []byte("%PDF-1.7\n\xff\xfe\x00"),
	}
	for format, body := range bodies {
		t.Run(format, func(t *testing.T) {
			a, bookID, sourceID := bookWithOriginal(t, "A/B: Notes", format, body)
			before := shelfOriginalHash(t, a, "alpha", bookID, sourceID)
			var opened string
			stubDefaultApp(t, func(path string) error {
				opened = path
				if got, err := os.ReadFile(path); err != nil || !bytes.Equal(got, body) {
					t.Errorf("copy = %q (%v), want the original bytes", got, err)
				}
				return os.WriteFile(path, []byte("edited elsewhere"), 0o600)
			})

			result, err := a.OpenSourceExternally("alpha", bookID, sourceID)
			if err != nil || result.Code != "" {
				t.Fatalf("OpenSourceExternally = %+v, %v; want success", result, err)
			}
			if got, want := filepath.Base(opened), "A-B- Notes."+format; got != want {
				t.Errorf("copy name = %q, want %q", got, want)
			}
			if got, err := os.ReadFile(opened); err != nil || string(got) != "edited elsewhere" {
				t.Errorf("copy after the edit = %q (%v), want it left in place", got, err)
			}
			if shelfOriginalHash(t, a, "alpha", bookID, sourceID) != before {
				t.Error("editing the opened copy changed the original in the shelf")
			}
		})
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
	if err != nil || result.Code != "" {
		t.Fatalf("OpenSourceExternally = %+v, %v; want success", result, err)
	}
	if !bytes.Equal(got, body) {
		t.Fatalf("opened %q, want the remote original", got)
	}
}

func TestOpenExternallyLaunchErrors(t *testing.T) {
	a, bookID, sourceID := bookWithOriginal(t, "Paper", shelf.BookFormatPDF, []byte("%PDF-1.7\n"))
	cases := map[string]error{
		ExternalOpenNoApp:        util.Errorf("wrapped: %w", errNoDefaultApp),
		ExternalOpenLaunchFailed: errors.New("exit status 4"),
	}
	for code, launchErr := range cases {
		stubDefaultApp(t, func(string) error { return launchErr })
		result, err := a.OpenSourceExternally("alpha", bookID, sourceID)
		if err != nil || result.Code != code {
			t.Errorf("after %v: %+v, %v; want code %s", launchErr, result, err, code)
		}
	}
	if left := openedCopies(t, a); len(left) != 0 {
		t.Errorf("copies left after failed launches: %v", left)
	}
}

func TestOpenExternallyOnlyEPUBAndPDF(t *testing.T) {
	a, bookID, sourceID := bookWithOriginal(t, "Comic", shelf.BookFormatCBZ, []byte("PK\x03\x04 cbz"))
	stubDefaultApp(t, func(path string) error {
		t.Errorf("launched %q", path)
		return nil
	})
	if _, err := a.OpenSourceExternally("alpha", bookID, sourceID); err == nil {
		t.Error("a CBZ was accepted, want an error")
	}
	if left := openedCopies(t, a); len(left) != 0 {
		t.Errorf("copies left after a refused format: %v", left)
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
