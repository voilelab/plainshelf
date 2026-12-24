package crosscut_test

import (
	"io/fs"
	"net/http"
	"regexp"
	"testing"

	"github.com/voilelab/plainshelf/frontend"
	"github.com/voilelab/plainshelf/server/contract/apitest"
)

const immutableCacheControl = "public, max-age=31536000, immutable"

var (
	entryScriptRE = regexp.MustCompile(`src="(/assets/[^"]+\.js)"`)
	hashedNameRE  = regexp.MustCompile(`-[A-Za-z0-9_-]{8}\.[a-z0-9]+$`)
)

func TestSPACacheControl(t *testing.T) {
	env := apitest.New(t)

	entry := entryScriptRE.FindStringSubmatch(env.Get("/").Body.String())
	if entry == nil {
		t.Fatal("index.html loads no script from /assets/")
	}

	cases := []struct {
		name   string
		url    string
		status int
		want   string
	}{
		{"index", "/", http.StatusOK, "no-store"},
		{"app route", "/settings", http.StatusOK, "no-store"},
		{"index by file name", "/index.html", http.StatusMovedPermanently, "no-cache"},
		{"hashed asset", entry[1], http.StatusOK, immutableCacheControl},
		{"missing hashed asset", "/assets/missing-abcd1234.js", http.StatusNotFound, ""},
		{"favicon", "/favicon.ico", http.StatusOK, "no-cache"},
		{"manifest", "/manifest.json", http.StatusOK, "no-cache"},
		{"touch icon", "/apple-touch-icon.png", http.StatusOK, "no-cache"},
		{"app icon", "/icon-192.png", http.StatusOK, "no-cache"},
		{"license notice", "/licenses/third-party.txt", http.StatusOK, "no-cache"},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			rec := env.Get(tc.url)
			apitest.AssertStatus(t, rec, tc.status)
			if got := rec.Header().Get("Cache-Control"); got != tc.want {
				t.Errorf("GET %s: Cache-Control = %q, want %q", tc.url, got, tc.want)
			}
		})
	}
}

func TestImmutableAssetsAreHashed(t *testing.T) {
	err := fs.WalkDir(frontend.WebFS, "assets", func(name string, entry fs.DirEntry, err error) error {
		if err != nil {
			return err
		}
		if !entry.IsDir() && !hashedNameRE.MatchString(name) {
			t.Errorf("%s is served as immutable but its name carries no content hash", name)
		}
		return nil
	})
	if err != nil {
		t.Fatal(err)
	}
}
