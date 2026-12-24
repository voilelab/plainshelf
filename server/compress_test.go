package server

import (
	"compress/gzip"
	"io"
	"net/http"
	"net/http/httptest"
	"strconv"
	"strings"
	"testing"
)

func serveCompressed(t *testing.T, handler http.HandlerFunc) *http.Response {
	t.Helper()
	srv := httptest.NewServer(compressResponses(handler))
	t.Cleanup(srv.Close)
	req, err := http.NewRequestWithContext(t.Context(), http.MethodGet, srv.URL, nil)
	if err != nil {
		t.Fatal(err)
	}
	req.Header.Set("Accept-Encoding", "gzip")
	resp, err := http.DefaultClient.Do(req)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { resp.Body.Close() })
	return resp
}

func TestCompressThreshold(t *testing.T) {
	for _, tc := range []struct {
		name string
		size int
		want string
	}{
		{"below", minCompressSize - 1, ""},
		{"at", minCompressSize, "gzip"},
	} {
		for _, declared := range []bool{true, false} {
			resp := serveCompressed(t, func(w http.ResponseWriter, _ *http.Request) {
				w.Header().Set("Content-Type", "text/plain; charset=utf-8")
				if declared {
					w.Header().Set("Content-Length", strconv.Itoa(tc.size))
				}
				for range tc.size {
					w.Write([]byte("x"))
				}
			})
			if got := resp.Header.Get("Content-Encoding"); got != tc.want {
				t.Errorf("%s threshold, declared length %t: Content-Encoding = %q, want %q", tc.name, declared, got, tc.want)
			}
		}
	}
}

func TestCompressWeakensTextETag(t *testing.T) {
	resp := serveCompressed(t, func(w http.ResponseWriter, _ *http.Request) {
		w.Header().Set("Content-Type", "text/plain")
		w.Header().Set("ETag", `"v1"`)
		io.WriteString(w, strings.Repeat("x", minCompressSize))
	})
	got := resp.Header.Get("ETag")
	if got != `W/"v1"` {
		t.Fatalf("ETag = %q, want the weak form for bytes that differ from the plain body", got)
	}
	if !ifNoneMatchWeaklyMatches(got, `"v1"`) {
		t.Fatal("weakened ETag no longer revalidates")
	}
}

func TestCompressFlushDeliversPending(t *testing.T) {
	resp := serveCompressed(t, func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "text/plain")
		io.WriteString(w, "first")
		if err := http.NewResponseController(w).Flush(); err != nil {
			t.Errorf("Flush: %v", err)
		}
		<-r.Context().Done()
	})
	zr, err := gzip.NewReader(resp.Body)
	if err != nil {
		t.Fatal(err)
	}
	got := make([]byte, len("first"))
	if _, err := io.ReadFull(zr, got); err != nil || string(got) != "first" {
		t.Fatalf("read %q, %v before the handler returned; want the flushed bytes", got, err)
	}
}

func TestCompressAbortIsAnError(t *testing.T) {
	resp := serveCompressed(t, func(w http.ResponseWriter, _ *http.Request) {
		w.Header().Set("Content-Type", "text/plain")
		io.WriteString(w, strings.Repeat("x", 1<<20))
		_ = http.NewResponseController(w).Flush()
		panic(http.ErrAbortHandler)
	})
	zr, err := gzip.NewReader(resp.Body)
	if err != nil {
		t.Fatal(err)
	}
	if _, err := io.Copy(io.Discard, zr); err == nil {
		t.Fatal("aborted response decoded cleanly, want an error")
	}
}
