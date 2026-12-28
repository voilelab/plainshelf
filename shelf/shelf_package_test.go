package shelf

import (
	"archive/zip"
	"bytes"
	"crypto/rand"
	"errors"
	"io/fs"
	"maps"
	"os"
	"path"
	"path/filepath"
	"slices"
	"strings"
	"testing"
	"time"

	"github.com/voilelab/plainshelf/shelf/bookpkg"
)

func incompressible(size int) []byte {
	data := make([]byte, size)
	_, _ = rand.Read(data)
	return data
}

func seedPackageBook(t *testing.T, libRoot string) (*Shelf, *Book) {
	t.Helper()

	s := newTestShelf(t, &ShelfConf{LibRoot: libRoot, LockMode: "none", BookCacheWriterID: testWriterID})
	if _, err := s.NewBook(nil, "Other"); err != nil {
		t.Fatal(err)
	}
	book, err := s.NewBook(FolderPath{"fiction"}, "霧 Atlas")
	if err != nil {
		t.Fatal(err)
	}
	if err := book.SetCover(incompressible(64<<10), ".png"); err != nil {
		t.Fatal(err)
	}
	kept, err := book.NewSourceWithOptions(strings.NewReader("# Map\r\n![](assets/a.png)\n"), NewSourceOptions{Format: BookFormatMarkdown})
	if err != nil {
		t.Fatal(err)
	}
	for _, name := range []string{"a.png", "b.png", "c.png"} {
		if err := kept.WriteAsset(name, []byte("image "+name)); err != nil {
			t.Fatal(err)
		}
	}
	if _, err := book.NewFileSource("atlas.pdf", strings.NewReader("%PDF-1.7\xff"), NewSourceOptions{Format: BookFormatPDF}); err != nil {
		t.Fatal(err)
	}
	if err := book.SetCurrentSource(kept.ID()); err != nil {
		t.Fatal(err)
	}
	return s, book
}

func readTree(t *testing.T, fsys fs.FS, root string) map[string]string {
	t.Helper()

	files := map[string]string{}
	err := fs.WalkDir(fsys, root, func(name string, entry fs.DirEntry, err error) error {
		if err != nil || entry.IsDir() {
			return err
		}
		data, err := fs.ReadFile(fsys, name)
		files[name] = string(data)
		return err
	})
	if err != nil {
		t.Fatal(err)
	}
	return files
}

func packBook(t *testing.T, book *Book) *zip.Reader {
	t.Helper()

	download, err := book.OpenPackageDownload()
	if err != nil {
		t.Fatal(err)
	}
	var buf bytes.Buffer
	if err := download.Write(&buf); err != nil {
		t.Fatal(err)
	}
	zr, err := zip.NewReader(bytes.NewReader(buf.Bytes()), int64(buf.Len()))
	if err != nil {
		t.Fatal(err)
	}
	return zr
}

func TestBookPackageOpensInAnotherShelf(t *testing.T) {
	libRoot := t.TempDir()
	_, book := seedPackageBook(t, libRoot)
	pkgDir := filepath.Join(libRoot, book.PackagePath())
	want := readTree(t, os.DirFS(filepath.Dir(pkgDir)), filepath.Base(pkgDir))
	if err := os.WriteFile(filepath.Join(pkgDir, "book.json.Ab3dEf7h.tmp"), []byte("partial"), 0o600); err != nil {
		t.Fatal(err)
	}
	staging := filepath.Join(pkgDir, SourcesFolder, ".source-Ab3dEf.tmp")
	if err := os.Mkdir(staging, 0o755); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(filepath.Join(staging, "source.txt"), []byte("partial"), 0o600); err != nil {
		t.Fatal(err)
	}

	zr := packBook(t, book)
	if got := readTree(t, zr, "."); !maps.Equal(got, want) {
		t.Fatalf("zip holds %q, want %q", slices.Sorted(maps.Keys(got)), slices.Sorted(maps.Keys(want)))
	}

	otherRoot := t.TempDir()
	other := newTestShelf(t, &ShelfConf{LibRoot: otherRoot})
	if err := os.CopyFS(filepath.Join(otherRoot, booksFolder), zr); err != nil {
		t.Fatal(err)
	}
	if _, err := other.Rescan(); err != nil {
		t.Fatal(err)
	}
	moved, err := other.GetBook(book.ID())
	if err != nil {
		t.Fatalf("the unpacked book is not listed under its ID: %v", err)
	}
	if moved.CurrentSource() != book.CurrentSource() {
		t.Errorf("current source = %q, want %q", moved.CurrentSource(), book.CurrentSource())
	}
	if text, err := readCurrentText(t, other, book.ID()); err != nil || !strings.HasPrefix(text, "# Map") {
		t.Errorf("text = %q, %v", text, err)
	}
}

func linkInBook(t *testing.T, libRoot string, book *Book, target string) {
	t.Helper()

	if err := os.Symlink(filepath.FromSlash(target), filepath.Join(libRoot, book.PackagePath(), "link")); err != nil {
		t.Skipf("symlinks unavailable: %v", err)
	}
}

func openReadOnly(t *testing.T, libRoot, bookID string) *Book {
	t.Helper()

	book, err := newTestShelf(t, &ShelfConf{LibRoot: libRoot, ReadOnly: true}).GetBook(bookID)
	if err != nil {
		t.Fatal(err)
	}
	return book
}

func TestBookPackageFollowsLinkInBook(t *testing.T) {
	libRoot := t.TempDir()
	_, book := seedPackageBook(t, libRoot)
	linkInBook(t, libRoot, book, path.Join(SourcesFolder, book.CurrentSource()))
	for name, opened := range map[string]*Book{"writable": book, "read-only": openReadOnly(t, libRoot, book.ID())} {
		text, err := fs.ReadFile(packBook(t, opened), path.Join(path.Base(book.PackagePath()), "link", SourceFile))
		if err != nil || !strings.HasPrefix(string(text), "# Map") {
			t.Errorf("%s shelf: linked text = %q, %v", name, text, err)
		}
	}
}

func TestBookPackageRefusesOutsideLink(t *testing.T) {
	for name, target := range map[string]string{
		"another book":      "../../other.bookpkg",
		"another book file": "../../other.bookpkg/book.json",
		"app folder":        "../../../app",
		"outside the shelf": "../../../..",
		"the book itself":   ".",
		"nothing":           "missing",
	} {
		t.Run(name, func(t *testing.T) {
			libRoot := t.TempDir()
			_, book := seedPackageBook(t, libRoot)
			linkInBook(t, libRoot, book, target)
			for name, opened := range map[string]*Book{"writable": book, "read-only": openReadOnly(t, libRoot, book.ID())} {
				if _, err := opened.OpenPackageDownload(); !errors.Is(err, bookpkg.ErrPackageLink) {
					t.Errorf("%s shelf: error = %v, want ErrPackageLink", name, err)
				}
			}
		})
	}
}

type writeHook struct {
	bytes.Buffer
	onWrite func()
}

func (w *writeHook) Write(p []byte) (int, error) {
	if hook := w.onWrite; hook != nil {
		w.onWrite = nil
		hook()
	}
	return w.Buffer.Write(p)
}

func TestBookPackageRefusesChangedBook(t *testing.T) {
	for name, change := range map[string]func(t *testing.T, s *Shelf, book *Book, dir string) error{
		"same-size edit": func(_ *testing.T, _ *Shelf, _ *Book, dir string) error {
			cover := filepath.Join(dir, "cover.png")
			if err := os.WriteFile(cover, incompressible(64<<10), 0o600); err != nil {
				return err
			}
			later := time.Now().Add(time.Second)
			return os.Chtimes(cover, later, later)
		},
		"added source": func(_ *testing.T, _ *Shelf, book *Book, _ string) error {
			_, err := book.NewSource(strings.NewReader("new"))
			return err
		},
		"removed source": func(_ *testing.T, _ *Shelf, book *Book, _ string) error {
			return book.DeleteSource(book.CurrentSource())
		},
		"moved book": func(_ *testing.T, s *Shelf, book *Book, _ string) error {
			_, err := s.MoveBook(book.ID(), FolderPath{"elsewhere"})
			return err
		},
		"trashed book": func(_ *testing.T, s *Shelf, book *Book, _ string) error {
			return s.DeleteBook(book.ID())
		},
	} {
		t.Run(name, func(t *testing.T) {
			libRoot := t.TempDir()
			s, book := seedPackageBook(t, libRoot)
			download, err := book.OpenPackageDownload()
			if err != nil {
				t.Fatal(err)
			}
			var changeErr error
			out := &writeHook{onWrite: func() { changeErr = change(t, s, book, filepath.Join(libRoot, book.PackagePath())) }}
			err = download.Write(out)
			if changeErr != nil {
				t.Fatal(changeErr)
			}
			if err == nil {
				t.Fatal("a book that changed while it was packed produced a package")
			}
			if _, err := zip.NewReader(bytes.NewReader(out.Bytes()), int64(out.Len())); !errors.Is(err, zip.ErrFormat) {
				t.Errorf("the partial package opens as a zip: %v", err)
			}
		})
	}
}

func TestBookPackageReportsTheChange(t *testing.T) {
	_, book := seedPackageBook(t, t.TempDir())
	download, err := book.OpenPackageDownload()
	if err != nil {
		t.Fatal(err)
	}
	if _, err := book.NewSource(strings.NewReader("new")); err != nil {
		t.Fatal(err)
	}
	if err := download.Write(&bytes.Buffer{}); !errors.Is(err, bookpkg.ErrPackageChanged) {
		t.Errorf("error = %v, want ErrPackageChanged", err)
	}
}

func TestPCloudBookPackageBatchesAssets(t *testing.T) {
	libRoot := t.TempDir()
	local, book := seedPackageBook(t, libRoot)
	if _, err := local.ExportBookCache(); err != nil {
		t.Fatal(err)
	}
	remote, srv := openPCloudShelfOffline(t, libRoot, ShelfConf{}, t.TempDir())
	want := readTree(t, os.DirFS(filepath.Join(libRoot, path.Dir(book.PackagePath()))), path.Base(book.PackagePath()))

	remoteBook, err := remote.GetBook(book.ID())
	if err != nil {
		t.Fatal(err)
	}
	srv.Take()
	if got := readTree(t, packBook(t, remoteBook), "."); !maps.Equal(got, want) {
		t.Errorf("online package = %q, want %q", slices.Sorted(maps.Keys(got)), slices.Sorted(maps.Keys(want)))
	}
	if requests := srv.Take(); count(requests, "getziplink") == 0 || count(requests, "getfilelink") != 1 {
		t.Errorf("requests = %v, want one link for the PDF and batches for the rest", requests)
	}

	if _, err := remote.DownloadBook(book.ID()); err != nil {
		t.Fatal(err)
	}
	srv.SetOffline(true)
	if got := readTree(t, packBook(t, remoteBook), "."); !maps.Equal(got, want) {
		t.Errorf("offline package = %q, want %q", slices.Sorted(maps.Keys(got)), slices.Sorted(maps.Keys(want)))
	}
}
