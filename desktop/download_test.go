package main

import (
	"archive/zip"
	"bytes"
	"os"
	"path/filepath"
	"strings"
	"testing"

	"github.com/voilelab/plainshelf/shelf"
)

type savingNative struct {
	fakeNative
	path      string
	suggested string
}

func (n *savingNative) saveFile(_, name string, _ []fileFilter) (string, error) {
	n.suggested = name
	return n.path, nil
}

func TestSaveSourceDownload(t *testing.T) {
	desktopApp := startedDesktopAppWithConfs(t, []*shelf.ShelfConfWithID{
		{ID: "alpha", ShelfConf: shelf.ShelfConf{LibRoot: t.TempDir()}},
	})
	native := &savingNative{path: filepath.Join(t.TempDir(), "saved.pdf")}
	desktopApp.native = native
	book, err := mustShelf(t, desktopApp, "alpha").NewBook(nil, "Paper")
	if err != nil {
		t.Fatal(err)
	}
	body := []byte("%PDF-1.7\n\xff\xfe\x00")
	source, err := book.NewFileSource("scan.pdf", bytes.NewReader(body), shelf.NewSourceOptions{Format: shelf.BookFormatPDF})
	if err != nil {
		t.Fatal(err)
	}

	if err := desktopApp.SaveSourceDownload("alpha", book.ID(), source.ID()); err != nil {
		t.Fatal(err)
	}
	if !strings.HasPrefix(native.suggested, "Paper") || filepath.Ext(native.suggested) != ".pdf" {
		t.Fatalf("suggested name = %q, want the title with .pdf", native.suggested)
	}
	if got, err := os.ReadFile(native.path); err != nil || !bytes.Equal(got, body) {
		t.Fatalf("saved %q (%v), want the original bytes", got, err)
	}
	if left, _ := os.ReadDir(filepath.Dir(native.path)); len(left) != 1 {
		t.Fatalf("files = %v, want only the saved one", left)
	}

	native.path = ""
	if err := desktopApp.SaveSourceDownload("alpha", book.ID(), source.ID()); err != nil {
		t.Fatalf("cancelled dialog: %v", err)
	}
}

func TestSaveBookPackage(t *testing.T) {
	desktopApp := startedDesktopAppWithConfs(t, []*shelf.ShelfConfWithID{
		{ID: "alpha", ShelfConf: shelf.ShelfConf{LibRoot: t.TempDir()}},
	})
	native := &savingNative{path: filepath.Join(t.TempDir(), "saved.zip")}
	desktopApp.native = native
	book, err := mustShelf(t, desktopApp, "alpha").NewBook(nil, "Paper")
	if err != nil {
		t.Fatal(err)
	}

	if err := desktopApp.SaveBookPackage("alpha", book.ID()); err != nil {
		t.Fatal(err)
	}
	if native.suggested != "Paper.bookpkg.zip" {
		t.Errorf("suggested name = %q", native.suggested)
	}
	saved, err := zip.OpenReader(native.path)
	if err != nil {
		t.Fatal(err)
	}
	defer saved.Close()
	if _, err := saved.Open(filepath.Base(book.PackagePath()) + "/" + shelf.BookMetaFile); err != nil {
		t.Errorf("saved package has no book.json: %v", err)
	}
}
