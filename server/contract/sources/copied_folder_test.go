package sources_test

import (
	"net/http"
	"os"
	"path/filepath"
	"strings"
	"testing"

	"github.com/voilelab/plainshelf/internal/testutil"
	"github.com/voilelab/plainshelf/server/contract/apitest"
	"github.com/voilelab/plainshelf/shelf"
)

func TestAPICopiedSourceFolderWrites(t *testing.T) {
	for name, write := range map[string]func(env *apitest.Env, bookID string) int{
		"content": func(env *apitest.Env, bookID string) int {
			return env.Patch(apitest.SourceURL(bookID, "copied", "content"), strings.NewReader("edited")).Code
		},
		"comment": func(env *apitest.Env, bookID string) int {
			return env.Request(http.MethodDelete, apitest.SourceURL(bookID, "copied", "comment"), nil).Code
		},
		"asset": func(env *apitest.Env, bookID string) int {
			return env.Request(http.MethodPut, apitest.SourceURL(bookID, "copied", "assets/a.png"), strings.NewReader("\x89PNG\r\n\x1a\n")).Code
		},
	} {
		for _, storedID := range []string{"of the first source", "missing"} {
			t.Run(name+", ID "+storedID, func(t *testing.T) {
				env := apitest.New(t)
				bookID := apitest.ImportTextBook(t, env, "Copied", "", "copied.txt", "first text").Meta.ID
				firstID := env.CurrentSourceID(t, bookID)
				sources := filepath.Join(filepath.Dir(env.BookMetaPath(t, bookID)), shelf.SourcesFolder)
				first, copied := filepath.Join(sources, firstID), filepath.Join(sources, "copied")
				if err := os.CopyFS(copied, os.DirFS(first)); err != nil {
					t.Fatal(err)
				}
				if storedID == "missing" {
					metaPath := filepath.Join(copied, shelf.SourceMetaFile)
					meta, err := os.ReadFile(metaPath)
					if err != nil {
						t.Fatal(err)
					}
					if err := os.WriteFile(metaPath, []byte(strings.Replace(string(meta), firstID, "", 1)), 0o600); err != nil {
						t.Fatal(err)
					}
				}
				firstBefore, copiedBefore := testutil.TreeSnapshot(t, first), testutil.TreeSnapshot(t, copied)

				if code := write(env, bookID); code != http.StatusNoContent {
					t.Fatalf("status = %d, want 204", code)
				}
				if diff := testutil.SnapshotDiff(firstBefore, testutil.TreeSnapshot(t, first)); diff != "" {
					t.Errorf("the write to the copy changed the first source: %s", diff)
				}
				if testutil.SnapshotDiff(copiedBefore, testutil.TreeSnapshot(t, copied)) == "" {
					t.Error("the write did not reach the copy")
				}
			})
		}
	}
}
