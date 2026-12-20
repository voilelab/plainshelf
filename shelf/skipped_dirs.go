package shelf

import (
	"context"
	"errors"
	"io/fs"
	"path"
	"strings"
	"time"

	"github.com/voilelab/plainshelf/internal/fsutil"
	"github.com/voilelab/plainshelf/internal/util"
	"github.com/voilelab/plainshelf/shelf/scancache"
)

type SkipRule string

const (
	SkipRuleHidden      SkipRule = "hidden"
	SkipRuleDefault     SkipRule = "default"
	SkipRuleShelfConfig SkipRule = "shelf_json"
)

type SkippedDir struct {
	Folder FolderPath
	Rule   SkipRule
	Reason string
}

const UnknownBookCount = -1

type SkippedDirBooks struct {
	SkippedDir
	Books int
}

type SkippedReport struct {
	Available bool
	ScannedAt time.Time
	Dirs      []SkippedDirBooks
}

type skippedScan struct {
	at    time.Time
	dirs  []SkippedDir
	books []int
}

func skipRuleFor(name string, fromConfig bool) SkipRule {
	switch {
	case strings.HasPrefix(name, "."):
		return SkipRuleHidden
	case fromConfig:
		return SkipRuleShelfConfig
	default:
		return SkipRuleDefault
	}
}

func (s *Shelf) SkippedDirs(ctx context.Context) (SkippedReport, error) {
	if !s.IsReady() {
		return SkippedReport{}, s.notReady()
	}

	s.bookCache.RLock()
	scan := s.bookCache.skipped
	var books []int
	if scan != nil {
		books = scan.books
	}
	s.bookCache.RUnlock()
	if scan == nil {
		return SkippedReport{}, nil
	}

	if books == nil {
		counted, err := s.countSkippedBooks(ctx, scan.dirs)
		if err != nil {
			return SkippedReport{}, err
		}
		books = counted
		s.bookCache.Lock()
		scan.books = books
		s.bookCache.Unlock()
	}

	report := SkippedReport{Available: true, ScannedAt: scan.at, Dirs: make([]SkippedDirBooks, 0, len(scan.dirs))}
	for i, dir := range scan.dirs {
		report.Dirs = append(report.Dirs, SkippedDirBooks{SkippedDir: dir, Books: books[i]})
	}
	return report, nil
}

func (s *Shelf) countSkippedBooks(ctx context.Context, dirs []SkippedDir) ([]int, error) {
	root := s.walkRoot()
	books := make([]int, len(dirs))
	for i, dir := range dirs {
		n, err := countBookPackagesUnder(ctx, root, path.Join(booksFolder, path.Join(dir.Folder...)))
		switch {
		case errors.Is(err, fsutil.ErrSourceUnavailable) || ctx.Err() != nil:
			return nil, util.Errorf("%w", err)
		case err != nil:
			s.Debug("could not count the books in a skipped directory", "folder", dir.Folder.String(), "error", err)
			n = UnknownBookCount
		}
		books[i] = n
	}
	return books, nil
}

func countBookPackagesUnder(ctx context.Context, root fsutil.ReadFS, dir string) (int, error) {
	if err := ctx.Err(); err != nil {
		return 0, err
	}
	entries, err := root.ReadDir(dir)
	if errors.Is(err, fs.ErrNotExist) {
		return 0, nil
	}
	if err != nil {
		return 0, util.Errorf("%w", err)
	}
	n := 0
	for _, entry := range entries {
		child := path.Join(dir, entry.Name())
		isDir, err := scancache.ChildIsDir(root, child, &scancache.DirChild{
			File:    !entry.IsDir() && entry.Type()&fs.ModeSymlink == 0,
			Symlink: entry.Type()&fs.ModeSymlink != 0,
		})
		if err != nil || !isDir {
			continue
		}
		if IsBookPackage(entry.Name()) {
			n++
			continue
		}
		sub, err := countBookPackagesUnder(ctx, root, child)
		if err != nil {
			return 0, err
		}
		n += sub
	}
	return n, nil
}
