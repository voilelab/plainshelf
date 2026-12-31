package shelves_test

import (
	"net/http"
	"os"
	"path/filepath"
	"testing"

	"github.com/voilelab/plainshelf/server"
	"github.com/voilelab/plainshelf/server/contract/apitest"
	"github.com/voilelab/plainshelf/shelf"
)

func editVirtualSource(t *testing.T, libRoot string, edit func(*shelf.Shelf) error) {
	t.Helper()

	s, err := shelf.NewShelf(&shelf.ShelfConf{LibRoot: libRoot, LockMode: "none", BookCacheWriterID: "apitest-source"})
	if err != nil {
		t.Fatalf("NewShelf: %v", err)
	}
	defer s.Close()
	if err := s.WaitReady(t.Context()); err != nil {
		t.Fatalf("WaitReady: %v", err)
	}
	if err := edit(s); err != nil {
		t.Fatalf("edit the source shelf: %v", err)
	}
	if _, err := s.ExportBookCache(); err != nil {
		t.Fatalf("ExportBookCache: %v", err)
	}
}

func setSourceNSFW(bookID string, nsfw bool) func(*shelf.Shelf) error {
	return func(s *shelf.Shelf) error {
		_, _, err := s.EditBookMeta(bookID, nil, func(meta *shelf.BookMeta) { meta.NSFW = nsfw })
		return err
	}
}

func rescanVirtualShelf(t *testing.T, env *apitest.Env) {
	t.Helper()
	apitest.AssertStatus(t, env.Post(apitest.ShelfIDURL(apitest.VirtualShelfID, "scans"), nil), http.StatusOK)
}

func assertDownloads(t *testing.T, env *apitest.Env, want ...string) {
	t.Helper()

	list := apitest.GetJSON[server.DownloadsResponse](t, env, apitest.DownloadsURL())
	var ids []string
	var total int64
	for _, entry := range list.Books {
		ids = append(ids, entry.Book.Meta.ID)
		total += entry.SizeBytes
	}
	apitest.AssertBookIDs(t, ids, want...)
	if list.TotalBytes != total {
		t.Errorf("total_bytes = %d, want %d, the sum of the listed copies", list.TotalBytes, total)
	}
}

func TestAPINSFWDownloadsHidden(t *testing.T) {
	env := apitest.New(t)
	libRoot, ids := apitest.SeedVirtualSource(t, "Visible", "BookHidden", "FolderHidden")
	visible, bookHidden, folderHidden := ids["Visible"], ids["BookHidden"], ids["FolderHidden"]

	editVirtualSource(t, libRoot, setSourceNSFW(bookHidden, true))
	editVirtualSource(t, libRoot, func(s *shelf.Shelf) error {
		_, err := s.MoveBook(folderHidden, shelf.FolderPath{"Adult"})
		return err
	})
	shelfJSON := `{"schema_version":1,"content":{"nsfw_folders":[{"path":"Adult"}]}}`
	if err := os.WriteFile(filepath.Join(libRoot, "shelf.json"), []byte(shelfJSON), 0o644); err != nil {
		t.Fatalf("write shelf.json: %v", err)
	}
	env.AddVirtualShelf(t, libRoot)

	for _, bookID := range []string{bookHidden, folderHidden, "no_such_book"} {
		rec := env.Put(apitest.BookDownloadURL(bookID), nil)
		apitest.AssertErrorEnvelope(t, rec, http.StatusNotFound, "BOOK_NOT_FOUND", "book not found")
	}

	apitest.SetShowNSFW(t, env, true)
	assertDownloads(t, env)
	for _, bookID := range ids {
		apitest.AssertStatus(t, env.Put(apitest.BookDownloadURL(bookID), nil), http.StatusOK)
	}
	assertDownloads(t, env, visible, bookHidden, folderHidden)

	apitest.SetShowNSFW(t, env, false)
	assertDownloads(t, env, visible)

	apitest.SetShowNSFW(t, env, true)
	assertDownloads(t, env, visible, bookHidden, folderHidden)
}

func TestAPINSFWDownloadsFollowSource(t *testing.T) {
	env := apitest.New(t)
	libRoot, ids := apitest.SeedVirtualSource(t, "Dune")
	dune := ids["Dune"]
	env.AddVirtualShelf(t, libRoot)
	apitest.AssertStatus(t, env.Put(apitest.BookDownloadURL(dune), nil), http.StatusOK)
	assertDownloads(t, env, dune)

	editVirtualSource(t, libRoot, setSourceNSFW(dune, true))
	rescanVirtualShelf(t, env)
	assertDownloads(t, env)

	apitest.SetShowNSFW(t, env, true)
	apitest.AssertStatus(t, env.Put(apitest.BookDownloadURL(dune), nil), http.StatusOK)
	apitest.SetShowNSFW(t, env, false)

	editVirtualSource(t, libRoot, setSourceNSFW(dune, false))
	rescanVirtualShelf(t, env)
	assertDownloads(t, env, dune)
}

func TestAPINSFWDownloadHiddenOnceDelisted(t *testing.T) {
	env := apitest.New(t)
	libRoot, ids := apitest.SeedVirtualSource(t, "Marked", "Plain")
	editVirtualSource(t, libRoot, setSourceNSFW(ids["Marked"], true))
	env.AddVirtualShelf(t, libRoot)

	apitest.SetShowNSFW(t, env, true)
	for _, bookID := range ids {
		apitest.AssertStatus(t, env.Put(apitest.BookDownloadURL(bookID), nil), http.StatusOK)
	}
	editVirtualSource(t, libRoot, func(s *shelf.Shelf) error {
		for _, bookID := range ids {
			if err := s.DeleteBook(bookID); err != nil {
				return err
			}
		}
		return nil
	})
	rescanVirtualShelf(t, env)
	assertDownloads(t, env, ids["Marked"], ids["Plain"])

	apitest.SetShowNSFW(t, env, false)
	assertDownloads(t, env, ids["Plain"])
}

func TestAPINSFWDownloadStaysRemovable(t *testing.T) {
	env := apitest.New(t)
	libRoot, ids := apitest.SeedVirtualSource(t, "Marked")
	editVirtualSource(t, libRoot, setSourceNSFW(ids["Marked"], true))
	env.AddVirtualShelf(t, libRoot)
	apitest.SetShowNSFW(t, env, true)
	apitest.AssertStatus(t, env.Put(apitest.BookDownloadURL(ids["Marked"]), nil), http.StatusOK)
	apitest.SetShowNSFW(t, env, false)

	for _, bookID := range []string{ids["Marked"], "no_such_book"} {
		apitest.AssertStatus(t, env.Delete(apitest.BookDownloadURL(bookID)), http.StatusNoContent)
	}

	apitest.SetShowNSFW(t, env, true)
	assertDownloads(t, env)
}
