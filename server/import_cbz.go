package server

import (
	"io"
	"os"
	"path/filepath"
	"strings"

	"github.com/voilelab/plainshelf/internal/cbz"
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
		setMeta:   func(meta *shelf.BookMeta) { meta.Authors = parsed.Authors },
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
	dir, err := os.MkdirTemp("", "plainshelf-pages-")
	if err != nil {
		return nil, err
	}
	defer os.RemoveAll(dir)
	names := make([]string, 0, len(b.pages))
	for _, page := range b.pages {
		image, err := page.Read()
		if err != nil {
			return nil, inputErr(err)
		}
		if err := os.WriteFile(filepath.Join(dir, page.Name), image, 0600); err != nil {
			return nil, err
		}
		names = append(names, page.Name)
	}
	return data.NewBookWith(folders, b.title, func(book *shelf.Book) error {
		if b.original != nil {
			if _, err := book.NewFileSource(b.original.name, b.original.data, shelf.NewSourceOptions{Format: b.original.format}); err != nil {
				return err
			}
		}
		source, err := book.NewSourceWithOptions(strings.NewReader(strings.Join(names, "\n")+"\n"), shelf.NewSourceOptions{Format: shelf.BookFormatImages, PageDirection: b.direction})
		if err != nil {
			return err
		}
		for i, name := range names {
			image, err := os.ReadFile(filepath.Join(dir, name))
			if err != nil {
				return err
			}
			if err := source.WriteAsset(name, image); err != nil {
				return err
			}
			if i == 0 {
				if err := book.SetCover(image, filepath.Ext(name)); err != nil {
					return err
				}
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
