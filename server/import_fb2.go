package server

import (
	"errors"
	"io"
	"slices"
	"strings"

	"github.com/voilelab/plainshelf/internal/epub"
	"github.com/voilelab/plainshelf/internal/fb2"
	"github.com/voilelab/plainshelf/internal/util"
	"github.com/voilelab/plainshelf/shelf"
)

const formatFB2 = "fb2"

var fb2Exts = []string{".fb2", ".fb2.zip", ".fbz"}

var errFB2Pages = errors.New("an fb2 file cannot be converted to comic pages")

func isFB2Filename(name string) bool {
	return slices.Contains(fb2Exts, strings.ToLower(shelf.OriginalFileExt(name)))
}

func fb2Strategy(strategy epub.Strategy, isDefault bool) (epub.Strategy, error) {
	if strategy.Preset != epub.PresetImages {
		return strategy, nil
	}
	if !isDefault {
		return epub.Strategy{}, errFB2Pages
	}
	strategy.Preset = epub.PresetMarkdown
	return strategy, nil
}

func (h *importHandlers) createFB2Book(data *shelf.ShelfData, file importFile) (*shelf.Book, error) {
	strategy, message, err := parseImportStrategy(file.epubStrategy, h.settings.epubImportStrategy())
	if err != nil {
		return nil, &importStrategyError{message: message, cause: err}
	}
	strategy, err = fb2Strategy(strategy, strings.TrimSpace(file.epubStrategy) == "")
	if err != nil {
		return nil, &importStrategyError{message: err.Error(), cause: err}
	}

	original := &originalFile{
		name:   originalAssetName(file.name, shelf.OriginalFileExt(strings.TrimSpace(file.name))),
		format: shelf.BookFormatFile,
		kind:   "FB2",
		data:   io.NewSectionReader(file, 0, file.size),
	}
	parsed, err := fb2.Parse(file, file.size, strategy.ParseOptions())
	if err != nil {
		h.Warn("kept an fb2 file without a readable copy", "error", err)
		comment := "This FB2 file could not be converted for reading, so only the original is kept: " + err.Error()
		return original.createBook(data, file.name, file.title, file.folder, comment)
	}

	title := epubBookTitle(file.title, file.name, parsed.Title)
	if strings.EqualFold(title, file.name) {
		title = deriveTitleFromFilename(file.name)
	}
	book, err := data.NewBookWith(file.folder, title, h.initConvertedBook(parsed, epub.Render(parsed, strategy), original))
	if err != nil {
		return nil, util.Errorf("%w", err)
	}
	return book, nil
}
