package shelf

import (
	"io/fs"
	"path"
	"sync"
	"sync/atomic"
	"testing"

	"github.com/voilelab/plainshelf/internal/fsutil"
	"github.com/voilelab/plainshelf/shelf/bookpkg"
)

type bookMetaReadFS struct {
	fsutil.FS
	reads          atomic.Int32
	afterFirstRead func()
}

func (f *bookMetaReadFS) Open(name string) (fs.File, error) {
	file, err := f.FS.Open(name)
	if err != nil || path.Base(name) != BookMetaFile {
		return file, err
	}
	return afterCloseFile{File: file, after: func() {
		if f.reads.Add(1) == 1 && f.afterFirstRead != nil {
			f.afterFirstRead()
		}
	}}, nil
}

type afterCloseFile struct {
	fs.File
	after func()
}

func (f afterCloseFile) Close() error {
	err := f.File.Close()
	f.after()
	return err
}

func newScanEditShelf(t *testing.T) (s *Shelf, bookID string) {
	t.Helper()
	s = newTestShelf(t, &ShelfConf{
		LibRoot:           t.TempDir(),
		LockMode:          "none",
		ScanInterval:      "24h",
		BookCheckInterval: "24h",
	})
	book, err := s.NewBook(FolderPath{}, "Old")
	if err != nil {
		t.Fatalf("NewBook: %v", err)
	}
	return s, book.ID()
}

func TestEditDuringScanIsKept(t *testing.T) {
	s, bookID := newScanEditShelf(t)

	const newTitle = "Edited during the scan"
	s.dbRoot = &bookMetaReadFS{FS: writeRootForTest(t, s), afterFirstRead: func() {
		if _, _, err := s.EditBookMeta(bookID, nil, func(meta *BookMeta) { meta.Title = newTitle }); err != nil {
			t.Errorf("EditBookMeta during the scan: %v", err)
		}
	}}
	if err := s.scanToBookCache(t.Context()); err != nil {
		t.Fatalf("scanToBookCache: %v", err)
	}

	book, err := s.GetBook(bookID)
	if err != nil {
		t.Fatalf("GetBook: %v", err)
	}
	if got := book.Title(); got != newTitle {
		t.Errorf("GetBook title after the scan = %q, want %q", got, newTitle)
	}

	if _, _, err := s.EditBookMeta(bookID, nil, func(meta *BookMeta) { meta.Star = 4 }); err != nil {
		t.Fatalf("EditBookMeta star: %v", err)
	}
	onDisk, err := bookpkg.Open(s.dbRoot, newLoggerForTest(), book.PackagePath())
	if err != nil {
		t.Fatalf("Open: %v", err)
	}
	if meta := onDisk.GetMeta(); meta.Title != newTitle || meta.Star != 4 {
		t.Errorf("book.json has title %q and star %d, want %q and 4", meta.Title, meta.Star, newTitle)
	}
}

type beforeFirstStatFS struct {
	fsutil.FS
	name   string
	before func()
	once   sync.Once
}

func (f *beforeFirstStatFS) Stat(name string) (fs.FileInfo, error) {
	if name == f.name {
		f.once.Do(f.before)
	}
	return f.FS.Stat(name)
}

func TestScanDuringBookCheckIsKept(t *testing.T) {
	s, bookID := newScanEditShelf(t)
	root := writeRootForTest(t, s)
	book, err := s.GetBook(bookID)
	if err != nil {
		t.Fatalf("GetBook: %v", err)
	}
	oldPath := book.PackagePath()
	newPath := path.Join(booksFolder, "moved"+bookExtension)

	hooked := &beforeFirstStatFS{FS: root, name: path.Join(oldPath, BookMetaFile)}
	s.dbRoot = hooked
	hooked.before = func() {}
	if err := s.scanToBookCache(t.Context()); err != nil {
		t.Fatalf("scanToBookCache: %v", err)
	}
	hooked.once = sync.Once{}
	hooked.before = func() {
		if err := root.Rename(oldPath, newPath); err != nil {
			t.Errorf("Rename: %v", err)
		}
		if err := s.scanToBookCache(t.Context()); err != nil {
			t.Errorf("scanToBookCache during the book check: %v", err)
		}
	}
	if err := s.onlyRefreshBooksInCache(t.Context()); err != nil {
		t.Fatalf("onlyRefreshBooksInCache: %v", err)
	}

	listings := s.listBookListingsFromCache()
	if len(listings) != 1 || listings[0].Book.PackagePath() != newPath {
		t.Errorf("listings after the book check = %v, want only the book at %s", listings, newPath)
	}
}

func TestUnchangedBookIsNotReopened(t *testing.T) {
	s, bookID := newScanEditShelf(t)

	root := &bookMetaReadFS{FS: writeRootForTest(t, s)}
	s.dbRoot = root
	if err := s.scanToBookCache(t.Context()); err != nil {
		t.Fatalf("scanToBookCache: %v", err)
	}
	if got := root.reads.Load(); got != 1 {
		t.Fatalf("the scan read book.json %d times, want 1", got)
	}

	for range 3 {
		book, err := s.GetBook(bookID)
		if err != nil {
			t.Fatalf("GetBook: %v", err)
		}
		if book.IsStale() {
			t.Error("IsStale = true for an unchanged book.json")
		}
	}
	if got := root.reads.Load(); got != 1 {
		t.Errorf("book.json was read %d times after GetBook, want 1", got)
	}
}
