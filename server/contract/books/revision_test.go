package books_test

import (
	"bytes"
	"net/http"
	"os"
	"strconv"
	"strings"
	"testing"

	"github.com/voilelab/plainshelf/server"
	"github.com/voilelab/plainshelf/server/contract/apitest"
)

const bookMetaConflictMessage = "the book's details changed since they were read; reload them and try again"

func getBook(t *testing.T, env *apitest.Env, bookID string) server.Book {
	t.Helper()

	rec := env.Get(apitest.BookURL(bookID))
	apitest.AssertStatus(t, rec, http.StatusOK)
	return apitest.DecodeJSON[server.Book](t, rec)
}

func TestAPIUpdateBookSameRevisionTwice409(t *testing.T) {
	env := apitest.New(t)
	created := apitest.ImportTextBook(t, env, "Shared", "shelved", "shared.txt", "body")
	bookID := created.Meta.ID

	opened := getBook(t, env, bookID)
	if opened.Revision == "" {
		t.Fatal("GET book returned no revision")
	}

	saved := patchBookOK(t, env, bookID, `{"authors":["From Tab C"],"revision":`+strconv.Quote(opened.Revision)+`}`)
	if saved.Revision == "" || saved.Revision == opened.Revision {
		t.Fatalf("revision after save = %q, want a new one (was %q)", saved.Revision, opened.Revision)
	}
	if reread := getBook(t, env, bookID); reread.Revision != saved.Revision {
		t.Fatalf("GET revision %q, PATCH answered %q", reread.Revision, saved.Revision)
	}

	metaPath := env.BookMetaPath(t, bookID)
	before, err := os.ReadFile(metaPath)
	if err != nil {
		t.Fatal(err)
	}

	rec := apitest.PatchBook(t, env, bookID,
		`{"title":"From Tab A","authors":["Stale"],"folder":["moved"],"revision":`+strconv.Quote(opened.Revision)+`}`,
		http.StatusConflict)
	apitest.AssertErrorEnvelope(t, rec, http.StatusConflict, "BOOK_META_CONFLICT", bookMetaConflictMessage)

	after, err := os.ReadFile(env.BookMetaPath(t, bookID))
	if err != nil {
		t.Fatal(err)
	}
	if !bytes.Equal(before, after) {
		t.Fatalf("book.json was rewritten by a rejected save:\nbefore %s\nafter  %s", before, after)
	}
	current := getBook(t, env, bookID)
	if strings.Join(current.Folder, "/") != "shelved" {
		t.Fatalf("folder = %v, a rejected save must not move the book", current.Folder)
	}
	if current.Meta.Authors[0] != "From Tab C" {
		t.Fatalf("authors = %v, want the other tab's save kept", current.Meta.Authors)
	}

	patchBookOK(t, env, bookID, `{"title":"From Tab A","revision":`+strconv.Quote(current.Revision)+`}`)
}

func TestAPIUpdateBookWithoutRevision(t *testing.T) {
	env := apitest.New(t)
	created := apitest.ImportTextBook(t, env, "Legacy", "shelved", "legacy.txt", "body")
	bookID := created.Meta.ID

	patchBookOK(t, env, bookID, `{"authors":["First"]}`)
	updated := patchBookOK(t, env, bookID, `{"title":"Second"}`)
	if updated.Meta.Title != "Second" || updated.Meta.Authors[0] != "First" {
		t.Fatalf("meta = %#v, want both unconditional saves applied", updated.Meta)
	}
}

func TestAPIUpdateBookEmptyRevision409(t *testing.T) {
	env := apitest.New(t)
	created := apitest.ImportTextBook(t, env, "Empty", "shelved", "empty.txt", "body")

	rec := apitest.PatchBook(t, env, created.Meta.ID, `{"title":"x","revision":""}`, http.StatusConflict)
	apitest.AssertErrorEnvelope(t, rec, http.StatusConflict, "BOOK_META_CONFLICT", bookMetaConflictMessage)
}

func TestAPIUpdateBookFolderAndRevision(t *testing.T) {
	env := apitest.New(t)
	created := apitest.ImportTextBook(t, env, "Mover", "shelved", "mover.txt", "body")
	bookID := created.Meta.ID

	opened := getBook(t, env, bookID)
	saved := patchBookOK(t, env, bookID,
		`{"title":"Moved","folder":["moved"],"revision":`+strconv.Quote(opened.Revision)+`}`)
	if saved.Meta.Title != "Moved" || strings.Join(saved.Folder, "/") != "moved" {
		t.Fatalf("PATCH answered %q in %v, want the edit and the move", saved.Meta.Title, saved.Folder)
	}
	if reread := getBook(t, env, bookID); reread.Revision != saved.Revision || strings.Join(reread.Folder, "/") != "moved" {
		t.Fatalf("GET = %q in %v, PATCH answered %q", reread.Revision, reread.Folder, saved.Revision)
	}
}

func TestAPIUpdateBookFolderInvalidUnmoved(t *testing.T) {
	env := apitest.New(t)
	created := apitest.ImportTextBook(t, env, "Stay", "shelved", "stay.txt", "body")
	bookID := created.Meta.ID
	before, err := os.ReadFile(env.BookMetaPath(t, bookID))
	if err != nil {
		t.Fatal(err)
	}

	apitest.PatchBook(t, env, bookID, `{"language":"not a tag!","folder":["moved"]}`, http.StatusBadRequest)

	after, err := os.ReadFile(env.BookMetaPath(t, bookID))
	if err != nil {
		t.Fatal(err)
	}
	if !bytes.Equal(before, after) {
		t.Fatalf("book.json was rewritten by a rejected save:\nbefore %s\nafter  %s", before, after)
	}
	if current := getBook(t, env, bookID); strings.Join(current.Folder, "/") != "shelved" {
		t.Fatalf("folder = %v, a rejected save must not move the book", current.Folder)
	}
}
