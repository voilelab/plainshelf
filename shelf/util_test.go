package shelf

import (
	"os"
	"strings"
	"testing"
	"time"
	"unicode/utf8"

	"github.com/voilelab/plainshelf/internal/fsutil"
	"github.com/voilelab/plainshelf/internal/logutil"
)

func newTestShelf(t *testing.T, conf *ShelfConf) *Shelf {
	t.Helper()
	s, err := NewShelf(conf)
	if err != nil {
		t.Fatalf("NewShelf: %v", err)
	}
	t.Cleanup(func() { s.Close() })
	if err := s.WaitReady(t.Context()); err != nil {
		t.Fatalf("WaitReady: %v", err)
	}
	return s
}

func writeRootForTest(t *testing.T, s *Shelf) fsutil.FS {
	t.Helper()

	root, err := s.writeRoot()
	if err != nil {
		t.Fatalf("writeRoot: %v", err)
	}
	return root
}

// shiftModTime moves a file's modification time by offset from now. Staleness
// is detected from the meta file's stat (see getFileStat), and on a filesystem
// with one-second timestamp granularity a fresh write can land in the same
// second as the cached stat and go unnoticed. Setting the time outright makes
// that deterministic instead of sleeping until the second ticks over: push the
// file forward after writing it directly, or back before a write that has to go
// through the API.
func shiftModTime(t *testing.T, filePath string, offset time.Duration) {
	t.Helper()

	at := time.Now().Add(offset)
	if err := os.Chtimes(filePath, at, at); err != nil {
		t.Fatalf("Failed to shift mod time of %s: %v", filePath, err)
	}
}

func TestCreateTempDir(t *testing.T) {
	tmpDir := t.TempDir()

	root, err := os.OpenRoot(tmpDir)
	if err != nil {
		t.Fatalf("Failed to open root: %v", err)
	}
	defer root.Close()

	err = root.MkdirAll("test/tmp", 0755)
	if err != nil {
		t.Fatalf("Failed to create test/tmp directory: %v", err)
	}

	tmpName, err := createTempDir(fsutil.NewRootFS(root), "test/tmp/a")
	if err != nil {
		t.Fatalf("Failed to create temp dir: %v", err)
	}

	if tmpName == "" {
		t.Fatalf("Temp dir name is empty")
	}

	_, err = root.Open(tmpName)
	if err != nil {
		t.Fatalf("Failed to open created temp dir: %v", err)
	}
}

func TestTitleToFolderName(t *testing.T) {
	tests := []struct {
		title     string
		collision int
		want      string
	}{
		{"", 0, "untitled.bookpkg"},
		{"!!!", 0, "untitled.bookpkg"},
		{"……", 0, "untitled.bookpkg"},
		{"🔥", 0, "untitled.bookpkg"},
		{"!!!", 1, "untitled-1.bookpkg"},
		{"🔥", 2, "untitled-2.bookpkg"},
		{"Same Title", 0, "same-title.bookpkg"},
		{"Same Title", 1, "same-title-1.bookpkg"},
		{"哈囉 世界", 0, "哈囉-世界.bookpkg"},
		{"Vol. 1!!!", 0, "vol-1.bookpkg"},
		{"Vol. 1!!!", 2, "vol-1-2.bookpkg"},
		{"...hidden", 0, "hidden.bookpkg"},
	}
	for _, tt := range tests {
		if got := titleToFolderName(tt.title, tt.collision); got != tt.want {
			t.Errorf("titleToFolderName(%q, %d) = %q, want %q", tt.title, tt.collision, got, tt.want)
		}
	}
}

func TestTitleToFolderNameFitsLimit(t *testing.T) {
	longCJK := strings.Repeat("書", 90)
	longASCII := strings.Repeat("a", 260)
	tests := []struct {
		name      string
		title     string
		collision int
		want      string
	}{
		{"ASCII at the limit", longASCII[:247], 0, longASCII[:247] + ".bookpkg"},
		{"ASCII over the limit", longASCII, 0, longASCII[:247] + ".bookpkg"},
		{"ASCII collision", longASCII, 12, longASCII[:244] + "-12.bookpkg"},
		{"CJK at the limit", longCJK[:82*3], 0, longCJK[:82*3] + ".bookpkg"},
		{"CJK over the limit", longCJK, 0, longCJK[:82*3] + ".bookpkg"},
		{"CJK collision", longCJK, 1, longCJK[:81*3] + "-1.bookpkg"},
		{"cut on a dash", longASCII[:246] + " tail", 0, longASCII[:246] + ".bookpkg"},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			got := titleToFolderName(tt.title, tt.collision)
			if got != tt.want {
				t.Errorf("titleToFolderName = %q, want %q", got, tt.want)
			}
			if len(got) > 255 || !utf8.ValidString(got) {
				t.Errorf("%q: %d bytes, valid UTF-8 %v", got, len(got), utf8.ValidString(got))
			}
		})
	}
}

func testdataFS(t *testing.T) fsutil.FS {
	t.Helper()

	testdataRoot, err := os.OpenRoot("testdata")
	if err != nil {
		t.Fatalf("Failed to open testdata root: %v", err)
	}
	t.Cleanup(func() { testdataRoot.Close() })

	return fsutil.NewRootFS(testdataRoot)
}

func newLoggerForTest() logutil.Logger {
	logger, err := logutil.NewLogger(&logutil.LogConf{
		Format:    "json",
		Level:     "debug",
		LogFile:   logutil.LogFileConf{Type: logutil.LogFileTypeDefault},
		AddSource: false,
	})

	if err != nil {
		panic("Failed to create logger for test: " + err.Error())
	}

	return *logger
}

func booksInFolder(t *testing.T, s *Shelf, folder FolderPath) []*Book {
	t.Helper()
	listings, err := s.ListBooksWithCharCount()
	if err != nil {
		t.Fatalf("ListBooksWithCharCount: %v", err)
	}
	var books []*Book
	for _, listing := range listings {
		if listing.Folders.Equal(folder) {
			books = append(books, listing.Book)
		}
	}
	return books
}
