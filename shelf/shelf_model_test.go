package shelf

import (
	"fmt"
	"io/fs"
	"math/rand/v2"
	"os"
	"path/filepath"
	"slices"
	"strings"
	"testing"
	"time"
)

const (
	modelSeeds = 40
	modelSteps = 25
)

type shelfModel struct {
	*Shelf
	root string
	rng  *rand.Rand
}

type modelOp struct {
	name      string
	needsBook bool
	run       func(m *shelfModel, book *Book) error
}

var appModelOps = []modelOp{
	{"new book", false, func(m *shelfModel, _ *Book) error {
		_, err := m.NewBook(m.pickFolder(), m.pickName())
		return err
	}},
	{"new folder", false, func(m *shelfModel, _ *Book) error {
		return m.NewFolder(m.pickFolder(), m.pickName())
	}},
	{"rename folder", false, func(m *shelfModel, _ *Book) error {
		return m.RenameFolder(m.pickFolder(), m.pickName())
	}},
	{"move folder", false, func(m *shelfModel, _ *Book) error {
		return m.MoveFolder(m.pickFolder(), m.pickFolder())
	}},
	{"move book", true, func(m *shelfModel, book *Book) error {
		_, err := m.MoveBook(book.ID(), m.pickFolder())
		return err
	}},
	{"copy book", true, func(m *shelfModel, book *Book) error {
		_, err := m.CopyBook(book.ID(), m.pickFolder())
		return err
	}},
	{"edit book", true, func(m *shelfModel, book *Book) error {
		_, _, err := m.EditBookMeta(book.ID(), nil, func(meta *BookMeta) {
			meta.Title = m.pickName() + " edited"
			meta.Star = m.rng.IntN(6)
		})
		return err
	}},
	{"trash book", true, func(m *shelfModel, book *Book) error {
		return m.MoveBookToTrash(book.ID())
	}},
	{"restore book", false, func(m *shelfModel, _ *Book) error {
		ids, err := m.ListTrashedBookIDs()
		if err != nil || len(ids) == 0 {
			return err
		}
		return m.RestoreTrashedBook(ids[0])
	}},
}

var outsideModelOps = []modelOp{
	{"new book", false, appModelOps[0].run},
	{"mkdir", false, func(m *shelfModel, _ *Book) error {
		return os.MkdirAll(m.onDisk(booksFolder, m.pickFolder().String(), m.pickName()), 0o755)
	}},
	{"mv book", true, func(m *shelfModel, book *Book) error {
		name := fmt.Sprintf("moved-%d%s", m.rng.Uint32(), bookExtension)
		return os.Rename(m.onDisk(book.PackagePath()), m.onDisk(booksFolder, m.pickFolder().String(), name))
	}},
	{"rm book", true, func(m *shelfModel, book *Book) error {
		return os.RemoveAll(m.onDisk(book.PackagePath()))
	}},
	{"edit book.json", true, func(m *shelfModel, book *Book) error {
		file := m.onDisk(book.PackagePath(), BookMetaFile)
		data, err := os.ReadFile(file)
		if err != nil {
			return err
		}
		title := book.Title()
		edited := strings.Replace(string(data), `"`+title+`"`, `"`+title+`+"`, 1)
		return os.WriteFile(file, []byte(edited), 0o644)
	}},
}

func (m *shelfModel) onDisk(parts ...string) string {
	return filepath.Join(append([]string{m.root}, parts...)...)
}

func (m *shelfModel) pickName() string {
	return string(rune('a' + m.rng.IntN(4)))
}

func (m *shelfModel) pickFolder() FolderPath {
	folders, err := m.GetAllFolders()
	if err != nil || len(folders) == 0 {
		return FolderPath{}
	}
	return folders[m.rng.IntN(len(folders))]
}

func (m *shelfModel) step(t *testing.T, ops []modelOp) string {
	t.Helper()
	books, err := m.ListBooks()
	if err != nil {
		t.Fatalf("ListBooks: %v", err)
	}
	var book *Book
	if len(books) > 0 {
		book = books[m.rng.IntN(len(books))]
	}
	op := ops[m.rng.IntN(len(ops))]
	if op.needsBook && book == nil {
		op = ops[0]
	}
	target := ""
	if op.needsBook {
		target = book.PackagePath()
	}
	return fmt.Sprintf("%s %s: %v", op.name, target, op.run(m, book))
}

func (m *shelfModel) settleModTimes(t *testing.T) {
	t.Helper()
	settled := time.Now().Add(-time.Hour)
	err := filepath.WalkDir(m.onDisk(booksFolder), func(name string, entry fs.DirEntry, err error) error {
		if err != nil {
			return err
		}
		info, err := entry.Info()
		if err != nil || time.Since(info.ModTime()) > 30*time.Minute {
			return err
		}
		return os.Chtimes(name, settled, settled)
	})
	if err != nil {
		t.Fatalf("settle modification times: %v", err)
	}
}

func (m *shelfModel) rescan(t *testing.T) {
	t.Helper()
	if _, err := m.RescanUnthrottled(); err != nil {
		t.Fatalf("RescanUnthrottled: %v", err)
	}
}

func describeShelf(t *testing.T, s *Shelf) string {
	t.Helper()
	listings, err := s.ListBooksWithCharCount()
	if err != nil {
		t.Fatalf("ListBooksWithCharCount: %v", err)
	}
	folders, err := s.GetAllFolders()
	if err != nil {
		t.Fatalf("GetAllFolders: %v", err)
	}
	var lines []string
	for _, listing := range listings {
		meta := listing.Book.GetMeta()
		lines = append(lines, fmt.Sprintf("book %s %q star %d in %q at %s",
			meta.ID, meta.Title, meta.Star, listing.Folders, listing.Book.PackagePath()))
	}
	for _, folder := range folders {
		lines = append(lines, fmt.Sprintf("folder %q", folder))
	}
	slices.Sort(lines)
	return strings.Join(lines, "\n")
}

func describeFreshScan(t *testing.T, root string) string {
	t.Helper()
	s, err := NewShelf(&ShelfConf{LibRoot: root, LockMode: "none", ReadOnly: true, ScanCache: new(false)})
	if err != nil {
		t.Fatalf("NewShelf: %v", err)
	}
	defer s.Close()
	if err := s.WaitReady(t.Context()); err != nil {
		t.Fatalf("WaitReady: %v", err)
	}
	return describeShelf(t, s)
}

func TestOpenShelfMatchesFreshScan(t *testing.T) {
	for _, tt := range []struct {
		name    string
		ops     []modelOp
		outside bool
	}{
		{"changes in the app", appModelOps, false},
		{"changes outside the app", outsideModelOps, true},
	} {
		t.Run(tt.name, func(t *testing.T) {
			reusedDirs := 0
			for seed := range uint64(modelSeeds) {
				root := t.TempDir()
				m := &shelfModel{root: root, rng: rand.New(rand.NewPCG(seed, 0))}
				m.Shelf = newTestShelf(t, &ShelfConf{
					LibRoot: root, LockMode: "none", ScanInterval: "1h", BookCheckInterval: "0s",
				})
				var history []string
				for range modelSteps {
					if tt.outside {
						m.settleModTimes(t)
						m.rescan(t)
					}
					history = append(history, m.step(t, tt.ops))
					if tt.outside {
						m.rescan(t)
						reusedDirs += m.scanCache.LastStats().ReusedDirs
					}
					open, fresh := describeShelf(t, m.Shelf), describeFreshScan(t, root)
					if open != fresh {
						t.Fatalf("seed %d\nopen shelf:\n%s\nfresh scan:\n%s\nsteps:\n%s",
							seed, open, fresh, strings.Join(history, "\n"))
					}
				}
			}
			if tt.outside && reusedDirs == 0 {
				t.Error("no rescan reused a cached directory, so the scan cache was not tested")
			}
		})
	}
}
