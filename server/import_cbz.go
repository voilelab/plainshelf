package server

import (
	"errors"
	"io"
	"os"
	"path/filepath"
	"strings"

	"github.com/voilelab/plainshelf/internal/cbz"
	"github.com/voilelab/plainshelf/internal/seriesmeta"
	"github.com/voilelab/plainshelf/shelf"
)

type cbzInputError struct{ cause error }

func (e *cbzInputError) Error() string { return e.cause.Error() }
func (e *cbzInputError) Unwrap() error { return e.cause }

func (h *importHandlers) importCBZ(data *shelf.ShelfData, r io.ReaderAt, size int64, filename, title string, folders shelf.FolderPath) (*shelf.Book, error) {
	parsed, err := cbz.Open(r, size)
	if err != nil {
		return nil, &cbzInputError{err}
	}
	title = strings.TrimSpace(title)
	if title == "" || strings.EqualFold(title, filename) || strings.EqualFold(title, deriveTitleFromFilename(filename)) {
		title = parsed.Title
		if title == "" {
			title = deriveTitleFromFilename(filename)
		}
	}
	book := imagesBook{
		title:     title,
		direction: parsed.Direction,
		pages:     parsed.Pages,
		setMeta: func(meta *shelf.BookMeta) {
			meta.Authors = parsed.Authors
			meta.Series = bookSeries(parsed.Series)
		},
		original: &originalFile{
			name:   originalAssetName(filename, ".cbz"),
			format: shelf.BookFormatCBZ,
			data:   io.NewSectionReader(r, 0, size),
		},
	}
	return book.create(data, folders, func(err error) error { return &cbzInputError{err} })
}

type imagesBook struct {
	title     string
	direction string
	pages     []cbz.Page
	setMeta   func(*shelf.BookMeta)
	original  *originalFile
}

type originalFile struct {
	name   string
	format string
	data   io.Reader
}

func (b imagesBook) create(data *shelf.ShelfData, folders shelf.FolderPath, inputErr func(error) error) (*shelf.Book, error) {
	staged, err := stagePages(b.pages, inputErr)
	if err != nil {
		return nil, err
	}
	defer staged.remove()
	return data.NewBookWith(folders, b.title, func(book *shelf.Book) error {
		if b.original != nil {
			if _, err := book.NewFileSource(b.original.name, b.original.data, shelf.NewSourceOptions{Format: b.original.format}); err != nil {
				return err
			}
		}
		source, err := staged.writeSource(book, b.direction)
		if err != nil {
			return err
		}
		if len(staged.names) > 0 {
			cover, err := os.ReadFile(filepath.Join(staged.dir, staged.names[0]))
			if err != nil {
				return err
			}
			if err := book.SetCover(cover, filepath.Ext(staged.names[0])); err != nil {
				return err
			}
		}
		if err := book.SetCurrentSource(source.ID()); err != nil {
			return err
		}
		meta := book.GetMeta()
		b.setMeta(meta)
		return book.SetMeta(meta)
	})
}

type stagedPages struct {
	dir   string
	names []string
}

func stagePages(pages []cbz.Page, inputErr func(error) error) (stagedPages, error) {
	dir, err := os.MkdirTemp("", "plainshelf-pages-")
	if err != nil {
		return stagedPages{}, err
	}
	staged := stagedPages{dir: dir, names: make([]string, 0, len(pages))}
	for _, page := range pages {
		image, err := page.Read()
		if err != nil {
			staged.remove()
			return stagedPages{}, inputErr(err)
		}
		if err := os.WriteFile(filepath.Join(dir, page.Name), image, 0600); err != nil {
			staged.remove()
			return stagedPages{}, err
		}
		staged.names = append(staged.names, page.Name)
	}
	return staged, nil
}

func (p stagedPages) remove() {
	_ = os.RemoveAll(p.dir)
}

func (p stagedPages) writeSource(book *shelf.Book, direction string) (*shelf.Source, error) {
	list := strings.NewReader(strings.Join(p.names, "\n") + "\n")
	source, err := book.NewSourceWithOptions(list, shelf.NewSourceOptions{Format: shelf.BookFormatImages, PageDirection: direction})
	if err != nil {
		return nil, err
	}
	for _, name := range p.names {
		image, err := os.ReadFile(filepath.Join(p.dir, name))
		if err == nil {
			err = source.WriteAsset(name, image)
		}
		if err != nil {
			return nil, errors.Join(err, book.DeleteSource(source.ID()))
		}
	}
	return source, nil
}

func bookSeries(series *seriesmeta.Series) *shelf.BookSeries {
	if series == nil {
		return nil
	}
	return &shelf.BookSeries{Name: series.Name, Index: series.Index}
}
