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

func (f movedBookFixture) addSameNamedBook(t *testing.T, folder string) *Book {
	t.Helper()
	other, err := f.shelf.NewBook(FolderPath{folder}, "Title")
	if err != nil {
		t.Fatalf("NewBook in %s: %v", folder, err)
	}
	if path.Base(other.PackagePath()) != path.Base(f.book.PackagePath()) {
		t.Fatalf("package = %s, want the name of %s", other.PackagePath(), f.book.PackagePath())
	}
	return other
}

func TestMoveBookNameTakenGetsNumber(t *testing.T) {
	f := newMovedBookFixture(t)
	occupant := f.addSameNamedBook(t, "target")
	before := f.metaBytes(t)

	moved, err := f.shelf.MoveBook(f.book.ID(), FolderPath{"target"})
	if err != nil {
		t.Fatalf("MoveBook: %v", err)
	}
	if want := path.Join(booksFolder, "target", "title-1"+bookExtension); moved.PackagePath() != want {
		t.Fatalf("package = %s, want %s", moved.PackagePath(), want)
	}
	after, err := os.ReadFile(path.Join(f.libDir, moved.PackagePath(), BookMetaFile))
	if err != nil {
		t.Fatalf("read moved book.json: %v", err)
	}
	if !bytes.Equal(after, before) {
		t.Fatalf("book.json changed by the move:\nwant %s\ngot  %s", before, after)
	}

	listed, err := f.shelf.ListBooks()
	if err != nil {
		t.Fatalf("ListBooks: %v", err)
	}
	if len(listed) != 2 {
		t.Fatalf("listed %d books, want both", len(listed))
	}
	for id, wantPath := range map[string]string{
		f.book.ID():   moved.PackagePath(),
		occupant.ID(): occupant.PackagePath(),
	} {
		book, err := f.shelf.GetBook(id)
		if err != nil {
			t.Fatalf("GetBook(%s): %v", id, err)
		}
		if book.PackagePath() != wantPath || book.Title() != "Title" {
			t.Fatalf("book %s = %s %q, want %s \"Title\"", id, book.PackagePath(), book.Title(), wantPath)
		}
	}
}

func TestMoveBookToOwnFolderKeepsName(t *testing.T) {
	f := newMovedBookFixture(t)

	moved, err := f.shelf.MoveBook(f.book.ID(), FolderPath{"origin"})
	if err != nil {
		t.Fatalf("MoveBook: %v", err)
	}
	if moved.PackagePath() != f.book.PackagePath() {
		t.Fatalf("package = %s, want %s", moved.PackagePath(), f.book.PackagePath())
	}

	before := f.metaBytes(t)
	_, err = f.shelf.MoveBookAndEditMeta(f.book.ID(), FolderPath{"origin"}, nil,
		func(meta *BookMeta) { meta.Language = "not a tag!" })
	if !errors.Is(err, ErrInvalidLanguageTag) {
		t.Fatalf("err = %v, want ErrInvalidLanguageTag", err)
	}
	f.assertUnmoved(t, before)

	edited, err := f.shelf.MoveBookAndEditMeta(f.book.ID(), FolderPath{"origin"}, nil, setTitle("Mine"))
	if err != nil {
		t.Fatalf("MoveBookAndEditMeta: %v", err)
	}
	if edited.PackagePath() != f.book.PackagePath() || edited.Title() != "Mine" {
		t.Fatalf("book = %s %q, want %s \"Mine\"", edited.PackagePath(), edited.Title(), f.book.PackagePath())
	}
}

func TestMoveEditRefusedNameTaken(t *testing.T) {
	f := newMovedBookFixture(t)
	occupant := f.addSameNamedBook(t, "target")
	before := f.metaBytes(t)
	stale := "stale"

	for _, tc := range []struct {
		name     string
		revision *string
		edit     func(*BookMeta)
		want     error
	}{
		{"stale revision", &stale, setTitle("Mine"), ErrBookMetaConflict},
		{"invalid field", nil, func(meta *BookMeta) { meta.Language = "not a tag!" }, ErrInvalidLanguageTag},
	} {
		t.Run(tc.name, func(t *testing.T) {
			_, err := f.shelf.MoveBookAndEditMeta(f.book.ID(), FolderPath{"target"}, tc.revision, tc.edit)
			if !errors.Is(err, tc.want) {
				t.Fatalf("err = %v, want %v", err, tc.want)
			}
			book, err := f.shelf.GetBook(f.book.ID())
			if err != nil {
				t.Fatalf("GetBook: %v", err)
			}
			if book.PackagePath() != f.book.PackagePath() {
				t.Fatalf("package = %s, want %s", book.PackagePath(), f.book.PackagePath())
			}
			if got := f.metaBytes(t); !bytes.Equal(got, before) {
				t.Fatalf("book.json = %s, want %s", got, before)
			}
			entries, err := os.ReadDir(path.Join(f.libDir, booksFolder, "target"))
			if err != nil {
				t.Fatalf("ReadDir target: %v", err)
			}
			if len(entries) != 1 || entries[0].Name() != path.Base(occupant.PackagePath()) {
				t.Fatalf("target holds %v, want only the book already there", entries)
			}
		})
	}
}
