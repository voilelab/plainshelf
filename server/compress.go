package server

import (
	"compress/gzip"
	"io"
	"mime"
	"net/http"
	"slices"
	"strconv"
	"strings"
	"sync"
)

const minCompressSize = 1 << 10

var compressibleTypes = []string{
	"application/javascript",
	"application/json",
	"image/svg+xml",
	"text/css",
	"text/javascript",
	"text/plain",
}

var gzipWriters = sync.Pool{New: func() any {
	gz, err := gzip.NewWriterLevel(io.Discard, gzip.BestSpeed)
	if err != nil {
		panic(err)
	}
	return gz
}}

func compressResponses(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Method != http.MethodGet && r.Method != http.MethodHead {
			next.ServeHTTP(w, r)
			return
		}
		cw := &compressWriter{ResponseWriter: w, accepted: acceptsGzip(r.Header), headOnly: r.Method == http.MethodHead}
		next.ServeHTTP(cw, r)
		cw.finish()
	})
}

func acceptsGzip(h http.Header) bool {
	for coding := range strings.SplitSeq(strings.Join(h.Values("Accept-Encoding"), ","), ",") {
		name, params, _ := strings.Cut(coding, ";")
		if !strings.EqualFold(strings.TrimSpace(name), "gzip") {
			continue
		}
		q, hasQ := strings.CutPrefix(strings.ToLower(strings.TrimSpace(params)), "q=")
		if !hasQ {
			return true
		}
		weight, err := strconv.ParseFloat(q, 64)
		return err == nil && weight > 0
	}
	return false
}

func isCompressible(h http.Header) bool {
	if h.Get("Content-Encoding") != "" || h.Get("Content-Disposition") != "" {
		return false
	}
	mediaType, _, err := mime.ParseMediaType(h.Get("Content-Type"))
	return err == nil && slices.Contains(compressibleTypes, mediaType)
}

type compressWriter struct {
	http.ResponseWriter
	accepted  bool
	headOnly  bool
	status    int
	committed bool
	pending   []byte
	body      io.Writer
	gz        *gzip.Writer
}

func (w *compressWriter) WriteHeader(status int) {
	if w.status != 0 || status < http.StatusOK {
		w.ResponseWriter.WriteHeader(status)
		return
	}
	w.status = status

	h := w.Header()
	if !isCompressible(h) {
		w.commit(false)
		return
	}
	h.Add("Vary", "Accept-Encoding")
	if !w.accepted || status != http.StatusOK {
		w.commit(false)
		return
	}
	if size, err := strconv.ParseInt(h.Get("Content-Length"), 10, 64); err == nil {
		w.commit(size >= minCompressSize)
	}
}

func (w *compressWriter) commit(compress bool) {
	w.committed = true
	w.body = w.ResponseWriter
	if compress {
		h := w.Header()
		h.Set("Content-Encoding", "gzip")
		h.Del("Content-Length")
		h.Del("Accept-Ranges")
		if etag := h.Get("ETag"); etag != "" {
			h.Set("ETag", "W/"+etagWithoutWeakPrefix(etag))
		}
		if w.headOnly {
			w.body = io.Discard
		} else {
			w.gz = gzipWriters.Get().(*gzip.Writer)
			w.gz.Reset(w.ResponseWriter)
			w.body = w.gz
		}
	}
	w.ResponseWriter.WriteHeader(w.status)
}

func (w *compressWriter) Write(p []byte) (int, error) {
	if w.status == 0 {
		w.WriteHeader(http.StatusOK)
	}
	if w.committed {
		return w.body.Write(p)
	}
	if len(w.pending)+len(p) < minCompressSize {
		w.pending = append(w.pending, p...)
		return len(p), nil
	}
	w.commit(true)
	if err := w.writePending(); err != nil {
		return 0, err
	}
	return w.body.Write(p)
}

func (w *compressWriter) writePending() error {
	if len(w.pending) == 0 {
		return nil
	}
	_, err := w.body.Write(w.pending)
	w.pending = nil
	return err
}

func (w *compressWriter) ReadFrom(src io.Reader) (int64, error) {
	if w.committed {
		return io.Copy(w.body, src)
	}
	return io.Copy(struct{ io.Writer }{w}, src)
}

func (w *compressWriter) FlushError() error {
	if w.status == 0 {
		w.WriteHeader(http.StatusOK)
	}
	if !w.committed {
		w.commit(true)
	}
	if err := w.writePending(); err != nil {
		return err
	}
	if w.gz != nil {
		if err := w.gz.Flush(); err != nil {
			return err
		}
	}
	return http.NewResponseController(w.ResponseWriter).Flush()
}

func (w *compressWriter) Unwrap() http.ResponseWriter { return w.ResponseWriter }

func (w *compressWriter) finish() {
	if w.status == 0 {
		return
	}
	if !w.committed {
		w.commit(false)
	}
	_ = w.writePending()
	if w.gz != nil {
		_ = w.gz.Close()
		gzipWriters.Put(w.gz)
	}
}
