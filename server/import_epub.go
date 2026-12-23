package server

import (
	"errors"
	"fmt"
	"io"
	"strings"
	"time"

	"github.com/voilelab/plainshelf/internal/epub"
	"github.com/voilelab/plainshelf/internal/imgutil"
	"github.com/voilelab/plainshelf/internal/util"
	"github.com/voilelab/plainshelf/shelf"
)

func parseImportStrategy(raw string, fallback epub.Strategy) (epub.Strategy, string, error) {
	raw = strings.TrimSpace(raw)
	if raw == "" {
		return fallback, "", nil
	}

	var strategy epub.Strategy
	if err := decodeRequestJSON(strings.NewReader(raw), &strategy, false); err != nil {
		return epub.Strategy{}, "invalid strategy field", util.Errorf("%w", err)
	}
	if err := strategy.Validate(); err != nil {
		return epub.Strategy{}, fmt.Sprintf("unsupported epub import preset: %q", strategy.Preset),
			util.Errorf("%w", err)
	}

	return inheritOptionalImportFields(strategy, fallback), "", nil
}

func epubBookTitle(supplied, filename, parsedTitle string) string {
	supplied = strings.TrimSpace(supplied)
	if !titleLooksLikeFilename(supplied, filename) {
		return supplied
	}
	if title := strings.TrimSpace(parsedTitle); title != "" {
		return title
	}
	if supplied != "" {
		return supplied
	}

	return filename
}

func (h *importHandlers) initEPUBBook(parsed *epub.Book, rendered epub.Rendered, original *originalFile) func(*shelf.Book) error {
	return func(book *shelf.Book) error {
		if _, err := book.NewFileSource(original.name, original.data, shelf.NewSourceOptions{Format: original.format}); err != nil {
			return util.Errorf("%w", err)
		}
		source, err := h.writeEPUBSource(book, parsed, rendered)
		if err != nil {
			return err
		}
		if err := book.SetCurrentSource(source.ID()); err != nil {
			return util.Errorf("%w", err)
		}

		h.setEPUBCoverBestEffort(book, parsed)

		meta := book.GetMeta()
		meta.Format = rendered.Format
		meta.Authors = parsed.Authors
		meta.Comments = parsed.Description
		meta.Identifiers = parsed.Identifiers
		meta.Series = bookSeries(parsed.Series)

		meta.Language = strings.TrimSpace(parsed.Language)
		if meta.Language == "" {
			meta.Language = detectBookLang(book)
		}

		if published, ok := parseEPUBDate(parsed.PublishedAt); ok {
			meta.PublishedAt = published
		}

		return book.SetMeta(meta)
	}
}

func (h *importHandlers) writeEPUBSource(book *shelf.Book, parsed *epub.Book, rendered epub.Rendered) (*shelf.Source, error) {
	options := shelf.NewSourceOptions{Format: rendered.Format, Comment: epubImportComment(parsed)}
	source, err := book.NewSourceWithOptions(strings.NewReader(rendered.Text), options)
	if err != nil {
		return nil, util.Errorf("%w", err)
	}
	h.writeEPUBImagesBestEffort(source, parsed)
	return source, nil
}

func epubImportComment(parsed *epub.Book) string {
	switch n := parsed.DroppedImages; {
	case n <= 0:
		return ""
	case n == 1:
		return "Converted from EPUB. 1 embedded image was dropped."
	default:
		return fmt.Sprintf("Converted from EPUB. %d embedded images were dropped.", n)
	}
}

func (h *importHandlers) writeEPUBImagesBestEffort(source *shelf.Source, parsed *epub.Book) {
	for _, image := range parsed.Images {
		if err := source.WriteAsset(image.Name, image.Data); err != nil {
			h.Error("failed to store epub illustration", "error", err, "asset", image.Name)
		}
	}
}

func (h *importHandlers) setEPUBCoverBestEffort(book *shelf.Book, parsed *epub.Book) {
	if len(parsed.Cover) == 0 {
		return
	}

	data := parsed.Cover
	ext := parsed.CoverExt

	if h.settings.coverToJPG() || !shelf.IsSupportedImageExt(ext) {
		converted, err := imgutil.AnyToJPG(data)
		if err != nil {
			h.Error("failed to convert epub cover to JPEG", "error", err)
			return
		}
		data, ext = converted, ".jpg"
	}

	if err := book.SetCover(data, ext); err != nil {
		h.Error("failed to store epub cover", "error", err)
	}
}

// epubDateLayouts covers what dc:date actually contains in the wild. EPUB 3
// points at the W3C date-time profile, EPUB 2 at unrestricted ISO 8601, and
// both are routinely ignored.
var epubDateLayouts = []string{
	time.RFC3339,
	"2006-01-02T15:04:05",
	"2006-01-02",
	"2006-01",
	"2006",
}

func parseEPUBDate(raw string) (util.JSONDate, bool) {
	raw = strings.TrimSpace(raw)
	if raw == "" {
		return util.JSONDate{}, false
	}

	for _, layout := range epubDateLayouts {
		parsed, err := time.Parse(layout, raw)
		if err != nil {
			continue
		}
		y, m, d := parsed.Date()
		return util.JSONDate(time.Date(y, m, d, 0, 0, 0, 0, time.UTC)), true
	}

	return util.JSONDate{}, false
}

func (h *importHandlers) importEPUB(
	shelfData *shelf.ShelfData,
	r io.ReaderAt,
	size int64,
	filename string,
	suppliedTitle string,
	folderParts shelf.FolderPath,
	strategy epub.Strategy,
) (*shelf.Book, error) {
	if strategy.Preset == epub.PresetImages {
		return h.importEPUBComic(shelfData, r, size, filename, suppliedTitle, folderParts)
	}
	original := epubOriginal(r, size, filename)

	parsed, err := epub.Parse(r, size, strategy.ParseOptions())
	if err != nil {
		return nil, &importInputError{cause: err}
	}

	rendered := epub.Render(parsed, strategy)
	title := epubBookTitle(suppliedTitle, filename, parsed.Title)

	book, err := shelfData.NewBookWith(folderParts, title, h.initEPUBBook(parsed, rendered, original))
	if err != nil {
		return nil, util.Errorf("%w", err)
	}

	return book, nil
}

func (h *importHandlers) createEPUBBook(shelfData *shelf.ShelfData, file importFile) (*shelf.Book, error) {
	strategy, message, err := parseImportStrategy(file.epubStrategy, h.settings.epubImportStrategy())
	if err != nil {
		return nil, &importStrategyError{message: message, cause: err}
	}
	isDefault := strings.TrimSpace(file.epubStrategy) == ""
	return h.importEPUBWithDefault(shelfData, file, file.size, file.name, file.title, file.folder, strategy, isDefault)
}

func (h *importHandlers) importEPUBWithDefault(
	shelfData *shelf.ShelfData,
	r io.ReaderAt,
	size int64,
	filename string,
	suppliedTitle string,
	folderParts shelf.FolderPath,
	strategy epub.Strategy,
	isDefault bool,
) (*shelf.Book, error) {
	book, err := h.importEPUB(shelfData, r, size, filename, suppliedTitle, folderParts, strategy)
	if !comicDefaultMissed(strategy, isDefault, err) {
		return book, err
	}
	strategy.Preset = epub.PresetMarkdown
	return h.importEPUB(shelfData, r, size, filename, suppliedTitle, folderParts, strategy)
}

func comicDefaultMissed(strategy epub.Strategy, isDefault bool, err error) bool {
	return isDefault && strategy.Preset == epub.PresetImages && errors.Is(err, epub.ErrNotComic)
}

func (h *importHandlers) importEPUBComic(
	shelfData *shelf.ShelfData,
	r io.ReaderAt,
	size int64,
	filename string,
	suppliedTitle string,
	folderParts shelf.FolderPath,
) (*shelf.Book, error) {
	parsed, err := epub.ParseComic(r, size)
	if err != nil {
		return nil, &importInputError{cause: err}
	}

	book := imagesBook{
		title:     epubBookTitle(suppliedTitle, filename, parsed.Title),
		direction: parsed.Direction,
		pages:     parsed.Pages,
		original:  epubOriginal(r, size, filename),
		setMeta: func(meta *shelf.BookMeta) {
			meta.Authors = parsed.Authors
			meta.Comments = parsed.Description
			meta.Identifiers = parsed.Identifiers
			meta.Series = bookSeries(parsed.Series)
			meta.Language = parsed.Language
			if published, ok := parseEPUBDate(parsed.PublishedAt); ok {
				meta.PublishedAt = published
			}
		},
	}
	return book.create(shelfData, folderParts)
}

func epubOriginal(r io.ReaderAt, size int64, filename string) *originalFile {
	return &originalFile{
		name:   originalAssetName(filename, ".epub"),
		format: shelf.BookFormatEPUB,
		data:   io.NewSectionReader(r, 0, size),
	}
}

func inheritOptionalImportFields(strategy, fallback epub.Strategy) epub.Strategy {
	if strategy.KeepImages == nil {
		strategy.KeepImages = fallback.KeepImages
	}
	return strategy
}

func titleLooksLikeFilename(title, filename string) bool {
	return title == "" ||
		strings.EqualFold(title, filename) ||
		strings.EqualFold(title, strings.TrimSuffix(filename, ".epub")) ||
		strings.EqualFold(title, strings.TrimSuffix(filename, ".EPUB"))
}
