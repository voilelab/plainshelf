package shelf

import (
	"errors"
	"io"
	"sync"

	"github.com/voilelab/plainshelf/internal/util"
)

func (s *Shelf) lockBook(bookID string) (unlock func()) {
	lock, _ := s.bookLocks.LoadOrStore(bookID, new(sync.Mutex))
	mu := lock.(*sync.Mutex)

	s.structMu.RLock()
	mu.Lock()
	return func() {
		mu.Unlock()
		s.structMu.RUnlock()
	}
}

func (s *Shelf) writeListedBook(bookID string, write func(*Book, FolderPath) error) error {
	if !s.IsReady() {
		return s.notReady()
	}

	unlock := s.lockBook(bookID)
	defer unlock()

	book, folders, err := s.getUpdatedBookFromBookID(bookID)
	if err != nil {
		return util.Errorf("%w", err)
	}
	return write(book, folders)
}

func (s *Shelf) writeBook(bookID string, write func(*Book) error) error {
	return s.writeListedBook(bookID, func(book *Book, _ FolderPath) error { return write(book) })
}

func (s *Shelf) writeSource(bookID, sourceID string, write func(*Source) error) error {
	return s.writeBook(bookID, func(book *Book) error {
		source, err := book.GetSource(sourceID)
		if err != nil {
			return util.Errorf("%w", err)
		}
		return write(source)
	})
}

func (s *Shelf) EditBookMeta(bookID string, baseRevision *string, edit func(*BookMeta)) (*BookMeta, FolderPath, error) {
	var written *BookMeta
	var folders FolderPath
	err := s.writeListedBook(bookID, func(book *Book, in FolderPath) error {
		if err := setEditedMeta(book, baseRevision, edit); err != nil {
			return util.Errorf("%w", err)
		}
		written, folders = book.GetMeta(), in
		return nil
	})
	return written, folders, err
}

func (s *Shelf) SetBookCover(bookID string, imageData []byte, ext string) error {
	return s.writeBook(bookID, func(book *Book) error { return book.SetCover(imageData, ext) })
}

func (s *Shelf) DeleteBookCover(bookID string) error {
	return s.writeBook(bookID, (*Book).DeleteCover)
}

func (s *Shelf) SetCurrentSource(bookID, sourceID string) error {
	return s.writeBook(bookID, func(book *Book) error {
		if err := book.SetCurrentSource(sourceID); err != nil {
			return util.Errorf("%w", err)
		}
		s.RefreshBookCharCount(bookID)
		return nil
	})
}

func (s *Shelf) AddSource(bookID string, setCurrent bool, create func(*Book) (*Source, error)) (*SourceMeta, error) {
	var created *SourceMeta
	err := s.writeBook(bookID, func(book *Book) error {
		source, err := create(book)
		if err != nil {
			return util.Errorf("%w", err)
		}
		if setCurrent {
			if err := book.SetCurrentSource(source.ID()); err != nil {
				return util.Errorf("%w", errors.Join(err, book.DeleteSource(source.ID())))
			}
			s.RefreshBookCharCount(bookID)
		}
		created = source.GetMeta()
		return nil
	})
	return created, err
}

func (s *Shelf) DeleteSource(bookID, sourceID string) error {
	return s.writeBook(bookID, func(book *Book) error {
		if err := book.DeleteSource(sourceID); err != nil {
			return util.Errorf("%w", err)
		}
		s.RefreshBookCharCount(bookID)
		return nil
	})
}

func (s *Shelf) UpdateSourceContent(bookID, sourceID string, content io.Reader) error {
	return s.writeSource(bookID, sourceID, func(source *Source) error {
		if err := source.UpdateContent(content); err != nil {
			return util.Errorf("%w", err)
		}
		s.RefreshBookCharCount(bookID)
		return nil
	})
}

func (s *Shelf) RefreshSourceMeta(bookID, sourceID string) (*SourceMeta, error) {
	var refreshed *SourceMeta
	err := s.writeSource(bookID, sourceID, func(source *Source) error {
		if err := source.RefreshContentMetadata(); err != nil {
			return util.Errorf("%w", err)
		}
		s.RefreshBookCharCount(bookID)
		refreshed = source.GetMeta()
		return nil
	})
	return refreshed, err
}

func (s *Shelf) UpdateSourceComment(bookID, sourceID, comment string) error {
	return s.writeSource(bookID, sourceID, func(source *Source) error { return source.UpdateComment(comment) })
}

func (s *Shelf) SetSourcePageDirection(bookID, sourceID, direction string) (*SourceMeta, error) {
	var updated *SourceMeta
	err := s.writeSource(bookID, sourceID, func(source *Source) error {
		if err := source.SetPageDirection(direction); err != nil {
			return util.Errorf("%w", err)
		}
		updated = source.GetMeta()
		return nil
	})
	return updated, err
}

func (s *Shelf) editPages(bookID, sourceID string, edit func(*Source) (*PageList, error)) (*PageList, error) {
	var pages *PageList
	err := s.writeSource(bookID, sourceID, func(source *Source) (err error) {
		pages, err = edit(source)
		return err
	})
	return pages, err
}

func (s *Shelf) ReplaceSourcePages(bookID, sourceID, baseMD5 string, names []string) (*PageList, error) {
	return s.editPages(bookID, sourceID, func(source *Source) (*PageList, error) {
		return source.ReplacePages(baseMD5, names)
	})
}

func (s *Shelf) InsertSourcePage(bookID, sourceID, baseMD5 string, position int, data []byte, ext string) (*PageList, error) {
	return s.editPages(bookID, sourceID, func(source *Source) (*PageList, error) {
		return source.InsertPage(baseMD5, position, data, ext)
	})
}

func (s *Shelf) DeleteSourcePage(bookID, sourceID, baseMD5, name string) (*PageList, error) {
	return s.editPages(bookID, sourceID, func(source *Source) (*PageList, error) {
		return source.DeletePage(baseMD5, name)
	})
}

func (s *Shelf) WriteSourceAsset(bookID, sourceID, name string, data []byte) error {
	return s.writeSource(bookID, sourceID, func(source *Source) error { return source.WriteAsset(name, data) })
}

func (s *Shelf) DeleteSourceAsset(bookID, sourceID, name string) error {
	return s.writeSource(bookID, sourceID, func(source *Source) error { return source.DeleteAsset(name) })
}

func (s *Shelf) repairSourceHash(book *Book, read *Source, contentMD5 string) (bool, error) {
	recorded := read.GetMeta().MD5Hash
	if recorded == contentMD5 {
		return false, nil
	}

	repaired := false
	err := s.writeSource(book.ID(), read.ID(), func(source *Source) (err error) {
		if source.GetMeta().MD5Hash != recorded {
			return nil
		}
		repaired, err = source.RepairContentHash(contentMD5)
		return err
	})
	return repaired, err
}
