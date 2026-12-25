package server

import (
	"errors"
	"io"
	"net/http"
	"os"

	"github.com/voilelab/plainshelf/internal/cbz"
	"github.com/voilelab/plainshelf/internal/epub"
	"github.com/voilelab/plainshelf/internal/fb2"
	"github.com/voilelab/plainshelf/internal/util"
	"github.com/voilelab/plainshelf/shelf"
)

const maxDeriveRequestBytes = 64 << 10

var errNotArchiveSource = util.NewError("only an epub, cbz or fb2 original can be converted")

type deriveSourceRequest struct {
	Strategy   *epub.Strategy `json:"strategy"`
	SetCurrent bool           `json:"set_current"`
}

func (h *importHandlers) deriveSource(w http.ResponseWriter, r *http.Request) {
	shelfData, book, source, ok := h.loadBookSource(w, r)
	if !ok {
		return
	}
	if err := book.EnsureWritable(); err != nil {
		h.writeErr(w, r, err, "failed to convert the original")
		return
	}
	format, err := derivableFormat(source)
	if err != nil {
		h.writeErr(w, r, err, "failed to convert the original")
		return
	}

	r.Body = http.MaxBytesReader(w, r.Body, maxDeriveRequestBytes)
	var request deriveSourceRequest
	if !decodeOptionalStrictJSON(w, r, &request) {
		return
	}

	strategy := h.settings.epubImportStrategy()
	if request.Strategy != nil {
		if err := request.Strategy.Validate(); err != nil {
			http.Error(w, "unsupported epub import preset: "+string(request.Strategy.Preset), http.StatusBadRequest)
			return
		}
		strategy = inheritOptionalImportFields(*request.Strategy, strategy)
	}

	if format == formatFB2 {
		if strategy, err = fb2Strategy(strategy, request.Strategy == nil); err != nil {
			http.Error(w, err.Error(), http.StatusBadRequest)
			return
		}
	}

	original, err := openOriginal(source)
	if err != nil {
		h.writeErr(w, r, err, "failed to open the original")
		return
	}
	defer original.close()

	derived, err := h.derive(book, format, original, strategy)
	if comicDefaultMissed(strategy, request.Strategy == nil, err) {
		strategy.Preset = epub.PresetMarkdown
		derived, err = h.derive(book, format, original, strategy)
	}
	if err != nil {
		h.writeDeriveError(w, r, err, format)
		return
	}

	if request.SetCurrent {
		if err := book.SetCurrentSource(derived.ID()); err != nil {
			if cleanupErr := book.DeleteSource(derived.ID()); cleanupErr != nil {
				h.Error("failed to roll back derived source", "source_id", derived.ID(), "error", cleanupErr)
			}
			h.writeErr(w, r, err, "failed to activate the converted source")
			return
		}
	}
	shelfData.RefreshBookCharCount(book.ID())

	h.writeJSON(w, http.StatusCreated, derived.GetMeta())
}

func (h *importHandlers) derive(book *shelf.Book, format string, original *openedOriginal, strategy epub.Strategy) (*shelf.Source, error) {
	if format == shelf.BookFormatCBZ {
		parsed, err := cbz.Open(original, original.size)
		if err != nil {
			return nil, &importInputError{cause: err}
		}
		return writeStagedPages(book, parsed.Pages, parsed.Direction)
	}

	if format == formatFB2 {
		parsed, err := fb2.Parse(original, original.size, strategy.ParseOptions())
		if err != nil {
			return nil, &importInputError{cause: err}
		}
		return h.writeConvertedSource(book, "FB2", parsed, epub.Render(parsed, strategy))
	}

	if strategy.Preset == epub.PresetImages {
		parsed, err := epub.ParseComic(original, original.size)
		if err != nil {
			return nil, &importInputError{cause: err}
		}
		return writeStagedPages(book, parsed.Pages, parsed.Direction)
	}

	parsed, err := epub.Parse(original, original.size, strategy.ParseOptions())
	if err != nil {
		return nil, &importInputError{cause: err}
	}
	return h.writeConvertedSource(book, "EPUB", parsed, epub.Render(parsed, strategy))
}

func derivableFormat(source *shelf.Source) (string, error) {
	if source.HoldsArchive() {
		return source.GetMeta().Format, nil
	}
	if !source.HoldsAnyFile() {
		return "", errNotArchiveSource
	}
	name, err := source.OriginalFileName()
	if err != nil {
		return "", err
	}
	if !isFB2Filename(name) {
		return "", errNotArchiveSource
	}
	return formatFB2, nil
}

func writeStagedPages(book *shelf.Book, pages []cbz.Page, direction string) (*shelf.Source, error) {
	staged, err := stagePages(pages)
	if err != nil {
		return nil, err
	}
	defer staged.remove()
	return staged.writeSource(book, direction)
}

func (h *importHandlers) writeDeriveError(w http.ResponseWriter, r *http.Request, err error, format string) {
	if _, ok := errors.AsType[*importInputError](err); ok {
		http.Error(w, "failed to convert "+format+": "+err.Error(), http.StatusBadRequest)
		return
	}
	h.writeErr(w, r, err, "failed to convert the original")
}

type openedOriginal struct {
	io.ReaderAt
	size  int64
	close func()
}

func openOriginal(source *shelf.Source) (*openedOriginal, error) {
	name, err := source.OriginalFileName()
	if err != nil {
		return nil, err
	}
	asset, err := source.OpenAsset(name)
	if err != nil {
		return nil, err
	}
	if at, ok := asset.File.(io.ReaderAt); ok {
		return &openedOriginal{ReaderAt: at, size: asset.Info.Size(), close: func() { asset.File.Close() }}, nil
	}
	defer asset.File.Close()

	spool, err := os.CreateTemp("", "plainshelf-original-")
	if err != nil {
		return nil, err
	}
	discard := func() {
		spool.Close()
		os.Remove(spool.Name())
	}
	size, err := io.Copy(spool, asset.File)
	if err != nil {
		discard()
		return nil, err
	}
	return &openedOriginal{ReaderAt: spool, size: size, close: discard}, nil
}
