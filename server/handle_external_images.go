package server

import (
	"net/http"
	"regexp"
	"strconv"
	"strings"

	"github.com/voilelab/plainshelf/internal/util"
	"github.com/voilelab/plainshelf/shelf"
)

const maxExternalImageReq = 64 << 10

var errImageNotInSource = util.NewError("image url is not in the source")

type externalImageRequest struct {
	URL string `json:"url"`
}

func (h *sourceHandlers) fetchExternalImage(w http.ResponseWriter, r *http.Request) {
	shelfData, book, source, ok := h.loadBookSource(w, r)
	if !ok {
		return
	}

	if h.rejectReadOnlyShelf(w, r, shelfData) {
		return
	}

	if err := book.EnsureWritable(); err != nil {
		h.writeErr(w, r, err, "failed to fetch external image")
		return
	}

	r.Body = http.MaxBytesReader(w, r.Body, maxExternalImageReq)
	var req externalImageRequest
	if !decodeStrictJSON(w, r, &req) {
		return
	}

	if source.GetMeta().Format != shelf.BookFormatMarkdown {
		h.writeErr(w, r, errImageNotInSource, "failed to fetch external image")
		return
	}
	content, err := source.ReadContent()
	if err != nil {
		h.writeErr(w, r, err, "failed to read source content")
		return
	}
	if !hasMarkdownImage(content, req.URL) {
		h.writeErr(w, r, errImageNotInSource, "failed to fetch external image")
		return
	}

	image, err := h.images.Fetch(r.Context(), unescapeMarkdownURL(req.URL))
	if err != nil {
		h.requestLogger(r).Info("external image not fetched", "error", err)
		h.writeErr(w, r, err, "failed to fetch external image")
		return
	}

	w.Header().Set("Content-Type", image.ContentType)
	w.Header().Set("Content-Length", strconv.Itoa(len(image.Data)))
	w.Header().Set("Cache-Control", "no-store")
	if _, err := w.Write(image.Data); err != nil {
		h.requestLogger(r).Info("external image response interrupted", "error", err)
	}
}

func hasMarkdownImage(content []byte, rawURL string) bool {
	if rawURL == "" {
		return false
	}
	image, err := regexp.Compile(
		`!\[(?:[^\[\]\\]|\\.|\[[^\[\]]*\])*\]\([ \t]*<?` + regexp.QuoteMeta(rawURL) + `[>) \t]`,
	)
	return err == nil && image.Match(content)
}

var markdownEscapeRE = regexp.MustCompile("\\\\([!-/:-@\\[-`{-~])")

func unescapeMarkdownURL(rawURL string) string {
	unescaped := markdownEscapeRE.ReplaceAllString(rawURL, "$1")
	unescaped = strings.ReplaceAll(unescaped, "&amp;", "&")
	return strings.ReplaceAll(unescaped, " ", "%20")
}
