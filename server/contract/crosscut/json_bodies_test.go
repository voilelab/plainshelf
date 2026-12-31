package crosscut_test

import (
	"encoding/json/v2"
	"net/http"
	"strings"
	"testing"

	"github.com/voilelab/plainshelf/server/contract/apitest"
)

const maxJSONBody = 2 << 20

func TestAPIUnknownJSONFieldRefused(t *testing.T) {
	env := apitest.New(t)
	apitest.ImportTextBook(t, env, "Dune", "Fiction", "dune.txt", "body")

	for _, tc := range []struct {
		name, method, url, body, field string
	}{
		{"create book", http.MethodPost, apitest.BooksURL(), `{"title":"New","colour":"red"}`, "colour"},
		{"rename folder", http.MethodPatch, apitest.ShelfURL("folders", "Fiction"), `{"name":"Novels","colour":"red"}`, "colour"},
		{"move folder", http.MethodPost, apitest.ShelfURL("folder-moves"), `{"folder":["Fiction"],"target_folder":["Read"],"colour":"red"}`, "colour"},
		{"set folder meta", http.MethodPut, apitest.ShelfURL("folder-meta", "Fiction"), `{"icon":"","version":"","colour":"red"}`, "colour"},
		{"set ignored dirs", http.MethodPut, apitest.ShelfURL("ignored-dirs"), `{"ignored_dirs":null,"version":"","colour":"red"}`, "colour"},
	} {
		t.Run(tc.name, func(t *testing.T) {
			rec := env.Request(tc.method, tc.url, strings.NewReader(tc.body))
			apitest.AssertStatus(t, rec, http.StatusBadRequest)
			if want := `invalid JSON at "` + tc.field + `"`; strings.TrimSpace(rec.Body.String()) != want {
				t.Errorf("body = %q, want %q", rec.Body.String(), want)
			}
		})
	}

	rec := env.Put(apitest.ShelfURL("ignored-dirs"), strings.NewReader(`{"ignored_dirs":[{"name":"x","colour":"red"}],"version":""}`))
	apitest.AssertStatus(t, rec, http.StatusBadRequest)

	folders := apitest.GetJSON[[][]string](t, env, apitest.ShelfURL("folders"))
	if books := apitest.ListedBookIDs(t, env); len(books) != 1 || len(folders) != 2 {
		t.Errorf("refused requests left books %v and folders %v, want one book, the root and Fiction", books, folders)
	}
}

func TestAPIOversizedJSONBodyRefused(t *testing.T) {
	env := apitest.New(t, apitest.WithSecondShelf(t.TempDir()))
	bookID := apitest.ImportTextBook(t, env, "Dune", "Fiction", "dune.txt", "body").Meta.ID
	filler := strings.Repeat("x", maxJSONBody)

	for _, tc := range []struct {
		name, method, url, body string
	}{
		{"create book", http.MethodPost, apitest.BooksURL(), `{"title":"` + filler + `"}`},
		{"update book", http.MethodPatch, apitest.BookURL(bookID), `{"comment":"` + filler + `"}`},
		{"copy book", http.MethodPost, apitest.BookCopiesURL(bookID), `{"folder":["` + filler + `"]}`},
		{"transfer book", http.MethodPost, apitest.BookTransfersURL(bookID), `{"mode":"` + filler + `"}`},
		{"book batch", http.MethodPost, apitest.BookBatchURL(), `{"operation":"` + filler + `"}`},
		{"transfer folder", http.MethodPost, apitest.FolderTransfersURL(), `{"mode":"` + filler + `"}`},
		{"rename folder", http.MethodPatch, apitest.ShelfURL("folders", "Fiction"), `{"name":"` + filler + `"}`},
		{"move folder", http.MethodPost, apitest.ShelfURL("folder-moves"), `{"folder":["` + filler + `"]}`},
		{"set folder meta", http.MethodPut, apitest.ShelfURL("folder-meta", "Fiction"), `{"icon":"` + filler + `"}`},
		{"set ignored dirs", http.MethodPut, apitest.ShelfURL("ignored-dirs"), `{"version":"` + filler + `"}`},
		{"set a boolean setting", http.MethodPost, apitest.SettingURL("show_nsfw"), filler + "x"},
		{"set a JSON setting", http.MethodPost, apitest.SettingURL("epub_import_strategy"), `{"preset":"` + filler + `"}`},
	} {
		t.Run(tc.name, func(t *testing.T) {
			rec := env.Request(tc.method, tc.url, strings.NewReader(tc.body))
			apitest.AssertStatus(t, rec, http.StatusRequestEntityTooLarge)
			if got, want := strings.TrimSpace(rec.Body.String()), "request body too large (max 2 MB)"; got != want {
				t.Errorf("body = %q, want %q", got, want)
			}
		})
	}
}

func TestAPIJSONSourceKeepsTextLimit(t *testing.T) {
	env := apitest.New(t)
	bookID := apitest.ImportTextBook(t, env, "Dune", "", "dune.txt", "body").Meta.ID

	body, err := json.Marshal(map[string]string{"content": strings.Repeat("x", maxJSONBody+1)})
	if err != nil {
		t.Fatal(err)
	}
	rec := env.RequestTyped(http.MethodPost, apitest.BookURL(bookID, "sources"), "application/json", strings.NewReader(string(body)))
	apitest.AssertStatus(t, rec, http.StatusOK)
}
