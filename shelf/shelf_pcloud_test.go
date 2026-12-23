package shelf

import (
	"errors"
	"io"
	"os"
	"path"
	"slices"
	"strings"
	"testing"
	"time"

	"github.com/voilelab/plainshelf/internal/fsutil"
	"github.com/voilelab/plainshelf/internal/pcloud"
	"github.com/voilelab/plainshelf/internal/pcloud/pcloudtest"
)

func openPCloudShelf(t *testing.T, libRoot string, conf ShelfConf) (*Shelf, *pcloudtest.Server) {
	t.Helper()
	return openPCloudShelfOffline(t, libRoot, conf, "")
}

func openPCloudShelfOffline(t *testing.T, libRoot string, conf ShelfConf, offlineDir string) (*Shelf, *pcloudtest.Server) {
	t.Helper()

	srv := pcloudtest.New(t, libRoot, "/PlainShelf/Shelf")
	client, err := pcloud.NewClient(srv.Host(), pcloudtest.Token, srv.Client())
	if err != nil {
		t.Fatalf("NewClient: %v", err)
	}
	s, err := NewShelfFromFS(&conf, pcloud.NewFS(client, "/PlainShelf/Shelf"), offlineDir)
	if err != nil {
		t.Fatalf("NewShelfFromFS: %v", err)
	}
	t.Cleanup(func() { s.Close() })
	if err := s.WaitReady(t.Context()); err != nil {
		t.Fatalf("WaitReady: %v", err)
	}
	return s, srv
}

func TestPCloudShelfRequestsStayFlat(t *testing.T) {
	counts := map[int][]string{}
	for _, n := range []int{2, 12} {
		titles := make([]string, n)
		for i := range titles {
			titles[i] = "Book " + string(rune('A'+i))
		}
		s, srv := openPCloudShelf(t, seedExportedShelf(t, titles...), ShelfConf{})

		if got := listedTitles(t, s); !slices.Equal(got, titles) {
			t.Errorf("n=%d: listed %v, want %v", n, got, titles)
		}
		if _, err := s.GetAllFolders(); err != nil {
			t.Fatalf("GetAllFolders: %v", err)
		}
		counts[n] = srv.Take()
		if srv.TokenLeaked() {
			t.Errorf("n=%d: the token reached a download or a query string", n)
		}
	}

	if !slices.Equal(counts[2], counts[12]) {
		t.Errorf("requests to open and list = %v by book count, want the same for every size", counts)
	}
}

func seedBookWithText(t *testing.T) (string, string) {
	t.Helper()
	libRoot := t.TempDir()
	local := newTestShelf(t, &ShelfConf{LibRoot: libRoot, LockMode: "none", BookCacheWriterID: testWriterID})
	book, err := local.NewBook(FolderPath{}, "Dune")
	if err != nil {
		t.Fatalf("NewBook: %v", err)
	}
	if _, err := book.NewSource(strings.NewReader("Dune text")); err != nil {
		t.Fatalf("NewSource: %v", err)
	}
	if _, err := local.ExportBookCache(); err != nil {
		t.Fatalf("ExportBookCache: %v", err)
	}
	return libRoot, book.ID()
}

func TestPCloudShelfReadsBookText(t *testing.T) {
	libRoot, bookID := seedBookWithText(t)
	s, _ := openPCloudShelf(t, libRoot, ShelfConf{})
	if text, err := readCurrentText(t, s, bookID); err != nil || text != "Dune text" {
		t.Errorf("text = %q, %v", text, err)
	}
}

func TestPCloudShelfReadsDownloadOffline(t *testing.T) {
	libRoot, bookID := seedBookWithText(t)
	s, srv := openPCloudShelfOffline(t, libRoot, ShelfConf{}, t.TempDir())
	if _, err := s.DownloadBook(bookID); err != nil {
		t.Fatalf("DownloadBook: %v", err)
	}

	srv.SetOffline(true)
	if text, err := readCurrentText(t, s, bookID); err != nil || text != "Dune text" {
		t.Errorf("offline text = %q, %v", text, err)
	}
}

func TestPCloudShelfOpensOfflineSnapshot(t *testing.T) {
	libRoot := seedExportedShelf(t, "Dune", "Solaris", "Hyperion")
	if err := os.RemoveAll(path.Join(libRoot, appFolder)); err != nil {
		t.Fatalf("remove app/: %v", err)
	}
	offlineDir := t.TempDir()

	first, srv := openPCloudShelfOffline(t, libRoot, ShelfConf{}, offlineDir)
	if got := count(srv.Take(), "download"); got < 3 {
		t.Fatalf("first open made %d downloads, want a walk reading every book", got)
	}
	if err := first.Close(); err != nil {
		t.Fatalf("Close: %v", err)
	}

	s, srv := openPCloudShelfOffline(t, libRoot, ShelfConf{}, offlineDir)
	if got, want := listedTitles(t, s), []string{"Dune", "Hyperion", "Solaris"}; !slices.Equal(got, want) {
		t.Errorf("reopened listing = %v, want %v", got, want)
	}
	if got := count(srv.Take(), "download"); got > 1 {
		t.Errorf("reopening made %d downloads, want the snapshot to answer", got)
	}

	if _, err := s.RescanUnthrottled(); err != nil {
		t.Fatalf("Rescan: %v", err)
	}
	if got := count(srv.Take(), "download"); got < 3 {
		t.Errorf("rescan made %d downloads, want a walk", got)
	}
}

func count(requests []string, method string) int {
	n := 0
	for _, r := range requests {
		if r == method {
			n++
		}
	}
	return n
}

func TestPCloudShelfOpenedOfflineRecovers(t *testing.T) {
	for _, via := range []string{"request", "rescan"} {
		t.Run(via, func(t *testing.T) {
			old := initRetryInterval
			initRetryInterval = 0
			t.Cleanup(func() { initRetryInterval = old })

			libRoot := seedExportedShelf(t, "Dune", "Solaris")
			srv := pcloudtest.New(t, libRoot, "/PlainShelf/Shelf")
			srv.SetOffline(true)
			client, err := pcloud.NewClient(srv.Host(), pcloudtest.Token, srv.Client())
			if err != nil {
				t.Fatal(err)
			}
			s, err := NewShelfFromFS(&ShelfConf{}, pcloud.NewFS(client, "/PlainShelf/Shelf"), t.TempDir())
			if err != nil {
				t.Fatalf("NewShelfFromFS: %v", err)
			}
			t.Cleanup(func() { s.Close() })
			if err := s.WaitReady(t.Context()); !errors.Is(err, fsutil.ErrSourceUnavailable) {
				t.Fatalf("WaitReady = %v, want ErrSourceUnavailable", err)
			}
			if _, err := s.ListBooks(); !errors.Is(err, fsutil.ErrSourceUnavailable) || errors.Is(err, ErrShelfInitializing) {
				t.Fatalf("ListBooks while down = %v, want ErrSourceUnavailable only", err)
			}

			srv.SetOffline(false)
			if via == "rescan" {
				if _, err := s.RescanUnthrottled(); err != nil {
					t.Fatalf("Rescan: %v", err)
				}
			} else {
				deadline := time.Now().Add(5 * time.Second)
				for !s.IsReady() && time.Now().Before(deadline) {
					_, _ = s.ListBooks()
					time.Sleep(10 * time.Millisecond)
				}
			}
			if got, want := listedTitles(t, s), []string{"Dune", "Solaris"}; !slices.Equal(got, want) {
				t.Errorf("after the source came back, listed %v, want %v", got, want)
			}
		})
	}
}

func seedBookWithPDF(t *testing.T, pdf string) (string, string) {
	t.Helper()
	libRoot := t.TempDir()
	local := newTestShelf(t, &ShelfConf{LibRoot: libRoot, LockMode: "none", BookCacheWriterID: testWriterID})
	book, err := local.NewBook(FolderPath{}, "Manual")
	if err != nil {
		t.Fatalf("NewBook: %v", err)
	}
	source, err := book.NewFileSource("manual.pdf", strings.NewReader(pdf), NewSourceOptions{Format: BookFormatPDF})
	if err != nil {
		t.Fatalf("NewFileSource: %v", err)
	}
	if err := book.SetCurrentSource(source.ID()); err != nil {
		t.Fatalf("SetCurrentSource: %v", err)
	}
	if _, err := local.ExportBookCache(); err != nil {
		t.Fatalf("ExportBookCache: %v", err)
	}
	return libRoot, book.ID()
}

func readOriginalFile(t *testing.T, s *Shelf, bookID string) (string, error) {
	t.Helper()
	book, err := s.GetBook(bookID)
	if err != nil {
		return "", err
	}
	source, err := book.ResolveCurrentSource()
	if err != nil {
		return "", err
	}
	name, err := source.OriginalFileName()
	if err != nil {
		return "", err
	}
	asset, err := source.OpenAsset(name)
	if err != nil {
		return "", err
	}
	defer asset.File.Close()
	data, err := io.ReadAll(asset.File)
	return string(data), err
}

func TestPCloudShelfReadsPDFOnlineAndOffline(t *testing.T) {
	const pdf = "%PDF-1.7 manual bytes"
	libRoot, bookID := seedBookWithPDF(t, pdf)
	s, srv := openPCloudShelfOffline(t, libRoot, ShelfConf{}, t.TempDir())

	if got, err := readOriginalFile(t, s, bookID); err != nil || got != pdf {
		t.Fatalf("online PDF = %q, %v; want the original file", got, err)
	}

	download, err := s.DownloadBook(bookID)
	if err != nil {
		t.Fatalf("DownloadBook: %v", err)
	}
	if download.SizeBytes < int64(len(pdf)) {
		t.Errorf("download size = %d, want at least the PDF's %d bytes", download.SizeBytes, len(pdf))
	}

	srv.SetOffline(true)
	if got, err := readOriginalFile(t, s, bookID); err != nil || got != pdf {
		t.Errorf("offline PDF = %q, %v; want the downloaded original", got, err)
	}
}
