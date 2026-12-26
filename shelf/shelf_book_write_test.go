package shelf

import (
	"errors"
	"os"
	"path"
	"strings"
	"sync"
	"testing"
	"time"
)

const queuedWriteGrace = 50 * time.Millisecond

func newImagesSource(t *testing.T, s *Shelf, bookID, pages string) *SourceMeta {
	t.Helper()
	meta, err := s.AddSource(bookID, true, func(book *Book) (*Source, error) {
		return book.NewSourceWithOptions(strings.NewReader(pages), NewSourceOptions{Format: BookFormatImages})
	})
	if err != nil {
		t.Fatalf("AddSource: %v", err)
	}
	return meta
}

func TestSameBookWritesQueue(t *testing.T) {
	f := newMovedBookFixture(t)
	bookID := f.book.ID()
	source := newImagesSource(t, f.shelf, bookID, "a.png\n")

	writes := map[string]func() error{
		"metadata": func() error {
			_, _, err := f.shelf.EditBookMeta(bookID, nil, func(meta *BookMeta) { meta.Authors = []string{"Queued"} })
			return err
		},
		"cover": func() error { return f.shelf.SetBookCover(bookID, []byte("png"), ".png") },
		"pages": func() error {
			_, err := f.shelf.ReplaceSourcePages(bookID, source.ID, source.MD5Hash, []string{"b.png"})
			return err
		},
		"current source": func() error { return f.shelf.SetCurrentSource(bookID, source.ID) },
		"move": func() error {
			_, err := f.shelf.MoveBook(bookID, FolderPath{"target"})
			return err
		},
	}
	for name, write := range writes {
		t.Run(name, func(t *testing.T) {
			done := make(chan error, 1)
			_, _, err := f.shelf.EditBookMeta(bookID, nil, func(meta *BookMeta) {
				go func() { done <- write() }()
				select {
				case err := <-done:
					t.Errorf("write finished (err %v) while another write held the book", err)
					done <- err
				case <-time.After(queuedWriteGrace):
				}
				meta.Title = name
			})
			if err != nil {
				t.Fatalf("EditBookMeta: %v", err)
			}
			if err := <-done; err != nil {
				t.Fatalf("queued write: %v", err)
			}
			book, err := f.shelf.GetBook(bookID)
			if err != nil {
				t.Fatalf("GetBook: %v", err)
			}
			if got := book.Title(); got != name {
				t.Fatalf("title = %q, want %q kept by the queued write", got, name)
			}
		})
	}
}

func TestPageEditsOfOtherBooksDoNotWait(t *testing.T) {
	f := newMovedBookFixture(t)
	other, err := f.shelf.NewBook(FolderPath{"origin"}, "Other")
	if err != nil {
		t.Fatalf("NewBook: %v", err)
	}
	source := newImagesSource(t, f.shelf, other.ID(), "a.png\n")

	_, _, err = f.shelf.EditBookMeta(f.book.ID(), nil, func(*BookMeta) {
		done := make(chan error, 1)
		go func() {
			_, err := f.shelf.ReplaceSourcePages(other.ID(), source.ID, source.MD5Hash, []string{"b.png"})
			done <- err
		}()
		select {
		case err := <-done:
			if err != nil {
				t.Errorf("ReplaceSourcePages: %v", err)
			}
		case <-time.After(10 * time.Second):
			t.Error("a page edit waited for a write to another book")
		}
	})
	if err != nil {
		t.Fatalf("EditBookMeta: %v", err)
	}
}

func TestSamePageListBaseAppliesOnce(t *testing.T) {
	f := newMovedBookFixture(t)
	source := newImagesSource(t, f.shelf, f.book.ID(), "a.png\n")

	const editors = 8
	errs := make([]error, editors)
	var wg sync.WaitGroup
	for i := range editors {
		wg.Go(func() {
			_, errs[i] = f.shelf.ReplaceSourcePages(f.book.ID(), source.ID, source.MD5Hash, []string{"b.png"})
		})
	}
	wg.Wait()

	applied := 0
	for _, err := range errs {
		if err == nil {
			applied++
		} else if !errors.Is(err, ErrPageListConflict) {
			t.Errorf("err = %v, want ErrPageListConflict", err)
		}
	}
	if applied != 1 {
		t.Fatalf("%d edits based on one page list applied, want 1", applied)
	}
}

func TestAddSourceUndoneIfNotCurrent(t *testing.T) {
	f := newMovedBookFixture(t)
	kept := newImagesSource(t, f.shelf, f.book.ID(), "a.png\n")

	_, err := f.shelf.AddSource(f.book.ID(), true, func(book *Book) (*Source, error) {
		return book.NewFileSource("book.epub", strings.NewReader("epub"), NewSourceOptions{Format: BookFormatEPUB})
	})
	if !errors.Is(err, ErrArchiveNotCurrent) {
		t.Fatalf("err = %v, want ErrArchiveNotCurrent", err)
	}
	book, err := f.shelf.GetBook(f.book.ID())
	if err != nil {
		t.Fatalf("GetBook: %v", err)
	}
	sources, err := book.ListSource()
	if err != nil {
		t.Fatalf("ListSource: %v", err)
	}
	if len(sources) != 1 || sources[0].ID() != kept.ID || book.CurrentSource() != kept.ID {
		t.Fatalf("sources = %d, current %q, want only %q", len(sources), book.CurrentSource(), kept.ID)
	}
}

func TestHashRepairSkipsRewrittenSource(t *testing.T) {
	f := newMovedBookFixture(t)
	bookID := f.book.ID()
	created, err := f.shelf.AddSource(bookID, true, func(book *Book) (*Source, error) {
		return book.NewSource(strings.NewReader("first"))
	})
	if err != nil {
		t.Fatalf("AddSource: %v", err)
	}
	book, err := f.shelf.GetBook(bookID)
	if err != nil {
		t.Fatalf("GetBook: %v", err)
	}
	read, err := book.GetSource(created.ID)
	if err != nil {
		t.Fatalf("GetSource: %v", err)
	}
	if err := f.shelf.UpdateSourceContent(bookID, created.ID, strings.NewReader("second")); err != nil {
		t.Fatalf("UpdateSourceContent: %v", err)
	}
	metaPath := path.Join(f.libDir, read.FolderPath(), SourceMetaFile)
	before, err := os.ReadFile(metaPath)
	if err != nil {
		t.Fatal(err)
	}

	repaired, err := f.shelf.repairSourceHash(book, read, "hash of an external edit")
	if err != nil || repaired {
		t.Fatalf("repairSourceHash = %v, %v, want a rewritten source left alone", repaired, err)
	}
	after, err := os.ReadFile(metaPath)
	if err != nil {
		t.Fatal(err)
	}
	if string(before) != string(after) {
		t.Fatalf("meta.json changed:\nbefore %s\nafter  %s", before, after)
	}
}
