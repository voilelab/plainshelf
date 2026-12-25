package bookpkg

import (
	"errors"
	"os"
	"path"
	"strings"
	"testing"

	"github.com/voilelab/plainshelf/internal/fsutil"
)

const bookJSONKnownFields = `{
  "schema_version": 1,
  "id": "unknown-fields",
  "title": "Before",
  "cover": "",
  "authors": [],
  "language": "",
  "comments": "",
  "star": 0,
  "current_source": ""`

const bookJSONUnknownFields = `,
  "zeta": {
    "b": 1.50,
    "a": [
      12345678901234567890,
      null
    ]
  },
  "Title": "Not the title",
  "alpha": "<&>"`

func openBookJSON(t *testing.T, raw string) (*Book, string) {
	t.Helper()

	lib := t.TempDir()
	root, err := os.OpenRoot(lib)
	if err != nil {
		t.Fatalf("OpenRoot: %v", err)
	}
	t.Cleanup(func() { root.Close() })

	const folder = "book.bookpkg"
	metaPath := path.Join(lib, folder, BookMetaFile)
	if err := os.Mkdir(path.Dir(metaPath), 0o755); err != nil {
		t.Fatalf("Mkdir: %v", err)
	}
	writeBookJSON(t, metaPath, raw)

	book, err := Open(fsutil.NewRootFS(root), newLoggerForTest(), folder)
	if err != nil {
		t.Fatalf("Open: %v", err)
	}
	return book, metaPath
}

func writeBookJSON(t *testing.T, metaPath, raw string) {
	t.Helper()
	if err := os.WriteFile(metaPath, []byte(raw), 0o644); err != nil {
		t.Fatalf("write book.json: %v", err)
	}
}

func readBookJSON(t *testing.T, metaPath string) string {
	t.Helper()
	raw, err := os.ReadFile(metaPath)
	if err != nil {
		t.Fatalf("read book.json: %v", err)
	}
	return string(raw)
}

func setTitle(t *testing.T, book *Book, title string) {
	t.Helper()
	meta := book.GetMeta()
	meta.Title = title
	if err := book.SetMeta(meta); err != nil {
		t.Fatalf("SetMeta: %v", err)
	}
}

func TestSetMetaChangesOnlyEditedField(t *testing.T) {
	for name, raw := range map[string]string{
		"with unknown fields":    bookJSONKnownFields + bookJSONUnknownFields + "\n}",
		"without unknown fields": bookJSONKnownFields + "\n}",
	} {
		t.Run(name, func(t *testing.T) {
			book, metaPath := openBookJSON(t, raw)
			if got := book.Title(); got != "Before" {
				t.Fatalf("Title = %q, want the exact-case member", got)
			}

			setTitle(t, book, "After")

			want := strings.Replace(raw, "Before", "After", 1)
			if got := readBookJSON(t, metaPath); got != want {
				t.Errorf("book.json after SetMeta:\n%s\nwant:\n%s", got, want)
			}
		})
	}
}

func TestEveryWritePathKeepsUnknown(t *testing.T) {
	book, metaPath := openBookJSON(t, bookJSONKnownFields+bookJSONUnknownFields+"\n}")

	assertKept := func(step string) {
		t.Helper()
		if got := readBookJSON(t, metaPath); !strings.HasSuffix(got, bookJSONUnknownFields+"\n}") {
			t.Errorf("%s lost unknown fields:\n%s", step, got)
		}
	}

	if err := book.SetCover([]byte("cover"), ".png"); err != nil {
		t.Fatalf("SetCover: %v", err)
	}
	assertKept("SetCover")
	if err := book.DeleteCover(); err != nil {
		t.Fatalf("DeleteCover: %v", err)
	}
	assertKept("DeleteCover")
	source, err := book.NewSource(strings.NewReader("body"))
	if err != nil {
		t.Fatalf("NewSource: %v", err)
	}
	if err := book.SetCurrentSource(source.ID()); err != nil {
		t.Fatalf("SetCurrentSource: %v", err)
	}
	assertKept("SetCurrentSource")
}

func TestSnapshotWriteKeepsUnknown(t *testing.T) {
	book, metaPath := openBookJSON(t, bookJSONKnownFields+bookJSONUnknownFields+"\n}")

	setTitle(t, FromSnapshot(book.root, book.logger, book.PackagePath(), book.GetMeta()), "After")

	if got := readBookJSON(t, metaPath); !strings.HasSuffix(got, bookJSONUnknownFields+"\n}") {
		t.Errorf("a book opened from a snapshot lost unknown fields:\n%s", got)
	}
}

func TestSetMetaRefusesUnsafeOverwrite(t *testing.T) {
	malformed := errors.New("malformed")
	for name, tc := range map[string]struct {
		onDisk string
		want   error
	}{
		"newer schema": {`{"schema_version": 2, "id": "unknown-fields", "title": "Newer"}`, ErrUnsupportedBookSchemaVersion},
		"malformed":    {`{"title": `, malformed},
	} {
		t.Run(name, func(t *testing.T) {
			book, metaPath := openBookJSON(t, bookJSONKnownFields+"\n}")
			writeBookJSON(t, metaPath, tc.onDisk)

			err := book.SetMeta(book.GetMeta())
			if err == nil {
				t.Fatal("SetMeta overwrote a book.json whose fields it could not carry over")
			}
			if tc.want != malformed && !errors.Is(err, tc.want) {
				t.Errorf("SetMeta error = %v, want %v", err, tc.want)
			}
			if got := readBookJSON(t, metaPath); got != tc.onDisk {
				t.Errorf("refused write changed book.json:\n%s", got)
			}
		})
	}
}
