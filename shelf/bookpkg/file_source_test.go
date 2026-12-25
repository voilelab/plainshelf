package bookpkg

import (
	"bytes"
	"errors"
	"io"
	"os"
	"path"
	"strings"
	"testing"
)

var testPDF = []byte("%PDF-1.4\n%\xe2\xe3\xcf\xd3\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n")

func newFileSourceBook(t *testing.T, format, name string, data []byte) (*Book, *Source, string) {
	t.Helper()
	book, _, libRoot := newTestBook(t, "file-book", "File Book")
	source, err := book.NewFileSource(name, bytes.NewReader(data), NewSourceOptions{Format: format})
	if err != nil {
		t.Fatalf("NewFileSource(%s, %q): %v", format, name, err)
	}
	return book, source, libRoot
}

func TestNewFileSourceStoresOriginal(t *testing.T) {
	for _, tc := range []struct{ format, name string }{
		{BookFormatPDF, "Paper.pdf"},
		{BookFormatEPUB, "novel.epub"},
		{BookFormatCBZ, "comic.cbz"},
		{BookFormatFile, "book.xyz"},
		{BookFormatFile, "README"},
		{BookFormatFile, "page.html"},
	} {
		t.Run(tc.name, func(t *testing.T) {
			book, source, libRoot := newFileSourceBook(t, tc.format, tc.name, testPDF)

			meta := source.GetMeta()
			if meta.Format != tc.format || meta.CharCount != 0 || meta.LineCount != 1 {
				t.Fatalf("meta = %+v, want format %s, char_count 0, line_count 1", meta, tc.format)
			}
			content, err := source.ReadContent()
			if err != nil || string(content) != tc.name+"\n" {
				t.Fatalf("source.txt = %q, %v; want one line naming %s", content, err, tc.name)
			}
			stored, err := os.ReadFile(path.Join(libRoot, source.FolderPath(), SourceAssetsFolder, tc.name))
			if err != nil || !bytes.Equal(stored, testPDF) {
				t.Fatalf("stored original = %q, %v; want the bytes given", stored, err)
			}
			assets, err := source.ListAssets()
			if err != nil || len(assets) != 1 || assets[0] != tc.name {
				t.Fatalf("ListAssets = %v, %v; want [%s]", assets, err, tc.name)
			}
			if source.HoldsText() || source.HoldsPages() || !source.HoldsFile() {
				t.Fatal("a file source must hold neither text nor pages")
			}

			if IsArchiveFormat(tc.format) {
				before := book.GetMeta().Format
				if err := book.SetCurrentSource(source.ID()); !errors.Is(err, ErrArchiveNotCurrent) {
					t.Fatalf("SetCurrentSource(%s) = %v, want ErrArchiveNotCurrent", tc.format, err)
				}
				if got := book.GetMeta().Format; got != before {
					t.Fatalf("book format mirror = %q after a refused switch, want %q", got, before)
				}
			} else {
				if err := book.SetCurrentSource(source.ID()); err != nil {
					t.Fatalf("SetCurrentSource: %v", err)
				}
				if got := book.GetMeta().Format; got != tc.format {
					t.Fatalf("book format mirror = %q, want %s", got, tc.format)
				}
			}
			reopened, err := book.GetSource(source.ID())
			if err != nil || reopened.GetMeta().Format != tc.format {
				t.Fatalf("reopened source = %+v, %v", reopened, err)
			}
		})
	}
}

func TestDeleteCurrentSkipsArchive(t *testing.T) {
	book, _, _ := newTestBook(t, "file-book", "File Book")
	readable, err := book.NewSourceWithOptions(strings.NewReader("text\n"), NewSourceOptions{Format: BookFormatText})
	if err != nil {
		t.Fatal(err)
	}
	if err := book.SetCurrentSource(readable.ID()); err != nil {
		t.Fatal(err)
	}
	archive, err := book.NewFileSource("comic.cbz", bytes.NewReader([]byte("PK")), NewSourceOptions{Format: BookFormatCBZ})
	if err != nil {
		t.Fatal(err)
	}
	if archive.ID() <= readable.ID() {
		t.Fatalf("archive %s must sort after %s for this test", archive.ID(), readable.ID())
	}

	if err := book.DeleteSource(readable.ID()); err != nil {
		t.Fatal(err)
	}
	current, err := book.GetSource(book.CurrentSource())
	if err != nil || current.HoldsArchive() || current.ID() == archive.ID() {
		t.Fatalf("current after deleting the readable source = %v, %v; must not be the archive", current, err)
	}
}

func TestNewFileSourceRejectsMismatch(t *testing.T) {
	book, _, libRoot := newTestBook(t, "file-book", "File Book")
	cases := []struct {
		name, format, file string
		want               error
	}{
		{"text format", BookFormatText, "a.pdf", ErrInvalidBookFormat},
		{"images format", BookFormatImages, "a.pdf", ErrInvalidBookFormat},
		{"wrong extension", BookFormatPDF, "a.epub", ErrInvalidAssetName},
		{"image name", BookFormatPDF, "a.png", ErrInvalidAssetName},
		{"nested", BookFormatPDF, "x/a.pdf", ErrInvalidAssetName},
		{"hidden", BookFormatPDF, ".a.pdf", ErrInvalidAssetName},
		{"padded", BookFormatPDF, " a.pdf", ErrInvalidAssetName},
		{"any file nested", BookFormatFile, "x/book.xyz", ErrInvalidAssetName},
		{"any file backslash", BookFormatFile, `x\book.xyz`, ErrInvalidAssetName},
		{"any file parent", BookFormatFile, "..", ErrInvalidAssetName},
		{"any file two lines", BookFormatFile, "a\nb.xyz", ErrInvalidAssetName},
		{"any file unnamed", BookFormatFile, "", ErrInvalidAssetName},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			_, err := book.NewFileSource(tc.file, bytes.NewReader(testPDF), NewSourceOptions{Format: tc.format})
			if !errors.Is(err, tc.want) {
				t.Fatalf("NewFileSource = %v, want %v", err, tc.want)
			}
		})
	}
	if entries, _ := os.ReadDir(path.Join(libRoot, book.folderPath, SourcesFolder)); len(entries) != 0 {
		t.Fatalf("rejected sources left %d entries behind", len(entries))
	}
}

type failingReader struct{}

func (failingReader) Read([]byte) (int, error) { return 0, io.ErrUnexpectedEOF }

func TestNewFileSourceCopyFailureCleansUp(t *testing.T) {
	book, _, libRoot := newTestBook(t, "file-book", "File Book")
	_, err := book.NewFileSource("a.pdf", failingReader{}, NewSourceOptions{Format: BookFormatPDF})
	if !errors.Is(err, io.ErrUnexpectedEOF) {
		t.Fatalf("NewFileSource = %v, want the read error", err)
	}
	if entries, _ := os.ReadDir(path.Join(libRoot, book.folderPath, SourcesFolder)); len(entries) != 0 {
		t.Fatalf("a failed copy left %d entries behind", len(entries))
	}
}

func TestNewSourceRejectsFileFormats(t *testing.T) {
	book, _, _ := newTestBook(t, "file-book", "File Book")
	for _, format := range []string{BookFormatPDF, BookFormatEPUB, BookFormatCBZ, BookFormatFile, "mobi"} {
		_, err := book.NewSourceWithOptions(strings.NewReader("a.pdf\n"), NewSourceOptions{Format: format})
		if !errors.Is(err, ErrInvalidBookFormat) {
			t.Errorf("NewSourceWithOptions(%q) = %v, want ErrInvalidBookFormat", format, err)
		}
	}
}

func TestFileSourceIsReadOnly(t *testing.T) {
	_, source, libRoot := newFileSourceBook(t, BookFormatPDF, "paper.pdf", testPDF)

	if err := source.UpdateContent(strings.NewReader("other.pdf\n")); !errors.Is(err, ErrFileSourceReadOnly) {
		t.Fatalf("UpdateContent = %v, want ErrFileSourceReadOnly", err)
	}
	if err := source.WriteAsset("paper.pdf", []byte("%PDF-x")); !errors.Is(err, ErrFileSourceReadOnly) {
		t.Fatalf("WriteAsset(original) = %v, want ErrFileSourceReadOnly", err)
	}
	if err := source.WriteAsset("other.PDF", []byte("%PDF-x")); !errors.Is(err, ErrFileSourceReadOnly) {
		t.Fatalf("WriteAsset(another pdf) = %v, want ErrFileSourceReadOnly", err)
	}
	if err := source.DeleteAsset("paper.pdf"); !errors.Is(err, ErrFileSourceReadOnly) {
		t.Fatalf("DeleteAsset(original) = %v, want ErrFileSourceReadOnly", err)
	}
	if _, err := source.Pages(); !errors.Is(err, ErrNotImageSource) {
		t.Fatalf("Pages = %v, want ErrNotImageSource", err)
	}
	if err := source.SetPageDirection(PageDirectionRTL); !errors.Is(err, ErrInvalidPageDirection) {
		t.Fatalf("SetPageDirection = %v, want ErrInvalidPageDirection", err)
	}
	if err := source.RefreshContentMetadata(); err != nil || source.GetMeta().CharCount != 0 {
		t.Fatalf("RefreshContentMetadata = %v, char_count %d; want 0", err, source.GetMeta().CharCount)
	}

	content, _ := source.ReadContent()
	stored, _ := os.ReadFile(path.Join(libRoot, source.FolderPath(), SourceAssetsFolder, "paper.pdf"))
	if string(content) != "paper.pdf\n" || !bytes.Equal(stored, testPDF) {
		t.Fatalf("source changed: source.txt %q, original %q", content, stored)
	}
}

func TestPDFAssetNameOnlyInPDFSource(t *testing.T) {
	_, textSource, _ := newBookWithSource(t, "Text", "body")
	if _, err := textSource.AssetPath("paper.pdf"); !errors.Is(err, ErrInvalidAssetName) {
		t.Fatalf("text source AssetPath(pdf) = %v, want ErrInvalidAssetName", err)
	}
	_, pdfSource, _ := newFileSourceBook(t, BookFormatPDF, "paper.pdf", testPDF)
	if _, err := pdfSource.AssetPath("novel.epub"); !errors.Is(err, ErrInvalidAssetName) {
		t.Fatalf("pdf source AssetPath(epub) = %v, want ErrInvalidAssetName", err)
	}
	asset, err := pdfSource.OpenAsset("paper.pdf")
	if err != nil {
		t.Fatalf("OpenAsset(original): %v", err)
	}
	defer asset.File.Close()
	if got, _ := io.ReadAll(asset.File); !bytes.Equal(got, testPDF) {
		t.Fatalf("OpenAsset content = %q", got)
	}
}

func TestAnyFileSourceIsReadOnly(t *testing.T) {
	_, source, _ := newFileSourceBook(t, BookFormatFile, "book.xyz", testPDF)
	if err := source.UpdateContent(strings.NewReader("other.xyz\n")); !errors.Is(err, ErrFileSourceReadOnly) {
		t.Fatalf("UpdateContent = %v, want ErrFileSourceReadOnly", err)
	}
	for _, name := range []string{"book.xyz", "new.png"} {
		if err := source.WriteAsset(name, []byte("x")); !errors.Is(err, ErrFileSourceReadOnly) {
			t.Fatalf("WriteAsset(%s) = %v, want ErrFileSourceReadOnly", name, err)
		}
		if err := source.DeleteAsset(name); !errors.Is(err, ErrFileSourceReadOnly) {
			t.Fatalf("DeleteAsset(%s) = %v, want ErrFileSourceReadOnly", name, err)
		}
	}
	if assets, err := source.ListAssets(); err != nil || len(assets) != 1 {
		t.Fatalf("ListAssets = %v, %v; want only the original", assets, err)
	}
}

func TestFileSourceUnsafeStoredName(t *testing.T) {
	_, source, libRoot := newFileSourceBook(t, BookFormatFile, "book.xyz", testPDF)
	for _, name := range []string{"../../../book.json", "..", `a\b.xyz`, ".hidden", ""} {
		if err := os.WriteFile(path.Join(libRoot, source.FolderPath(), SourceFile), []byte(name+"\n"), 0o600); err != nil {
			t.Fatal(err)
		}
		if _, err := source.OpenDownload(); !errors.Is(err, ErrInvalidAssetName) {
			t.Errorf("OpenDownload with source.txt %q = %v, want ErrInvalidAssetName", name, err)
		}
	}
}

func addAnyFile(t *testing.T, book *Book, name string) *Source {
	t.Helper()
	source, err := book.NewFileSource(name, strings.NewReader("bytes"), NewSourceOptions{Format: BookFormatFile})
	if err != nil {
		t.Fatal(err)
	}
	return source
}

func TestFileNotCurrentBesideReadable(t *testing.T) {
	book, readable, _ := newBookWithSource(t, "Mixed", "body")
	if err := book.SetCurrentSource(readable.ID()); err != nil {
		t.Fatal(err)
	}
	file := addAnyFile(t, book, "book.xyz")

	if err := book.SetCurrentSource(file.ID()); !errors.Is(err, ErrFileNotCurrent) {
		t.Fatalf("SetCurrentSource(file) = %v, want ErrFileNotCurrent", err)
	}
	if got := book.CurrentSource(); got != readable.ID() {
		t.Fatalf("current = %q after a refused switch, want %q", got, readable.ID())
	}
}

func TestDeleteLastReadableHandsToFile(t *testing.T) {
	book, readable, _ := newBookWithSource(t, "Mixed", "body")
	if err := book.SetCurrentSource(readable.ID()); err != nil {
		t.Fatal(err)
	}
	file := addAnyFile(t, book, "book.xyz")
	if _, err := book.NewFileSource("later.epub", strings.NewReader("PK"), NewSourceOptions{Format: BookFormatEPUB}); err != nil {
		t.Fatal(err)
	}

	if err := book.DeleteSource(readable.ID()); err != nil {
		t.Fatal(err)
	}
	if meta := book.GetMeta(); meta.CurrentSource != file.ID() || meta.Format != BookFormatFile {
		t.Fatalf("current = %q (%s), want the file source %q", meta.CurrentSource, meta.Format, file.ID())
	}
	if sources, err := book.ListSource(); err != nil || len(sources) != 2 {
		t.Fatalf("sources = %d, %v; want the file and the epub, no blank text", len(sources), err)
	}
}

func TestDeleteCurrentPrefersReadable(t *testing.T) {
	book, older, _ := newBookWithSource(t, "Mixed", "older")
	current, err := book.NewSource(strings.NewReader("current"))
	if err != nil {
		t.Fatal(err)
	}
	if err := book.SetCurrentSource(current.ID()); err != nil {
		t.Fatal(err)
	}
	addAnyFile(t, book, "book.xyz")

	if err := book.DeleteSource(current.ID()); err != nil {
		t.Fatal(err)
	}
	if got := book.CurrentSource(); got != older.ID() {
		t.Fatalf("current = %q, want the readable source %q over a newer file", got, older.ID())
	}
}

func TestBookFormatMirrorAcceptsFile(t *testing.T) {
	book, _, _ := newTestBook(t, "file-book", "File Book")
	for format, want := range map[string]error{BookFormatFile: nil, "mobi": ErrInvalidBookFormat} {
		meta := book.GetMeta()
		meta.Format = format
		if err := book.SetMeta(meta); !errors.Is(err, want) {
			t.Errorf("SetMeta(format %q) = %v, want %v", format, err, want)
		}
	}
}
