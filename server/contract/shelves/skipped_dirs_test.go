package shelves_test

import (
	"net/http"
	"os"
	"path/filepath"
	"strings"
	"testing"

	"github.com/voilelab/plainshelf/server/contract/apitest"
)

type skippedDirsResponse struct {
	Available   bool  `json:"available"`
	ScannedAt   int64 `json:"scanned_at"`
	SkippedDirs []struct {
		Folder []string `json:"folder"`
		Rule   string   `json:"rule"`
		Reason string   `json:"reason"`
		Books  *int     `json:"books"`
	} `json:"skipped_dirs"`
}

func plantSkippedBook(t *testing.T, env *apitest.Env, folder, id string) {
	t.Helper()

	dir := filepath.Join(env.LibRoot, "books", filepath.FromSlash(folder), id+".bookpkg")
	if err := os.MkdirAll(dir, 0o755); err != nil {
		t.Fatalf("mkdir %s: %v", dir, err)
	}
	meta := `{"id":"` + id + `","title":"` + id + `"}`
	if err := os.WriteFile(filepath.Join(dir, "book.json"), []byte(meta), 0o644); err != nil {
		t.Fatalf("write book.json: %v", err)
	}
}

func skippedByFolder(t *testing.T, env *apitest.Env) (skippedDirsResponse, map[string]int) {
	t.Helper()

	resp := apitest.GetJSON[skippedDirsResponse](t, env, apitest.ShelfURL("skipped-dirs"))
	books := map[string]int{}
	for _, dir := range resp.SkippedDirs {
		count := -1
		if dir.Books != nil {
			count = *dir.Books
		}
		books[strings.Join(dir.Folder, "/")] = count
	}
	return resp, books
}

func TestAPISkippedDirsContract(t *testing.T) {
	env := apitest.New(t)
	kept := apitest.ImportTextBook(t, env, "Kept", "Fiction", "kept.txt", "body")
	plantSkippedBook(t, env, "#recycle", "recycled-0001")
	plantSkippedBook(t, env, "Fiction/@eaDir/deep", "sidecar-0002")
	if err := os.MkdirAll(filepath.Join(env.LibRoot, "books", ".git", "objects"), 0o755); err != nil {
		t.Fatal(err)
	}
	apitest.AssertStatus(t, env.Post(apitest.ScansURL(), nil), http.StatusOK)

	resp, books := skippedByFolder(t, env)
	if !resp.Available || resp.ScannedAt == 0 {
		t.Fatalf("response = %+v, want a report from the last scan", resp)
	}
	want := map[string]int{"#recycle": 1, "Fiction/@eaDir": 1, ".git": 0}
	if len(books) != len(want) {
		t.Errorf("skipped = %v, want %v", books, want)
	}
	for folder, n := range want {
		if got, ok := books[folder]; !ok || got != n {
			t.Errorf("%s books = %d (reported %v), want %d", folder, got, ok, n)
		}
	}
	for _, dir := range resp.SkippedDirs {
		wantRule := "default"
		if dir.Folder[len(dir.Folder)-1] == ".git" {
			wantRule = "hidden"
		}
		if dir.Rule != wantRule || dir.Reason == "" {
			t.Errorf("%v rule %q reason %q, want rule %q with a reason", dir.Folder, dir.Rule, dir.Reason, wantRule)
		}
	}

	apitest.AssertBookIDs(t, apitest.ListedBookIDs(t, env), kept.Meta.ID)
}

func TestAPISkippedDirsHideNSFWFolders(t *testing.T) {
	s := apitest.NewNSFWShelf(t)
	plantSkippedBook(t, s.Env, apitest.NSFWMarkedFolder+"/@eaDir", "hidden-0001")
	plantSkippedBook(t, s.Env, "#recycle", "recycled-0002")
	apitest.AssertStatus(t, s.Env.Post(apitest.ScansURL(), nil), http.StatusOK)

	_, books := skippedByFolder(t, s.Env)
	if _, ok := books[apitest.NSFWMarkedFolder+"/@eaDir"]; ok {
		t.Errorf("skipped = %v, want the directory under a hidden folder left out", books)
	}
	if books["#recycle"] != 1 {
		t.Errorf("skipped = %v, want #recycle with one book", books)
	}

	apitest.SetShowNSFW(t, s.Env, true)
	if _, books = skippedByFolder(t, s.Env); books[apitest.NSFWMarkedFolder+"/@eaDir"] != 1 {
		t.Errorf("skipped with adult content shown = %v, want the directory reported", books)
	}
}

func TestAPISkippedDirsCleanShelf(t *testing.T) {
	env := apitest.New(t)

	resp, books := skippedByFolder(t, env)
	if !resp.Available || len(books) != 0 || resp.SkippedDirs == nil {
		t.Fatalf("response = %+v, want an available, empty list", resp)
	}
}

func TestAPISkippedDirsWholeShelfSkipped(t *testing.T) {
	env := apitest.New(t)
	apitest.ImportTextBook(t, env, "Kept", "Fiction", "kept.txt", "body")
	rec := putIgnoredDirs(env, `[{"name":"books"}]`, "")
	apitest.AssertStatus(t, rec, http.StatusOK)
	apitest.ListedBookIDs(t, env)

	resp, books := skippedByFolder(t, env)
	if got, ok := books[""]; !resp.Available || !ok || got != 1 {
		t.Fatalf("skipped = %v, want the shelf root reported with its one book", books)
	}
}
