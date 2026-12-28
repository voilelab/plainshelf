package mobile

import (
	"encoding/json/v2"
	"net/http"
	"net/http/httptest"
	"net/http/httputil"
	"net/url"
	"strings"
	"testing"

	"github.com/voilelab/plainshelf/server"
	"github.com/voilelab/plainshelf/shelf"
)

func serveAtNewAddress(t *testing.T, shareURL string) string {
	t.Helper()
	target, err := url.Parse(shareURL)
	if err != nil {
		t.Fatal(err)
	}
	srv := httptest.NewServer(&httputil.ReverseProxy{Rewrite: func(r *httputil.ProxyRequest) {
		r.Out.URL.Scheme, r.Out.URL.Host = target.Scheme, target.Host
	}})
	t.Cleanup(srv.Close)
	return srv.URL + target.Path
}

func openShareT(t *testing.T, shareURL, entryID string) {
	t.Helper()
	if err := OpenSourceShelf("dav", "LAN", shelf.SourcePlainShelf, shareURL, "", entryID, false); err != nil {
		t.Fatalf("OpenSourceShelf: %v", err)
	}
	waitReady(t)
}

func onlyBookID(t *testing.T) string {
	t.Helper()
	rt, err := running()
	if err != nil {
		t.Fatal(err)
	}
	s, _ := rt.app.ShelfManager().GetShelf("dav")
	books, err := s.ListBooks()
	if err != nil || len(books) != 1 {
		t.Fatalf("ListBooks = %v, %v", books, err)
	}
	return books[0].ID()
}

func downloadOnlyBook(t *testing.T) string {
	t.Helper()
	id := onlyBookID(t)
	if res := handle(t, http.MethodPut, "/api/shelves/dav/books/"+id+"/download", ""); res.Status != http.StatusOK {
		t.Fatalf("download: %d %s", res.Status, res.Body)
	}
	return id
}

func assertDownloaded(t *testing.T, bookID string, want bool) {
	t.Helper()
	res := handle(t, http.MethodGet, "/api/shelves/dav/downloads", "")
	if got := strings.Contains(string(res.Body), bookID); got != want {
		t.Errorf("downloads hold the book = %v, want %v: %s", got, want, res.Body)
	}
}

func TestMoveShareOfflineFollowsEntry(t *testing.T) {
	oldURL, token := serveDAVShelf(t)
	newURL := serveAtNewAddress(t, oldURL)
	setSecretsT(t, mapSecrets{"entry-1": token, "entry-2": token})
	dataDir := t.TempDir()
	startT(t, dataDir)
	openShareT(t, oldURL, "entry-1")
	id := downloadOnlyBook(t)

	if err := MoveShareOffline(oldURL, newURL, `["entry-1","entry-2"]`); err != nil {
		t.Fatalf("MoveShareOffline: %v", err)
	}
	oldScope, _ := SourceShelfOfflineScope(shelf.SourcePlainShelf, oldURL, "")
	assertOfflineScope(t, dataDir, oldScope, false)

	openShareT(t, newURL, "entry-2")
	assertDownloaded(t, id, true)
}

func TestInterruptedMoveReturnsDownloads(t *testing.T) {
	oldURL, token := serveDAVShelf(t)
	newURL := serveAtNewAddress(t, oldURL)
	setSecretsT(t, mapSecrets{"entry-1": token})
	dataDir := t.TempDir()
	startT(t, dataDir)
	openShareT(t, oldURL, "entry-1")
	id := downloadOnlyBook(t)
	if err := MoveShareOffline(oldURL, newURL, `["entry-1"]`); err != nil {
		t.Fatalf("MoveShareOffline: %v", err)
	}
	if err := Stop(); err != nil {
		t.Fatal(err)
	}
	startT(t, dataDir)

	openShareT(t, oldURL, "entry-1")
	assertDownloaded(t, id, true)
}

func TestMoveShareOfflineOccupied(t *testing.T) {
	oldURL, oldToken := serveDAVShelf(t)
	newURL, newToken := serveDAVShelf(t)
	setSecretsT(t, mapSecrets{"entry-1": oldToken, "entry-2": newToken})
	startT(t, t.TempDir())
	openShareT(t, newURL, "entry-2")
	kept := downloadOnlyBook(t)
	openShareT(t, oldURL, "entry-1")
	id := downloadOnlyBook(t)

	err := MoveShareOffline(oldURL, newURL, `["entry-1"]`)
	if err == nil || !strings.Contains(err.Error(), "downloaded books are already kept for the new address") {
		t.Fatalf("MoveShareOffline = %v", err)
	}
	waitReady(t)
	assertDownloaded(t, id, true)
	openShareT(t, newURL, "entry-2")
	assertDownloaded(t, kept, true)
	assertDownloaded(t, id, false)
}

type unreadableSecrets struct{ t *testing.T }

func (s unreadableSecrets) Secret(entryID string) (string, error) {
	s.t.Errorf("the saved token of %q was read", entryID)
	return "", nil
}

func TestCompareShareBooks(t *testing.T) {
	oldURL, token := serveDAVShelf(t)
	sameShelf := serveAtNewAddress(t, oldURL)
	otherShelf, otherToken := serveDAVShelf(t)
	setSecretsT(t, mapSecrets{"entry-1": token})
	startT(t, t.TempDir())
	openShareT(t, oldURL, "entry-1")
	if err := CloseVirtualShelf("dav"); err != nil {
		t.Fatal(err)
	}
	SetSecretStore(unreadableSecrets{t})

	for name, tc := range map[string]struct {
		savedURL, newURL, token string
		want                    server.SourceComparison
	}{
		"same shelf":    {oldURL, sameShelf, token, server.SourceComparison{SourceCheck: server.SourceCheck{Books: 1}, Saved: 1, Shared: 1}},
		"another shelf": {oldURL, otherShelf, otherToken, server.SourceComparison{SourceCheck: server.SourceCheck{Books: 1}, Saved: 1}},
		"never opened":  {otherShelf, sameShelf, token, server.SourceComparison{SourceCheck: server.SourceCheck{Books: 1}}},
		"wrong token":   {oldURL, sameShelf, "wrong", server.SourceComparison{SourceCheck: server.SourceCheck{Code: server.SourceCheckUnauthorized}, Saved: 1}},
	} {
		t.Run(name, func(t *testing.T) {
			out, err := CompareShareBooks("entry-1", tc.savedURL, tc.newURL, tc.token)
			if err != nil {
				t.Fatalf("CompareShareBooks: %v", err)
			}
			var got server.SourceComparison
			if err := json.Unmarshal([]byte(out), &got); err != nil {
				t.Fatal(err)
			}
			if got != tc.want {
				t.Errorf("comparison = %s, want %+v", out, tc.want)
			}
			if !strings.Contains(out, `"shared"`) || !strings.Contains(out, `"books"`) {
				t.Errorf("comparison lacks a count: %s", out)
			}
		})
	}
}
