package shelf

import (
	"bytes"
	"errors"
	"os"
	"path"
	"testing"
)

type movedBookFixture struct {
	shelf  *Shelf
	book   *Book
	libDir string
}

func newMovedBookFixture(t *testing.T) movedBookFixture {
	t.Helper()
	libDir := path.Join(t.TempDir(), "shelf_test")
	s := newTestShelf(t, &ShelfConf{LibRoot: libDir})
	book, err := s.NewBook(FolderPath{"origin"}, "Title")
	if err != nil {
		t.Fatalf("NewBook: %v", err)
	}
	return movedBookFixture{shelf: s, book: book, libDir: libDir}
}

func (f movedBookFixture) metaBytes(t *testing.T) []byte {
	t.Helper()
	bs, err := os.ReadFile(path.Join(f.libDir, f.book.PackagePath(), BookMetaFile))
	if err != nil {
		t.Fatalf("read book.json: %v", err)
	}
	return bs
}

func (f movedBookFixture) assertUnmoved(t *testing.T, wantMeta []byte) {
	t.Helper()
	listing, err := f.shelf.GetBookListing(f.book.ID())
	if err != nil {
		t.Fatalf("GetBookListing: %v", err)
	}
	if !listing.Folders.Equal(FolderPath{"origin"}) {
		t.Fatalf("folder = %v, a refused call must leave the book in origin", listing.Folders)
	}
	movedDir := path.Join(f.libDir, booksFolder, "target", path.Base(f.book.PackagePath()))
	if _, err := os.Stat(movedDir); !errors.Is(err, os.ErrNotExist) {
		t.Fatalf("stat %s: %v, want the package gone from target", movedDir, err)
	}
	if got := f.metaBytes(t); !bytes.Equal(got, wantMeta) {
		t.Fatalf("book.json changed by a refused call:\nwant %s\ngot  %s", wantMeta, got)
	}
}

func setTitle(title string) func(*BookMeta) {
	return func(meta *BookMeta) { meta.Title = title }
}

func TestMoveEditWriteAfterCheckStays(t *testing.T) {
	f := newMovedBookFixture(t)
	opened, err := MetaRevision(f.book.GetMeta())
	if err != nil {
		t.Fatal(err)
	}
	if err := f.book.CheckRevision(opened); err != nil {
		t.Fatalf("caller's early check: %v", err)
	}

	other := f.book.GetMeta()
	other.Authors = []string{"Other writer"}
	if err := f.book.SetMeta(other); err != nil {
		t.Fatalf("interleaved SetMeta: %v", err)
	}
	afterOther := f.metaBytes(t)

	_, err = f.shelf.MoveBookAndEditMeta(f.book.ID(), FolderPath{"target"}, &opened, setTitle("Mine"))
	if !errors.Is(err, ErrBookMetaConflict) {
		t.Fatalf("err = %v, want ErrBookMetaConflict", err)
	}
	f.assertUnmoved(t, afterOther)
}

func TestMoveEditInvalidMetaMovesBack(t *testing.T) {
	f := newMovedBookFixture(t)
	before := f.metaBytes(t)
	revision, err := MetaRevision(f.book.GetMeta())
	if err != nil {
		t.Fatal(err)
	}

	for _, base := range []*string{&revision, nil} {
		_, err := f.shelf.MoveBookAndEditMeta(f.book.ID(), FolderPath{"target"}, base,
			func(meta *BookMeta) { meta.Language = "not a tag!" })
		if !errors.Is(err, ErrInvalidLanguageTag) {
			t.Fatalf("revision %v: err = %v, want ErrInvalidLanguageTag", base != nil, err)
		}
		f.assertUnmoved(t, before)
	}

	book, err := f.shelf.GetBook(f.book.ID())
	if err != nil {
		t.Fatalf("GetBook after undo: %v", err)
	}
	if book.PackagePath() != f.book.PackagePath() {
		t.Fatalf("cached path = %s, want %s", book.PackagePath(), f.book.PackagePath())
	}
}

func TestMoveEditCurrentRevisionApplies(t *testing.T) {
	f := newMovedBookFixture(t)
	revision, err := MetaRevision(f.book.GetMeta())
	if err != nil {
		t.Fatal(err)
	}

	moved, err := f.shelf.MoveBookAndEditMeta(f.book.ID(), FolderPath{"target"}, &revision, setTitle("Mine"))
	if err != nil {
		t.Fatalf("MoveBookAndEditMeta: %v", err)
	}
	if moved.GetMeta().Title != "Mine" {
		t.Fatalf("title = %q, want the edit applied", moved.GetMeta().Title)
	}
	listing, err := f.shelf.GetBookListing(f.book.ID())
	if err != nil {
		t.Fatalf("GetBookListing: %v", err)
	}
	if !listing.Folders.Equal(FolderPath{"target"}) || listing.Book.GetMeta().Title != "Mine" {
		t.Fatalf("listing = %v %q, want target and the edit", listing.Folders, listing.Book.GetMeta().Title)
	}
}
