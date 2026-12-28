package crosscut_test

import (
	"bytes"
	"compress/gzip"
	"io"
	"net/http"
	"net/http/httptest"
	"slices"
	"strconv"
	"strings"
	"testing"

	"github.com/voilelab/plainshelf/server/contract/apitest"
)

func requestEncoded(env *apitest.Env, method, url, acceptEncoding string) *httptest.ResponseRecorder {
	req := httptest.NewRequest(method, url, nil)
	if acceptEncoding != "" {
		req.Header.Set("Accept-Encoding", acceptEncoding)
	}
	return env.Do(req)
}

func gunzip(t *testing.T, data []byte) []byte {
	t.Helper()
	zr, err := gzip.NewReader(bytes.NewReader(data))
	if err != nil {
		t.Fatalf("body is not gzip: %v", err)
	}
	plain, err := io.ReadAll(zr)
	if err != nil {
		t.Fatalf("gunzip: %v", err)
	}
	return plain
}

func assertIdentity(t *testing.T, rec *httptest.ResponseRecorder) {
	t.Helper()
	if got := rec.Header().Get("Content-Encoding"); got != "" {
		t.Errorf("Content-Encoding = %q, want none", got)
	}
}

func importShortBooks(t *testing.T, env *apitest.Env) {
	t.Helper()
	for i := range 8 {
		title := "Book " + strconv.Itoa(i)
		apitest.ImportTextBook(t, env, title, "", title+".txt", title)
	}
}

func variesOnEncoding(rec *httptest.ResponseRecorder) bool {
	return slices.Contains(rec.Header().Values("Vary"), "Accept-Encoding")
}

func TestTextResponsesCompress(t *testing.T) {
	env := apitest.New(t)
	text := strings.Repeat("第一回 賈雨村風塵懷閨秀\n", 400)
	book := apitest.ImportTextBook(t, env, "長書", "", "long.txt", text)
	importShortBooks(t, env)
	sourceID := env.CurrentSourceID(t, book.Meta.ID)
	entry := entryScriptRE.FindStringSubmatch(env.Get("/").Body.String())
	if entry == nil {
		t.Fatal("index.html loads no script from /assets/")
	}

	for name, url := range map[string]string{
		"book list":      apitest.BooksURL(),
		"book content":   apitest.BookURL(book.Meta.ID, "content"),
		"source content": apitest.SourceURL(book.Meta.ID, sourceID, "content"),
		"script":         entry[1],
	} {
		t.Run(name, func(t *testing.T) {
			plain := env.Get(url)
			apitest.AssertStatus(t, plain, http.StatusOK)
			assertIdentity(t, plain)
			if !variesOnEncoding(plain) {
				t.Error("plain response does not vary on Accept-Encoding")
			}

			packed := requestEncoded(env, http.MethodGet, url, "br, gzip;q=0.8")
			apitest.AssertStatus(t, packed, http.StatusOK)
			if got := packed.Header().Get("Content-Encoding"); got != "gzip" {
				t.Fatalf("Content-Encoding = %q, want gzip", got)
			}
			if !variesOnEncoding(packed) {
				t.Error("compressed response does not vary on Accept-Encoding")
			}
			for _, header := range []string{"Content-Length", "Accept-Ranges"} {
				if got := packed.Header().Get(header); got != "" {
					t.Errorf("%s = %q describes the uncompressed body", header, got)
				}
			}
			if got, want := packed.Header().Get("Content-Type"), plain.Header().Get("Content-Type"); got != want {
				t.Errorf("Content-Type = %q, want %q", got, want)
			}
			if packed.Body.Len() >= plain.Body.Len() {
				t.Errorf("compressed body is %d bytes, plain is %d", packed.Body.Len(), plain.Body.Len())
			}
			if !bytes.Equal(gunzip(t, packed.Body.Bytes()), plain.Body.Bytes()) {
				t.Error("decompressed body differs from the plain one")
			}

			head := requestEncoded(env, http.MethodHead, url, "gzip")
			if got := head.Header().Get("Content-Encoding"); got != "gzip" {
				t.Errorf("HEAD Content-Encoding = %q, want gzip as for GET", got)
			}
			if head.Body.Len() != 0 || head.Header().Get("Content-Length") != "" {
				t.Errorf("HEAD body = %d bytes, Content-Length = %q; want neither", head.Body.Len(), head.Header().Get("Content-Length"))
			}
		})
	}
}

func TestRefusedGzipIsHonored(t *testing.T) {
	env := apitest.New(t)
	importShortBooks(t, env)
	want := env.Get(apitest.BooksURL()).Body.String()

	for _, accept := range []string{"identity", "br, zstd", "gzip;q=0", "gzip; Q=0.0"} {
		rec := requestEncoded(env, http.MethodGet, apitest.BooksURL(), accept)
		assertIdentity(t, rec)
		if rec.Body.String() != want {
			t.Errorf("Accept-Encoding %q changed the body", accept)
		}
	}
}

func TestResponsesLeftUncompressed(t *testing.T) {
	env := apitest.New(t)
	text := strings.Repeat("the same line\n", 400)
	book := apitest.ImportTextBook(t, env, "Book", "", "book.txt", text)
	sourceID := env.CurrentSourceID(t, book.Meta.ID)
	image := bytes.Repeat([]byte("fake image"), 400)
	for _, name := range []string{"p.png", "p.jpg", "p.webp"} {
		env.WriteSourceAsset(t, book.Meta.ID, sourceID, name, image)
	}

	for name, tc := range map[string]struct {
		url   string
		sized bool
	}{
		"png asset":     {apitest.AssetURL(book.Meta.ID, sourceID, "p.png"), true},
		"jpeg asset":    {apitest.AssetURL(book.Meta.ID, sourceID, "p.jpg"), true},
		"webp asset":    {apitest.AssetURL(book.Meta.ID, sourceID, "p.webp"), true},
		"file download": {apitest.SourceURL(book.Meta.ID, sourceID, "download"), true},
		"asset bundle":  {apitest.AssetsBundleURL(book.Meta.ID, sourceID), false},
		"short json":    {"/api/version", false},
		"app shell":     {"/", false},
	} {
		t.Run(name, func(t *testing.T) {
			rec := requestEncoded(env, http.MethodGet, tc.url, "gzip")
			apitest.AssertStatus(t, rec, http.StatusOK)
			assertIdentity(t, rec)
			if !tc.sized {
				return
			}
			if got := rec.Header().Get("Content-Length"); got != strconv.Itoa(rec.Body.Len()) || rec.Body.Len() < 2000 {
				t.Errorf("Content-Length = %q with a %d-byte body, want the full size", got, rec.Body.Len())
			}
		})
	}
}

func TestImageValidatorsIgnoreGzip(t *testing.T) {
	env := apitest.New(t)
	book := apitest.ImportTextBook(t, env, "Book", "", "book.txt", "text")
	sourceID := env.CurrentSourceID(t, book.Meta.ID)
	env.WriteSourceAsset(t, book.Meta.ID, sourceID, "p.png", bytes.Repeat([]byte("fake png"), 400))
	url := apitest.AssetURL(book.Meta.ID, sourceID, "p.png")

	etag := env.Get(url).Header().Get("ETag")
	if etag == "" {
		t.Fatal("asset response carries no ETag")
	}
	if got := requestEncoded(env, http.MethodGet, url, "gzip").Header().Get("ETag"); got != etag {
		t.Errorf("ETag = %q for a gzip client, want %q", got, etag)
	}

	req := httptest.NewRequest(http.MethodGet, url, nil)
	req.Header.Set("Accept-Encoding", "gzip")
	req.Header.Set("If-None-Match", etag)
	rec := env.Do(req)
	apitest.AssertStatus(t, rec, http.StatusNotModified)
	assertIdentity(t, rec)
	if rec.Body.Len() != 0 {
		t.Errorf("304 body = %d bytes, want none", rec.Body.Len())
	}
}

func TestStaticRangesStayPlain(t *testing.T) {
	env := apitest.New(t)
	entry := entryScriptRE.FindStringSubmatch(env.Get("/").Body.String())
	if entry == nil {
		t.Fatal("index.html loads no script from /assets/")
	}
	req := httptest.NewRequest(http.MethodGet, entry[1], nil)
	req.Header.Set("Accept-Encoding", "gzip")
	req.Header.Set("Range", "bytes=0-1999")
	rec := env.Do(req)
	apitest.AssertStatus(t, rec, http.StatusPartialContent)
	assertIdentity(t, rec)
	if rec.Body.Len() != 2000 {
		t.Errorf("range body = %d bytes, want 2000", rec.Body.Len())
	}
}
