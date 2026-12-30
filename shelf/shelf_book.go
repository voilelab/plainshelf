package shelf

import (
	"context"
	"errors"
	"fmt"
	"os"
	"path"
	"strings"

	"github.com/voilelab/plainshelf/internal/fsutil"
	"github.com/voilelab/plainshelf/internal/util"
	"github.com/voilelab/plainshelf/shelf/bookpkg"
	"github.com/voilelab/plainshelf/shelf/scancache"
)

type BookListing struct {
	Book *Book

	Folders FolderPath

	CharCount    int
	SourceFormat string
}

func (s *Shelf) ListBooks() ([]*Book, error) {
	listings, err := s.ListBooksWithCharCount()
	if err != nil {
		return nil, util.Errorf("%w", err)
	}

	var books []*Book
	for _, listing := range listings {
		books = append(books, listing.Book)
	}
	return books, nil
}

func (s *Shelf) ListBooksWithCharCount() ([]BookListing, error) {
	if !s.IsReady() {
		return nil, s.notReady()
	}

	s.structMu.RLock()
	defer s.structMu.RUnlock()

	s.scheduleBookCacheRefreshIfNeeded()

	return s.listBookListingsFromCache(), nil
}

func (s *Shelf) GetBook(bookID string) (*Book, error) {
	if !s.IsReady() {
		return nil, s.notReady()
	}

	s.structMu.RLock()
	defer s.structMu.RUnlock()

	book, _, err := s.getUpdatedBookFromBookID(bookID)
	if err != nil {
		return nil, util.Errorf("%w", err)
	}
	return book, nil
}

func (s *Shelf) NewBook(folders FolderPath, title string) (*Book, error) {
	return s.NewBookWith(folders, title, nil)
}

func (s *Shelf) NewBookWith(folders FolderPath, title string, init func(*Book) error) (*Book, error) {
	if err := s.ValidateFolderPath(folders); err != nil {
		return nil, util.Errorf("%w", err)
	}

	root, err := s.writeRoot()
	if err != nil {
		return nil, util.Errorf("%w", err)
	}

	locked := lockShelfForWrite(s)
	defer s.structMu.Unlock()

	bookPath, err := createTempDir(root, path.Join(appFolder, appTmpFolder, "book"))
	if err != nil {
		return nil, util.Errorf("%w", err)
	}
	defer root.RemoveAll(bookPath)

	bookID, err := locked.drawUnusedBookID()
	if err != nil {
		return nil, util.Errorf("%w", err)
	}

	stagedBook, err := bookpkg.Create(root, s.Logger, bookPath, bookID, title)
	if err != nil {
		return nil, util.Errorf("%w", err)
	}

	if init != nil {
		if err := init(stagedBook); err != nil {
			return nil, util.Errorf("%w", err)
		}
	}

	folderPath := path.Join(booksFolder, path.Join(folders...))

	err = root.MkdirAll(folderPath)
	if err != nil {
		return nil, util.Errorf("%w", err)
	}

	s.addFolderToBookCache(folders)

	folderName := titleToFolderName(title)
	for i := 1; ; i++ {
		finalBookPath := path.Join(folderPath, folderName)
		if _, err := s.dbRoot.Stat(finalBookPath); err != nil {
			if errors.Is(err, os.ErrNotExist) {
				break
			}
			return nil, util.Errorf("%w", err)
		} else {
			folderName = titleToFolderName(fmt.Sprintf("%s-%d", title, i))
		}
	}

	finalBookPath := path.Join(folderPath, folderName)
	err = root.Rename(bookPath, finalBookPath)
	if err != nil {
		return nil, util.Errorf("%w", err)
	}

	newBook, err := bookpkg.Open(s.dbRoot, s.Logger, finalBookPath)
	if err != nil {
		return nil, util.Errorf("%w", err)
	}

	s.updateBookCacheEntry(folders, finalBookPath, newBook)

	return newBook, nil
}

func (s *Shelf) GetBookListing(bookID string) (BookListing, error) {
	if !s.IsReady() {
		return BookListing{}, s.notReady()
	}

	s.structMu.RLock()
	defer s.structMu.RUnlock()

	book, folders, err := s.getUpdatedBookFromBookID(bookID)
	if err != nil {
		return BookListing{}, util.Errorf("%w", err)
	}

	return BookListing{Book: book, Folders: folders}, nil
}

func (s writeLockedShelf) drawUnusedBookID() (string, error) {
	for range MaxBookIDCreationAttempts {
		candidate := newBookID()

		_, _, err := s.getUpdatedBookFromBookID(candidate)
		if errors.Is(err, ErrBookNotFound) {
			inTrash, trashErr := s.isBookIDInTrash(candidate)
			if trashErr != nil {
				return "", util.Errorf("%w", trashErr)
			}
			if !inTrash {
				return candidate, nil
			}
		} else if err != nil {
			return "", util.Errorf("%w", err)
		}
	}

	return "", util.NewError("failed to draw an unused book ID after multiple attempts")
}

func (s *Shelf) DeleteBook(bookID string) error {
	return s.MoveBookToTrash(bookID)
}

func (s *Shelf) MoveBook(bookID string, newFolders FolderPath) (*Book, error) {
	return s.MoveBookAndEditMeta(bookID, newFolders, nil, nil)
}

func (s *Shelf) MoveBookAndEditMeta(bookID string, newFolders FolderPath, baseRevision *string, edit func(*BookMeta)) (*Book, error) {
	if err := s.ValidateFolderPath(newFolders); err != nil {
		return nil, util.Errorf("%w", err)
	}

	root, err := s.writeRoot()
	if err != nil {
		return nil, util.Errorf("%w", err)
	}

	s.structMu.Lock()
	defer s.structMu.Unlock()

	book, oldFolders, err := s.getUpdatedBookFromBookID(bookID)
	if err != nil {
		return nil, util.Errorf("%w", err)
	}

	if baseRevision != nil {
		if err := book.CheckRevision(*baseRevision); err != nil {
			return nil, util.Errorf("%w", err)
		}
	}

	newFolderPath := path.Join(booksFolder, path.Join(newFolders...))
	err = root.MkdirAll(newFolderPath)
	if err != nil {
		return nil, util.Errorf("%w", err)
	}

	s.addFolderToBookCache(newFolders)

	oldBookPath := book.PackagePath()
	newBookPath := oldBookPath
	if newFolderPath != path.Dir(oldBookPath) {
		newBookPath, err = s.resolveBookPathCollision(newFolderPath, path.Base(oldBookPath))
		if err != nil {
			return nil, util.Errorf("%w", err)
		}
	}
	err = renameIfMoved(root, oldBookPath, newBookPath)
	if err != nil {
		return nil, util.Errorf("%w", err)
	}

	movedBook, err := bookpkg.Open(s.dbRoot, s.Logger, newBookPath)
	if err == nil && edit != nil {
		err = setEditedMeta(movedBook, baseRevision, edit)
	}
	if err != nil {
		if undoErr := s.undoBookMove(root, newBookPath, oldBookPath, oldFolders); undoErr != nil {
			return nil, util.Errorf("%w", errors.Join(err, undoErr))
		}
		return nil, util.Errorf("%w", err)
	}

	s.updateBookCacheEntry(newFolders, newBookPath, movedBook)

	return movedBook, nil
}

func setEditedMeta(book *Book, baseRevision *string, edit func(*BookMeta)) error {
	if baseRevision != nil {
		if err := book.CheckRevision(*baseRevision); err != nil {
			return util.Errorf("%w", err)
		}
	}
	meta := book.GetMeta()
	edit(meta)
	return book.SetMeta(meta)
}

func renameIfMoved(root fsutil.FS, from, to string) error {
	if from == to {
		return nil
	}
	return root.Rename(from, to)
}

func (s *Shelf) undoBookMove(root fsutil.FS, movedPath, originalPath string, folders FolderPath) error {
	if err := renameIfMoved(root, movedPath, originalPath); err != nil {
		return util.Errorf("moving the book back to %s: %w", originalPath, err)
	}
	book, err := bookpkg.Open(s.dbRoot, s.Logger, originalPath)
	if err != nil {
		return util.Errorf("%w", err)
	}
	s.updateBookCacheEntry(folders, originalPath, book)
	return nil
}

func (s *Shelf) CopyBook(bookID string, targetFolder FolderPath) (*Book, error) {
	if err := s.ValidateFolderPath(targetFolder); err != nil {
		return nil, util.Errorf("%w", err)
	}

	if _, err := s.writeRoot(); err != nil {
		return nil, util.Errorf("%w", err)
	}

	locked := lockShelfForWrite(s)
	defer s.structMu.Unlock()

	sourceBook, _, err := s.getUpdatedBookFromBookID(bookID)
	if err != nil {
		return nil, util.Errorf("%w", err)
	}

	if err := sourceBook.EnsureWritable(); err != nil {
		return nil, util.Errorf("%w", err)
	}

	newBook, err := locked.publishBookCopy(s.dbRoot, sourceBook, targetFolder, false)
	if err != nil {
		return nil, util.Errorf("%w", err)
	}

	return newBook, nil
}

func bookFolderPath(folderPath string) FolderPath {
	return strings.Split(path.Dir(folderPath), "/")[1:]
}

func (s *Shelf) iterateShelfTree(ctx context.Context, walk *scancache.Walk, onFolder func(FolderPath) bool, onFolderMeta func(FolderPath), onBook func(*Book) bool) error {
	return s.walkShelfTree(ctx, walk, shelfTreeVisitor{onFolder: onFolder, onFolderMeta: onFolderMeta, onBook: onBook})
}

type shelfTreeVisitor struct {
	onFolder     func(FolderPath) bool
	onFolderMeta func(FolderPath)
	onBook       func(*Book) bool
	onSkipped    func(SkippedDir)
}

func (s *Shelf) walkShelfTree(ctx context.Context, walk *scancache.Walk, visit shelfTreeVisitor) error {
	onFolder, onFolderMeta, onBook := visit.onFolder, visit.onFolderMeta, visit.onBook
	skipAll := false

	ignoreState := s.ignore.Load()
	ignore := ignoreState.rules
	root := s.walkRoot()
	var unavailable error

	notAShelf := false
	stopIfNotAShelf := func(pth string) {
		if s.remote && pth == booksFolder {
			notAShelf, skipAll = true, true
		}
	}
	stopIfUnavailable := func(err error) bool {
		if errors.Is(err, fsutil.ErrSourceUnavailable) {
			unavailable, skipAll = err, true
			return true
		}
		return false
	}

	var dfsFunc func(string, *scancache.DirChild, bool)

	dfsFunc = func(pth string, child *scancache.DirChild, parentListingReused bool) {
		if skipAll || ctx.Err() != nil {
			return
		}

		isDir, err := scancache.ChildIsDir(root, pth, child)
		if err != nil {
			if stopIfUnavailable(err) {
				return
			}
			if !errors.Is(err, os.ErrNotExist) {
				s.Warn("failed to stat path during book scan", "path", pth, "error", err)
			} else {
				stopIfNotAShelf(pth)
			}
			return
		}

		if onFolderMeta != nil && path.Base(pth) == FolderMetaFile {
			if parent := path.Dir(pth); parent != booksFolder {
				onFolderMeta(strings.Split(parent, "/")[1:])
			}
		}

		if !isDir {
			stopIfNotAShelf(pth)
			return
		}

		folderName := path.Base(pth)
		if reason, ignored := ignore.MatchIgnoredDir(folderName); ignored {
			if visit.onSkipped != nil {
				visit.onSkipped(SkippedDir{
					Folder: strings.Split(pth, "/")[1:],
					Rule:   skipRuleFor(folderName, ignoreState.fromConfig),
					Reason: reason,
				})
			}
			return
		}

		if strings.HasSuffix(folderName, bookExtension) {
			if onBook == nil {
				return
			}

			book, err := bookpkg.Open(root, s.Logger, pth)
			if err != nil {
				if stopIfUnavailable(err) {
					return
				}
				s.Error("Error opening book", "path", pth, "error", err)
				return
			}

			if !onBook(book) {
				skipAll = true
			}
			return
		}

		if onFolder != nil && !onFolder(strings.Split(pth, "/")[1:]) {
			skipAll = true
			return
		}

		children, childrenTrusted, err := walk.ReadDir(root, pth, parentListingReused)
		if err != nil {
			if stopIfUnavailable(err) {
				return
			}
			if !errors.Is(err, os.ErrNotExist) {
				s.Warn("failed to read directory during book scan", "path", pth, "error", err)
			} else {
				stopIfNotAShelf(pth)
			}
			return
		}

		for i := range children {
			if skipAll || ctx.Err() != nil {
				break
			}
			fullPath := path.Join(pth, children[i].Name)
			dfsFunc(fullPath, &children[i], childrenTrusted)
		}
	}

	dfsFunc(booksFolder, nil, true)
	if err := ctx.Err(); err != nil {
		return err
	}
	if unavailable != nil {
		return util.Errorf("%w", unavailable)
	}
	if notAShelf {
		return util.Errorf("%w", ErrNotAShelf)
	}
	return nil
}
