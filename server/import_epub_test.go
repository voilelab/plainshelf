package server

import (
	"bytes"
	"os"
	"path"
	"path/filepath"
	"strings"
	"testing"
	"time"

	"github.com/voilelab/plainshelf/internal/epub"
	"github.com/voilelab/plainshelf/internal/testutil"
	"github.com/voilelab/plainshelf/shelf"
)

func TestEPUBBookTitle(t *testing.T) {
	parsed := &epub.Book{Title: "星塵集"}
	untitled := &epub.Book{}

	tests := []struct {
		name     string
		supplied string
		filename string
		parsed   *epub.Book
		want     string
	}{
		{
			name:     "no supplied title uses the epub title",
			filename: "three-body.epub",
			parsed:   parsed,
			want:     "星塵集",
		},
		{

			name:     "filename-derived title loses to the epub title",
			supplied: "three-body",
			filename: "three-body.epub",
			parsed:   parsed,
			want:     "星塵集",
		},
		{
			name:     "full filename also loses to the epub title",
			supplied: "three-body.epub",
			filename: "three-body.epub",
			parsed:   parsed,
			want:     "星塵集",
		},
		{
			name:     "a real user title wins",
			supplied: "我自己取的書名",
			filename: "three-body.epub",
			parsed:   parsed,
			want:     "我自己取的書名",
		},
		{
			name:     "no epub title falls back to the supplied title",
			supplied: "three-body",
			filename: "three-body.epub",
			parsed:   untitled,
			want:     "three-body",
		},
		{
			name:     "nothing at all falls back to the filename",
			filename: "three-body.epub",
			parsed:   untitled,
			want:     "three-body.epub",
		},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			if got := epubBookTitle(tt.supplied, tt.filename, tt.parsed.Title); got != tt.want {
				t.Errorf("epubBookTitle(%q, %q) = %q, want %q", tt.supplied, tt.filename, got, tt.want)
			}
		})
	}
}

func TestEPUBUntitledChapterHeading(t *testing.T) {
	rendered := epub.Render(&epub.Book{
		Title: "Untitled chapter",
		Chapters: []epub.Chapter{
			{Title: "Chapter One", Text: "First."},
			{Text: "Second."},
		},
	}, epub.Strategy{Preset: epub.PresetMarkdown})

	if !strings.Contains(rendered.Text, "## Part 2") {
		t.Fatalf("rendered text = %q, want stable H2 for untitled chapter", rendered.Text)
	}
}

func TestParseEPUBDate(t *testing.T) {
	tests := []struct {
		raw    string
		want   string
		wantOK bool
	}{
		{raw: "2024-03-01", want: "2024-03-01", wantOK: true},
		{raw: "2024-03-01T12:30:00Z", want: "2024-03-01", wantOK: true},
		{raw: "2024-03-01T12:30:00", want: "2024-03-01", wantOK: true},
		{raw: "2024-03", want: "2024-03-01", wantOK: true},
		{raw: "2024", want: "2024-01-01", wantOK: true},
		{raw: "  2024-03-01  ", want: "2024-03-01", wantOK: true},
		{raw: "", wantOK: false},
		{raw: "sometime in spring", wantOK: false},
	}

	for _, tt := range tests {
		t.Run(tt.raw, func(t *testing.T) {
			got, ok := parseEPUBDate(tt.raw)
			if ok != tt.wantOK {
				t.Fatalf("parseEPUBDate(%q) ok = %v, want %v", tt.raw, ok, tt.wantOK)
			}
			if !ok {
				return
			}
			if formatted := time.Time(got).Format(time.DateOnly); formatted != tt.want {
				t.Errorf("parseEPUBDate(%q) = %s, want %s", tt.raw, formatted, tt.want)
			}
		})
	}
}

func TestParseImportStrategy(t *testing.T) {
	fallback := epub.Strategy{Preset: epub.PresetPlain, IncludeDescription: false}

	tests := []struct {
		name    string
		raw     string
		want    epub.Strategy
		wantErr bool
	}{
		{
			name: "empty uses the fallback",
			raw:  "",
			want: fallback,
		},
		{
			name: "whitespace uses the fallback",
			raw:  "   ",
			want: fallback,
		},
		{
			name: "explicit strategy overrides the fallback",
			raw:  `{"preset":"markdown","include_description":true}`,
			want: epub.Strategy{Preset: epub.PresetMarkdown, IncludeDescription: true},
		},
		{name: "unknown preset is rejected", raw: `{"preset":"custom"}`, wantErr: true},
		{name: "missing preset is rejected", raw: `{"include_description":true}`, wantErr: true},
		{name: "unknown field is rejected", raw: `{"preset":"plain","template":"x"}`, wantErr: true},
		{name: "malformed json is rejected", raw: `{`, wantErr: true},

		{name: "wrong-case field is rejected", raw: `{"Preset":"plain"}`, wantErr: true},
		{name: "duplicate field is rejected", raw: `{"preset":"plain","preset":"markdown"}`, wantErr: true},
		{name: "trailing data is rejected", raw: `{"preset":"plain"} {}`, wantErr: true},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			got, message, err := parseImportStrategy(tt.raw, fallback)
			if tt.wantErr {
				if err == nil {
					t.Fatalf("parseImportStrategy(%q) error = nil, want an error", tt.raw)
				}

				if message == "" {
					t.Fatalf("parseImportStrategy(%q) returned no client message", tt.raw)
				}
				if strings.Contains(message, "plainshelf/") {
					t.Fatalf("message = %q, must not name internal packages", message)
				}
				return
			}
			if message != "" {
				t.Fatalf("parseImportStrategy(%q) message = %q, want empty when accepted", tt.raw, message)
			}
			if err != nil {
				t.Fatalf("parseImportStrategy(%q) error = %v", tt.raw, err)
			}
			if got != tt.want {
				t.Errorf("parseImportStrategy(%q) = %+v, want %+v", tt.raw, got, tt.want)
			}
		})
	}
}

func TestEPUBImportComment(t *testing.T) {
	tests := []struct {
		name string
		book *epub.Book
		want string
	}{
		{

			name: "nothing dropped leaves no comment",
			book: &epub.Book{},
			want: "",
		},
		{
			name: "one image reads as singular",
			book: &epub.Book{DroppedImages: 1},
			want: "Converted from EPUB. 1 embedded image was dropped.",
		},
		{
			name: "several images read as plural",
			book: &epub.Book{DroppedImages: 4},
			want: "Converted from EPUB. 4 embedded images were dropped.",
		},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			if got := convertedComment("EPUB", tt.book); got != tt.want {
				t.Errorf("convertedComment() = %q, want %q", got, tt.want)
			}
		})
	}
}

func TestEPUBImageNamingAgreesWithShelf(t *testing.T) {
	if epub.ImageFolder != shelf.SourceAssetsFolder {
		t.Fatalf("epub.ImageFolder = %q, shelf.SourceAssetsFolder = %q", epub.ImageFolder, shelf.SourceAssetsFolder)
	}

	archive := testutil.BuildIllustratedTestEPUB(t)
	parsed, err := epub.Parse(bytes.NewReader(archive), int64(len(archive)), epub.DefaultStrategy().ParseOptions())
	if err != nil {
		t.Fatalf("Parse: %v", err)
	}
	if len(parsed.Images) == 0 {
		t.Fatal("the illustrated fixture kept no images, so this proves nothing")
	}

	for _, image := range parsed.Images {
		if !shelf.IsSupportedImageExt(path.Ext(image.Name)) {
			t.Errorf("epub stored %q, which shelf will not serve", image.Name)
		}
	}
}

func TestEPUBRequestInheritsKeepImages(t *testing.T) {
	off := false
	fallback := epub.Strategy{Preset: epub.PresetMarkdown, KeepImages: &off}

	got, _, err := parseImportStrategy(`{"preset":"markdown","include_description":true}`, fallback)
	if err != nil {
		t.Fatalf("parseImportStrategy: %v", err)
	}
	if got.KeepImages == nil || *got.KeepImages {
		t.Fatalf("keep_images = %v, want the configured false", got.KeepImages)
	}

	got, _, err = parseImportStrategy(`{"preset":"markdown","keep_images":true}`, fallback)
	if err != nil {
		t.Fatalf("parseImportStrategy with explicit keep_images: %v", err)
	}
	if got.KeepImages == nil || !*got.KeepImages {
		t.Fatalf("explicit keep_images = %v, want true", got.KeepImages)
	}

	got, _, err = parseImportStrategy("", fallback)
	if err != nil {
		t.Fatalf("parseImportStrategy with no strategy: %v", err)
	}
	if got.KeepImages == nil || *got.KeepImages {
		t.Fatalf("fallback keep_images = %v, want false", got.KeepImages)
	}
}

func TestEPUBImageFailuresKeepImport(t *testing.T) {
	app := newTestApp(t)
	shelfData, ok := app.ShelfManager().GetShelf("default_shelf")
	if !ok {
		t.Fatal("default shelf missing")
	}
	parsed := &epub.Book{
		Authors:  []string{"Author"},
		Language: "en",
		Cover:    []byte("invalid cover"), CoverExt: ".unsupported",
		Images: []epub.Image{
			{Name: "../invalid.png", Data: []byte("rejected")},
			{Name: "valid.png", Data: testutil.OnePixelPNG()},
		},
	}
	book, err := shelfData.NewBookWith(nil, "Book", app.handlers.imports.initConvertedBook(parsed, epub.Rendered{Text: "Body", Format: "md"}, epubOriginal(bytes.NewReader([]byte("PK")), 2, "book.epub")))
	if err != nil {
		t.Fatal(err)
	}
	source, err := book.GetSource(book.CurrentSource())
	if err != nil {
		t.Fatal(err)
	}
	assets, err := source.ListAssets()
	if err != nil || len(assets) != 1 || assets[0] != "valid.png" {
		t.Fatalf("assets = %v, %v; want the image after the failed write", assets, err)
	}
	meta := book.GetMeta()
	if meta.Cover != "" || len(meta.Authors) != 1 || meta.Authors[0] != "Author" {
		t.Fatalf("metadata after failed cover conversion = %+v", meta)
	}
}

func TestEPUBImportKeepsOriginal(t *testing.T) {
	for _, tc := range []struct {
		preset epub.Preset
		data   func(*testing.T) []byte
		format string
	}{
		{epub.PresetMarkdown, testutil.BuildTestEPUB, "md"},
		{epub.PresetPlain, testutil.BuildTestEPUB, "txt"},
		{epub.PresetImages, func(t *testing.T) []byte { return testutil.BuildComicTestEPUB(t, 2) }, "images"},
	} {
		t.Run(string(tc.preset), func(t *testing.T) {
			app := newTestApp(t)
			shelfData, _ := app.ShelfManager().GetShelf("default_shelf")
			data := tc.data(t)
			strategy := epub.DefaultStrategy()
			strategy.Preset = tc.preset
			book, err := app.handlers.imports.importEPUB(shelfData, bytes.NewReader(data), int64(len(data)), "Novel.EPUB", "", nil, strategy)
			if err != nil {
				t.Fatal(err)
			}
			sources, err := book.ListSource()
			if err != nil || len(sources) != 2 {
				t.Fatalf("sources = %v, %v; want the original and the readable source", sources, err)
			}
			original, readable := sources[0], sources[1]
			if original.GetMeta().Format != "epub" || readable.GetMeta().Format != tc.format {
				t.Fatalf("formats = %q, %q; want epub, %s", original.GetMeta().Format, readable.GetMeta().Format, tc.format)
			}
			if book.CurrentSource() != readable.ID() || book.GetMeta().Format != tc.format {
				t.Fatalf("current = %q (%s), want the %s source %q", book.CurrentSource(), book.GetMeta().Format, tc.format, readable.ID())
			}
			kept, err := original.OpenAsset("Novel.epub")
			if err != nil {
				t.Fatal(err)
			}
			defer kept.File.Close()
			var got bytes.Buffer
			if _, err := got.ReadFrom(kept.File); err != nil || !bytes.Equal(got.Bytes(), data) {
				t.Fatalf("kept original differs from the upload: %v", err)
			}
		})
	}
}

func TestEPUBParseFailureLeavesNoBook(t *testing.T) {
	app := newTestApp(t)
	shelfData, _ := app.ShelfManager().GetShelf("default_shelf")
	data := []byte("not an epub")
	if _, err := app.handlers.imports.importEPUB(shelfData, bytes.NewReader(data), int64(len(data)), "broken.epub", "", nil, epub.DefaultStrategy()); err == nil {
		t.Fatal("importEPUB accepted a file that is not an EPUB")
	}
	books, err := os.ReadDir(filepath.Join(app.conf.Shelves[0].LibRoot, "books"))
	if err != nil || len(books) != 0 {
		t.Fatalf("books/ after a failed import = %v, %v; want it empty", books, err)
	}
}
