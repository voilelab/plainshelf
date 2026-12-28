package fb2

import (
	"archive/zip"
	"bytes"
	"encoding/base64"
	"errors"
	"slices"
	"strings"
	"testing"

	"github.com/voilelab/plainshelf/internal/epub"
	"github.com/voilelab/plainshelf/internal/testutil"
	"golang.org/x/text/encoding"
	"golang.org/x/text/encoding/charmap"
	"golang.org/x/text/encoding/unicode"
)

var markdown = epub.DefaultStrategy()

func parse(t *testing.T, data []byte) *epub.Book {
	t.Helper()
	book, err := Parse(bytes.NewReader(data), int64(len(data)), markdown.ParseOptions())
	if err != nil {
		t.Fatal(err)
	}
	return book
}

func render(t *testing.T, data []byte) string {
	t.Helper()
	return epub.Render(parse(t, data), epub.Strategy{Preset: epub.PresetMarkdown}).Text
}

func document(body, rest string) []byte {
	return []byte(`<FictionBook xmlns:l="x"><description><title-info><book-title>T</book-title></title-info></description>` +
		body + rest + `</FictionBook>`)
}

func zipOf(t *testing.T, names []string, data []byte) []byte {
	t.Helper()
	var b bytes.Buffer
	w := zip.NewWriter(&b)
	for _, name := range names {
		entry, err := w.Create(name)
		if err != nil {
			t.Fatal(err)
		}
		if _, err := entry.Write(data); err != nil {
			t.Fatal(err)
		}
	}
	if err := w.Close(); err != nil {
		t.Fatal(err)
	}
	return b.Bytes()
}

func TestParseMetadata(t *testing.T) {
	book := parse(t, testutil.BuildTestFB2(t))
	if book.Title != "North Road" || book.Language != "en" || book.Description != "A short trip." ||
		!slices.Equal(book.Authors, []string{"Anna Petrova"}) {
		t.Fatalf("metadata = %+v", book)
	}
	if book.Series == nil || book.Series.Name != "Roads" || book.Series.Index != 2 {
		t.Fatalf("series = %+v, want Roads 2", book.Series)
	}
	if !bytes.Equal(book.Cover, testutil.OnePixelPNG()) || book.CoverExt != ".png" {
		t.Fatalf("cover = %d bytes %q, want the PNG", len(book.Cover), book.CoverExt)
	}
}

func TestRenderMarkdown(t *testing.T) {
	const want = `# T

## Departure

She was *very* **late**.

![A map](assets/img-0001.png)

The train left.

## Arrival

It rained.`
	data := bytes.Replace(testutil.BuildTestFB2(t), []byte("North Road"), []byte("T"), 2)
	if got := render(t, data); got != want {
		t.Fatalf("text = %q, want %q", got, want)
	}
}

func TestRenderStructure(t *testing.T) {
	for _, tt := range []struct{ name, body, want string }{
		{"nested sections", `<body><section><title><p>Part</p><p>One</p></title><section><title><p>Ch 1</p></title><p>a</p></section><section><p>b</p></section></section></body>`,
			"## Part One\n\n## Ch 1\n\na\n\nb"},
		{"untitled sections", `<body><section><p>a</p></section><section><section><p>b</p></section><section><p>c</p></section></section></body>`,
			"## Part 1\n\na\n\n## Part 2\n\nb\n\nc"},
		{"front matter", `<body><title><p>T</p></title><epigraph><p>q</p><text-author>w</text-author></epigraph><section><title><p>1</p></title><p>a</p></section></body>`,
			"## T\n\nq\n\nw\n\n## 1\n\na"},
		{"body title", `<body><title><p>Other</p></title><section><p>a</p></section></body>`, "## Other\n\n## Part 2\n\na"},
		{"blocks", `<body><section><title><p>1</p></title><subtitle>s</subtitle><poem><title><p>pt</p></title><stanza><v>l1</v><v>l2</v></stanza></poem><cite><p>c</p></cite><p><style name="x">kept</style></p></section></body>`,
			"## 1\n\n**s**\n\n**pt**\n\nl1\n\nl2\n\nc\n\nkept"},
		{"table", `<body><section><title><p>1</p></title><table><tr><th>a</th><td>b</td></tr></table></section></body>`, "## 1\n\na b"},
		{"notes", `<body><section><title><p>1</p></title><p>x<a l:href="#n">[1]</a></p></section></body><body name="notes"><section><title><p>1</p></title><p>note</p></section></body>`,
			"## 1\n\nx[1]\n\n## Notes\n\n**1**\n\nnote"},
		{"bare text and entities", `<body><section><title><p>1</p></title>a&nbsp;&mdash;&nbsp;b</section></body>`, "## 1\n\na — b"},
	} {
		t.Run(tt.name, func(t *testing.T) {
			if got := render(t, document(tt.body, "")); got != "# T\n\n"+tt.want {
				t.Fatalf("text = %q, want %q", got, tt.want)
			}
		})
	}
}

func TestParseImages(t *testing.T) {
	png := base64.StdEncoding.EncodeToString(testutil.OnePixelPNG())
	rest := `<binary id="ok" content-type="image/jpeg">` + png[:10] + "\n  " + png[10:] + `</binary>` +
		`<binary id="svg">` + base64.StdEncoding.EncodeToString([]byte("<svg/>")) + `</binary><binary id="bad">!!</binary>`
	book := parse(t, document(`<body><section><title><p>1<image l:href="#ok"/></p></title><p>a <image l:href="#ok"/> b</p>`+
		`<image l:href="#svg"/><image l:href="#bad"/><image l:href="#bad"/><image l:href="#missing"/></section></body>`, rest))
	if len(book.Images) != 1 || book.Images[0].Name != "img-0001.png" || book.DroppedImages != 2 {
		t.Fatalf("images = %d, dropped = %d; want one PNG stored and two dropped", len(book.Images), book.DroppedImages)
	}
	if got := strings.Count(book.Chapters[0].Text, "assets/img-0001.png"); got != 2 {
		t.Fatalf("text = %q, want the title and inline image linked", book.Chapters[0].Text)
	}
}

func TestParseEncodings(t *testing.T) {
	const text = "Война и мир"
	for _, tt := range []struct {
		label   string
		charset encoding.Encoding
	}{
		{"windows-1251", charmap.Windows1251},
		{"KOI8-R", charmap.KOI8R},
		{"utf-16", unicode.UTF16(unicode.LittleEndian, unicode.UseBOM)},
		{"utf-8", unicode.UTF8BOM},
	} {
		t.Run(tt.label, func(t *testing.T) {
			source := `<?xml version="1.0" encoding="` + tt.label + `"?>` +
				string(document(`<body><section><title><p>`+text+`</p></title><p>`+text+`</p></section></body>`, ""))
			data, err := tt.charset.NewEncoder().Bytes([]byte(source))
			if err != nil {
				t.Fatal(err)
			}
			if chapter := parse(t, data).Chapters[0]; chapter.Title != text || chapter.Text != text {
				t.Fatalf("chapter = %+v, want %q", chapter, text)
			}
		})
	}
}

func TestParseZip(t *testing.T) {
	data := zipOf(t, []string{"readme.txt", "dir/Novel.FB2"}, testutil.BuildTestFB2(t))
	if book := parse(t, data); book.Title != "North Road" {
		t.Fatalf("title = %q, want the zipped book", book.Title)
	}
}

func TestParseRefuses(t *testing.T) {
	valid := testutil.BuildTestFB2(t)
	for _, tt := range []struct {
		name string
		data []byte
		want error
	}{
		{"empty", nil, errNotFB2},
		{"other root", []byte("<html/>"), errNotFB2},
		{"truncated", valid[:len(valid)/2], nil},
		{"unknown encoding", []byte(`<?xml version="1.0" encoding="nope"?><FictionBook/>`), nil},
		{"no text", document("<body/>", ""), errNoText},
		{"broken zip", []byte("PK\x03\x04junk"), nil},
		{"zip without fb2", zipOf(t, []string{"a.txt"}, valid), errNoEntry},
		{"zip with two books", zipOf(t, []string{"a.fb2", "b.fb2"}, valid), errManyBooks},
		{"deep nesting", []byte("<FictionBook>" + strings.Repeat("<section>", maxDepth)), errTooComplex},
		{"many nodes", []byte("<FictionBook>" + strings.Repeat("<p/>", maxNodes)), errTooComplex},
		{"zip bomb", zipOf(t, []string{"a.fb2"}, append([]byte("<FictionBook>"), bytes.Repeat([]byte(" "), maxDocumentBytes)...)), errTooLarge},
	} {
		t.Run(tt.name, func(t *testing.T) {
			_, err := Parse(bytes.NewReader(tt.data), int64(len(tt.data)), markdown.ParseOptions())
			if err == nil || tt.want != nil && !errors.Is(err, tt.want) {
				t.Fatalf("err = %v, want %v", err, tt.want)
			}
		})
	}
}

func FuzzParse(f *testing.F) {
	f.Add([]byte(`<?xml version="1.0" encoding="windows-1251"?><FictionBook><body><section><title><p>a</p></title><p>b</p></section></body></FictionBook>`))
	f.Add(document(`<body name="notes"><title><p><image href="#i"/></p></title><section><subtitle>s</subtitle><poem><title><p>t</p></title></poem></section></body><body name="ж"/>`,
		`<binary id="i">iVBORw0KGgo=</binary>`))
	f.Add([]byte("PK\x03\x04"))
	f.Fuzz(func(t *testing.T, data []byte) {
		book, err := Parse(bytes.NewReader(data), int64(len(data)), markdown.ParseOptions())
		if err != nil {
			return
		}
		if len(book.Chapters) == 0 {
			t.Fatal("Parse returned a book without chapters")
		}
		epub.Render(book, markdown)
	})
}
