package remoteimage

import (
	"errors"
	"net/http"
	"net/http/httptest"
	"net/netip"
	"strings"
	"testing"
)

const pngMagic = "\x89PNG\r\n\x1a\n"

func newSite(t *testing.T, handler http.HandlerFunc) (*httptest.Server, *Conf) {
	t.Helper()
	site := httptest.NewServer(handler)
	t.Cleanup(site.Close)
	allowed := netip.MustParseAddrPort(site.Listener.Addr().String())
	return site, &Conf{AllowAddr: func(addr netip.AddrPort) bool { return addr == allowed }}
}

func TestFetchBlocksPrivateByDefault(t *testing.T) {
	called := false
	site, _ := newSite(t, func(http.ResponseWriter, *http.Request) { called = true })

	port := site.URL[strings.LastIndex(site.URL, ":"):]
	for _, host := range []string{"127.0.0.1", "localhost", "[::ffff:127.0.0.1]"} {
		_, err := NewFetcher(nil, 1<<10).Fetch(t.Context(), "http://"+host+port+"/a.png")
		if !errors.Is(err, ErrBlockedAddress) {
			t.Errorf("%s: err = %v, want ErrBlockedAddress", host, err)
		}
	}
	if called {
		t.Error("the loopback site received a request")
	}
}

func TestFetchIgnoresProxyEnvironment(t *testing.T) {
	t.Setenv("HTTP_PROXY", "http://127.0.0.1:1")
	transport, ok := NewFetcher(nil, 1).client.Transport.(*http.Transport)
	if !ok || transport.Proxy != nil {
		t.Fatal("the fetcher uses a proxy, which would hide the connected address")
	}
}

func TestFetchLimitsUndeclaredSize(t *testing.T) {
	site, conf := newSite(t, func(w http.ResponseWriter, _ *http.Request) {
		w.Write([]byte(pngMagic))
		w.(http.Flusher).Flush()
		w.Write(make([]byte, 64))
	})

	if _, err := NewFetcher(conf, 32).Fetch(t.Context(), site.URL); !errors.Is(err, ErrTooLarge) {
		t.Fatalf("err = %v, want ErrTooLarge", err)
	}
	image, err := NewFetcher(conf, 72).Fetch(t.Context(), site.URL)
	if err != nil || len(image.Data) != 72 {
		t.Fatalf("Fetch at the limit = %v, %v", image, err)
	}
}

func TestFetchStopsRedirectLoop(t *testing.T) {
	requests := 0
	site, conf := newSite(t, func(w http.ResponseWriter, r *http.Request) {
		requests++
		http.Redirect(w, r, "/again", http.StatusFound)
	})

	if _, err := NewFetcher(conf, 1).Fetch(t.Context(), site.URL); !errors.Is(err, ErrRefused) {
		t.Fatalf("err = %v, want ErrRefused", err)
	}
	if requests != maxRedirects+1 {
		t.Errorf("site saw %d requests, want %d", requests, maxRedirects+1)
	}
}

func TestFetchRejectsOtherSchemes(t *testing.T) {
	site, conf := newSite(t, func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Location", "file:///etc/passwd")
		w.WriteHeader(http.StatusFound)
	})

	for _, target := range []string{site.URL, "ftp://example.com/a.png", "file:///a.png", "/a.png", "http://"} {
		if _, err := NewFetcher(conf, 1).Fetch(t.Context(), target); !errors.Is(err, ErrInvalidURL) {
			t.Errorf("%s: err = %v, want ErrInvalidURL", target, err)
		}
	}
}

func TestFetchReportsClosedPort(t *testing.T) {
	site, conf := newSite(t, func(http.ResponseWriter, *http.Request) {})
	site.Close()
	if _, err := NewFetcher(conf, 1).Fetch(t.Context(), site.URL); !errors.Is(err, ErrUnreachable) {
		t.Fatalf("err = %v, want ErrUnreachable", err)
	}
}
