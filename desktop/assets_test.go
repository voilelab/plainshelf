package main

import (
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"testing/fstest"
)

func serveAsset(t *testing.T, path string) *httptest.ResponseRecorder {
	t.Helper()
	assets := fstest.MapFS{
		"index.html":    {Data: []byte("<html><head><title>x</title></head><body></body></html>")},
		"assets/app.js": {Data: []byte("app")},
		"favicon.ico":   {Data: []byte("icon")},
	}
	api := http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) { w.Write([]byte("api")) })
	next := http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) { w.Write([]byte("asset")) })
	handler := assetMiddleware(assets, func() http.Handler { return api })(next)

	rec := httptest.NewRecorder()
	handler.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, path, nil))
	return rec
}

func TestAppRoutesCarryDesktopMarker(t *testing.T) {
	for _, path := range []string{"/", "/index.html", "/books", "/settings", "/reader/0123abcd"} {
		rec := serveAsset(t, path)
		body := rec.Body.String()
		marker := strings.Index(body, "window.__PLAINSHELF_DESKTOP__")
		if marker < 0 || marker > strings.Index(body, "</head>") {
			t.Fatalf("%s: marker missing from <head>: %s", path, body)
		}
		if got := rec.Header().Get("Content-Type"); !strings.HasPrefix(got, "text/html") {
			t.Fatalf("%s: Content-Type = %q, want text/html", path, got)
		}
	}
}

func TestAppRoutesOmitV2Runtime(t *testing.T) {
	for _, path := range []string{"/", "/index.html", "/books", "/reader/0123abcd"} {
		if body := serveAsset(t, path).Body.String(); strings.Contains(body, "/wails/") {
			t.Fatalf("%s: v3 loads its runtime from the bundle, got %s", path, body)
		}
	}
}

func TestAssetMiddlewareRoutes(t *testing.T) {
	for path, want := range map[string]string{
		"/api/books":        "api",
		"/api":              "api",
		"/assets/app.js":    "asset",
		"/favicon.ico":      "asset",
		"/assets/gone.js":   "asset",
		"/wails/runtime.js": "asset",
		"/wails/ipc.js":     "asset",
		"/wails/runtime":    "asset",
	} {
		if got := serveAsset(t, path).Body.String(); got != want {
			t.Fatalf("%s served %q, want %q", path, got, want)
		}
	}
}

func TestAPIRequestsAskForPlainBodies(t *testing.T) {
	var got []string
	api := http.HandlerFunc(func(_ http.ResponseWriter, r *http.Request) { got = r.Header.Values("Accept-Encoding") })
	handler := assetMiddleware(fstest.MapFS{}, func() http.Handler { return api })(http.NotFoundHandler())

	req := httptest.NewRequest(http.MethodGet, "/api/shelves", nil)
	req.Header.Set("Accept-Encoding", "gzip, br")
	handler.ServeHTTP(httptest.NewRecorder(), req)

	if len(got) != 0 {
		t.Fatalf("API handler saw Accept-Encoding %q; the webview shares the machine and may not decode it", got)
	}
}
