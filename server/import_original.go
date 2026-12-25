package server

import (
	"strings"

	"github.com/voilelab/plainshelf/shelf"
)

func (h *importHandlers) createOriginalBook(data *shelf.ShelfData, file importFile) (*shelf.Book, error) {
	ext := shelf.OriginalFileExt(strings.TrimSpace(file.name))
	original := originalFile{name: originalAssetName(file.name, ext), format: shelf.BookFormatFile, data: file}
	return original.createBook(data, file.name, file.title, file.folder, "")
}

func (o originalFile) createBook(data *shelf.ShelfData, filename, title string, folders shelf.FolderPath, comment string) (*shelf.Book, error) {
	title = strings.TrimSpace(title)
	if title == "" || strings.EqualFold(title, filename) {
		title = deriveTitleFromFilename(filename)
	}
	return data.NewBookWith(folders, title, func(book *shelf.Book) error {
		source, err := book.NewFileSource(o.name, o.data, shelf.NewSourceOptions{Format: o.format, Comment: comment})
		if err != nil {
			return err
		}
		return book.SetCurrentSource(source.ID())
	})
}
