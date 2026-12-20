package lanshare

import (
	"encoding/json/v2"
	"errors"
	"io"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
)

func TestPairURL(t *testing.T) {
	for in, want := range map[string]string{
		"192.168.1.20":                   "http://192.168.1.20:20001/pair",
		" 192.168.1.20:3000 ":            "http://192.168.1.20:3000/pair",
		"http://192.168.1.20:20001/dav/": "http://192.168.1.20:20001/pair",
		"http://[fd00::1]:20001/dav/a/":  "http://[fd00::1]:20001/pair",
	} {
		got, err := PairURL(in)
		if err != nil || got != want {
			t.Errorf("PairURL(%q) = %q, %v; want %q", in, got, err, want)
		}
	}
	for _, in := range []string{"", "desk.local", "https://192.168.1.20/", "http://u:p@192.168.1.20/", "ftp://192.168.1.20/"} {
		if got, err := PairURL(in); err == nil {
			t.Errorf("PairURL(%q) = %q, want an error", in, got)
		}
	}
}

func TestNormalizePairCode(t *testing.T) {
	for in, want := range map[string]string{"123456": "123456", " 123 456 ": "123456", "123-456": "123456"} {
		if got, err := NormalizePairCode(in); err != nil || got != want {
			t.Errorf("NormalizePairCode(%q) = %q, %v", in, got, err)
		}
	}
	for _, in := range []string{"", "12345", "1234567", "12345a", "١٢٣٤٥٦"} {
		if _, err := NormalizePairCode(in); !errors.Is(err, ErrPairCodeFormat) {
			t.Errorf("NormalizePairCode(%q) error = %v, want ErrPairCodeFormat", in, err)
		}
	}
}

func pairServer(t *testing.T, status int, body string) (string, *http.Request, *[]byte) {
	t.Helper()
	var seen http.Request
	var sent []byte
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		seen = *r
		sent, _ = io.ReadAll(r.Body)
		w.WriteHeader(status)
		_, _ = io.WriteString(w, body)
	}))
	t.Cleanup(srv.Close)
	return srv.URL, &seen, &sent
}

func TestPairSendsCodeInBodyOnly(t *testing.T) {
	addr, seen, sent := pairServer(t, http.StatusOK,
		`{"v":1,"url":"http://192.168.1.20:20001/dav/","token":"tok","shelves":[{"id":"a","name":"A","url":"http://192.168.1.20:20001/dav/a/"}]}`)
	p, err := Pair(t.Context(), addr, "123 456")
	if err != nil {
		t.Fatal(err)
	}
	if p.Token != "tok" || len(p.Shelves) != 1 {
		t.Fatalf("payload = %+v", p)
	}
	if seen.Method != http.MethodPost || seen.URL.Path != PairPath || seen.URL.RawQuery != "" || seen.Header.Get("Origin") != "" {
		t.Fatalf("request = %s %s, Origin %q", seen.Method, seen.URL, seen.Header.Get("Origin"))
	}
	var req struct {
		Code string `json:"code"`
	}
	if err := json.Unmarshal(*sent, &req); err != nil || req.Code != "123456" {
		t.Fatalf("body = %q (%v), want the normalized code", *sent, err)
	}
}

func TestPairMapsRefusals(t *testing.T) {
	for status, want := range map[int]error{http.StatusForbidden: ErrPairWrongCode, http.StatusNotFound: ErrPairNotWaiting} {
		addr, _, _ := pairServer(t, status, "")
		_, err := Pair(t.Context(), addr, "654321")
		if !errors.Is(err, want) {
			t.Errorf("HTTP %d: error = %v, want %v", status, err, want)
		}
		if err != nil && strings.Contains(err.Error(), "654321") {
			t.Errorf("HTTP %d: error %q contains the code", status, err)
		}
	}
	addr, _, _ := pairServer(t, http.StatusOK, `{"v":2}`)
	if _, err := Pair(t.Context(), addr, "654321"); err == nil || strings.Contains(err.Error(), "654321") {
		t.Errorf("bad payload error = %v", err)
	}
}

func TestPairUnreachableHidesCode(t *testing.T) {
	srv := httptest.NewServer(http.NotFoundHandler())
	addr := srv.URL
	srv.Close()
	_, err := Pair(t.Context(), addr, "654321")
	if !errors.Is(err, ErrPairUnreachable) {
		t.Fatalf("error = %v, want ErrPairUnreachable", err)
	}
}
