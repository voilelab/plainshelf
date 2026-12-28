package sources_test

import (
	"bytes"
	"encoding/json/v2"
	"net/http"
	"net/http/httptest"
	"net/netip"
	"strings"
	"testing"
	"time"

	"github.com/voilelab/plainshelf/internal/remoteimage"
	"github.com/voilelab/plainshelf/server/contract/apitest"
)

const remotePNG = "\x89PNG\r\n\x1a\nremote image"

func newImageSite(t *testing.T) (*httptest.Server, *remoteimage.Conf) {
	t.Helper()

	mux := http.NewServeMux()
	stop := make(chan struct{})
	mux.HandleFunc("/map.png", func(w http.ResponseWriter, _ *http.Request) {
		w.Header().Set("Content-Type", "text/html")
		w.Write([]byte(remotePNG))
	})
	mux.HandleFunc("/moved.png", func(w http.ResponseWriter, r *http.Request) {
		http.Redirect(w, r, "/map.png", http.StatusMovedPermanently)
	})
	mux.HandleFunc("/query", func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Query().Get("b") != "2" {
			w.WriteHeader(http.StatusTeapot)
			return
		}
		w.Write([]byte(remotePNG))
	})
	mux.HandleFunc("/internal.png", func(w http.ResponseWriter, r *http.Request) {
		http.Redirect(w, r, "http://169.254.169.254/latest/meta-data", http.StatusFound)
	})
	mux.HandleFunc("/page.png", func(w http.ResponseWriter, _ *http.Request) {
		w.Header().Set("Content-Type", "image/png")
		w.Write([]byte("<!DOCTYPE html><title>gone</title>"))
	})
	mux.HandleFunc("/forbidden.png", func(w http.ResponseWriter, _ *http.Request) {
		w.WriteHeader(http.StatusForbidden)
	})
	mux.HandleFunc("/slow.png", func(http.ResponseWriter, *http.Request) { <-stop })
	mux.HandleFunc("/large.png", func(w http.ResponseWriter, _ *http.Request) {
		w.Write([]byte(remotePNG))
		w.Write(make([]byte, apitest.MaxBinaryUploadSize))
	})

	site := httptest.NewServer(mux)
	t.Cleanup(site.Close)
	t.Cleanup(func() { close(stop) })
	allowed := netip.MustParseAddrPort(site.Listener.Addr().String())
	return site, &remoteimage.Conf{
		Timeout:   time.Second,
		AllowAddr: func(addr netip.AddrPort) bool { return addr == allowed },
	}
}

func imageRequestBody(t *testing.T, url string) *bytes.Reader {
	t.Helper()
	body, err := json.Marshal(map[string]string{"url": url})
	if err != nil {
		t.Fatal(err)
	}
	return bytes.NewReader(body)
}

func TestAPIExternalImageContract(t *testing.T) {
	site, conf := newImageSite(t)
	paths := []string{
		"/map.png", "/moved.png", "/query?a=1&amp;b=2", "/internal.png", "/page.png",
		"/forbidden.png", "/slow.png", "/large.png", "/missing.png",
	}
	var text strings.Builder
	for _, path := range paths {
		text.WriteString("Before ![a [map]](" + site.URL + path + ` "title") after` + "\n\n")
	}
	text.WriteString("[link](" + site.URL + "/linked.png)\n")

	env := apitest.New(t, apitest.WithRemoteImages(conf))
	book := apitest.ImportTextBook(t, env, "Illustrated", "", "art.md", text.String())
	sourceID := env.CurrentSourceID(t, book.Meta.ID)
	endpoint := apitest.ExternalImagesURL(book.Meta.ID, sourceID)
	storedText := env.Get(apitest.SourceURL(book.Meta.ID, sourceID, "content")).Body.String()

	for _, path := range []string{"/map.png", "/moved.png", "/query?a=1&amp;b=2"} {
		rec := env.Post(endpoint, imageRequestBody(t, site.URL+path))
		apitest.AssertStatus(t, rec, http.StatusOK)
		apitest.AssertContentType(t, rec, "image/png")
		if rec.Body.String() != remotePNG {
			t.Errorf("%s: body = %q", path, rec.Body.String())
		}
	}

	for _, tc := range []struct {
		path   string
		status int
		code   string
	}{
		{"/internal.png", http.StatusUnprocessableEntity, "EXTERNAL_IMAGE_BLOCKED"},
		{"/page.png", http.StatusUnprocessableEntity, "EXTERNAL_IMAGE_UNSUPPORTED_TYPE"},
		{"/forbidden.png", http.StatusUnprocessableEntity, "EXTERNAL_IMAGE_REFUSED"},
		{"/slow.png", http.StatusUnprocessableEntity, "EXTERNAL_IMAGE_TIMEOUT"},
		{"/large.png", http.StatusUnprocessableEntity, "EXTERNAL_IMAGE_TOO_LARGE"},
		{"/missing.png", http.StatusUnprocessableEntity, "EXTERNAL_IMAGE_NOT_FOUND"},
		{"/linked.png", http.StatusBadRequest, "EXTERNAL_IMAGE_NOT_IN_SOURCE"},
		{"/map", http.StatusBadRequest, "EXTERNAL_IMAGE_NOT_IN_SOURCE"},
	} {
		t.Run(tc.path, func(t *testing.T) {
			rec := env.Post(endpoint, imageRequestBody(t, site.URL+tc.path))
			apitest.AssertStatus(t, rec, tc.status)
			if !strings.Contains(rec.Body.String(), `"code":"`+tc.code+`"`) {
				t.Errorf("body = %s, want code %s", rec.Body.String(), tc.code)
			}
		})
	}

	apitest.AssertStatus(t, env.Post(endpoint, strings.NewReader(`{"url":""}`)), http.StatusBadRequest)
	rec := env.Get(apitest.SourceURL(book.Meta.ID, sourceID, "content"))
	if rec.Body.String() != storedText {
		t.Error("fetching images changed the source text")
	}
}

func TestAPIExternalImageBlocksLoopback(t *testing.T) {
	called := false
	site := httptest.NewServer(http.HandlerFunc(func(http.ResponseWriter, *http.Request) { called = true }))
	t.Cleanup(site.Close)

	env := apitest.New(t)
	url := site.URL + "/map.png"
	book := apitest.ImportTextBook(t, env, "Illustrated", "", "art.md", "![map]("+url+")\n")
	endpoint := apitest.ExternalImagesURL(book.Meta.ID, env.CurrentSourceID(t, book.Meta.ID))

	rec := env.Post(endpoint, imageRequestBody(t, url))
	apitest.AssertErrorEnvelope(t, rec, http.StatusUnprocessableEntity, "EXTERNAL_IMAGE_BLOCKED",
		"the image is on a private or reserved network address")
	if called {
		t.Error("the loopback site received a request")
	}
}

func TestAPIExternalImageNeedsMarkdown(t *testing.T) {
	site, conf := newImageSite(t)
	env := apitest.New(t, apitest.WithRemoteImages(conf))
	url := site.URL + "/map.png"
	book := apitest.ImportTextBook(t, env, "Plain", "", "art.txt", "![map]("+url+")\n")
	endpoint := apitest.ExternalImagesURL(book.Meta.ID, env.CurrentSourceID(t, book.Meta.ID))

	apitest.AssertStatus(t, env.Post(endpoint, imageRequestBody(t, url)), http.StatusBadRequest)
}

func TestAPIExternalImageWriteGates(t *testing.T) {
	libRoot := t.TempDir()
	const url = "http://images.invalid/map.png"
	seed := apitest.New(t, apitest.WithLibRoot(libRoot))
	book := apitest.ImportTextBook(t, seed, "Illustrated", "", "art.md", "![map]("+url+")\n")
	endpoint := apitest.ExternalImagesURL(book.Meta.ID, seed.CurrentSourceID(t, book.Meta.ID))

	unauthorized := httptest.NewRequest(http.MethodPost, endpoint, imageRequestBody(t, url))
	apitest.AssertStatus(t, seed.DoRaw(unauthorized), http.StatusUnauthorized)

	if err := seed.App.Close(); err != nil {
		t.Fatal(err)
	}
	shelf := apitest.New(t, apitest.WithLibRoot(libRoot), apitest.WithReadOnlyShelf())
	apitest.AssertErrorEnvelope(t, shelf.Post(endpoint, imageRequestBody(t, url)), http.StatusConflict,
		"SHELF_READ_ONLY", "shelf is opened read-only; this PlainShelf instance cannot modify it")

	server := apitest.New(t, apitest.WithLibRoot(libRoot), apitest.WithReadOnlyServer())
	apitest.AssertStatus(t, server.Post(endpoint, imageRequestBody(t, url)), http.StatusForbidden)
}
