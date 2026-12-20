package epub

import (
	"bytes"
	"strings"
	"testing"

	"github.com/voilelab/plainshelf/internal/seriesmeta"
	"github.com/voilelab/plainshelf/internal/testutil"
)

const (
	calibreSaga2 = `<meta name="calibre:series" content="Saga"/><meta name="calibre:series_index" content="2"/>`
	epub3Saga15  = `<meta property="belongs-to-collection" id="c1">Saga</meta><meta refines="#c1" property="group-position">1.5</meta>`
)

func TestParseSeries(t *testing.T) {
	for _, tc := range []struct {
		name, meta string
		want       *seriesmeta.Series
	}{
		{"calibre", calibreSaga2, &seriesmeta.Series{Name: "Saga", Index: 2}},
		{"epub3", epub3Saga15, &seriesmeta.Series{Name: "Saga", Index: 1.5}},
		{"epub3 over calibre", calibreSaga2 + epub3Saga15, &seriesmeta.Series{Name: "Saga", Index: 1.5}},
		{"invalid epub3 falls back to calibre", `<meta property="belongs-to-collection" id="c1">Other</meta>` + calibreSaga2, &seriesmeta.Series{Name: "Saga", Index: 2}},
		{"epub3 set is not a series", `<meta property="belongs-to-collection" id="c1">Box</meta><meta refines="#c1" property="collection-type">set</meta><meta refines="#c1" property="group-position">1</meta>`, nil},
		{"epub3 typed series", `<meta property="belongs-to-collection" id="c1">Saga</meta><meta refines="#c1" property="collection-type">series</meta><meta refines="#c1" property="group-position">3</meta>`, &seriesmeta.Series{Name: "Saga", Index: 3}},
		{"name only", `<meta name="calibre:series" content="Saga"/>`, nil},
		{"special index", `<meta name="calibre:series" content="Saga"/><meta name="calibre:series_index" content="Special"/>`, nil},
		{"negative index", `<meta name="calibre:series" content="Saga"/><meta name="calibre:series_index" content="-1"/>`, nil},
		{"empty index", `<meta name="calibre:series" content="Saga"/><meta name="calibre:series_index" content=""/>`, nil},
		{"blank name", `<meta name="calibre:series" content="  "/><meta name="calibre:series_index" content="1"/>`, nil},
		{"epub3 without position", `<meta property="belongs-to-collection" id="c1">Saga</meta>`, nil},
		{"none", "", nil},
	} {
		t.Run(tc.name, func(t *testing.T) {
			archive := testutil.BuildTestEPUBWithMeta(t, tc.meta)
			book, err := Parse(bytes.NewReader(archive), int64(len(archive)), Options{})
			if err != nil {
				t.Fatal(err)
			}
			if (book.Series == nil) != (tc.want == nil) || book.Series != nil && *book.Series != *tc.want {
				t.Fatalf("Series = %+v, want %+v", book.Series, tc.want)
			}
		})
	}
}

func TestParseComicSeries(t *testing.T) {
	entries := comicEntries(t, "", `<img src="p1.png"/>`)
	for i, entry := range entries {
		if entry.name == "OEBPS/content.opf" {
			entries[i].body = strings.Replace(entry.body, "</metadata>", calibreSaga2+"</metadata>", 1)
		}
	}
	comic, err := parseComicEntries(t, entries)
	if err != nil {
		t.Fatal(err)
	}
	if comic.Series == nil || *comic.Series != (seriesmeta.Series{Name: "Saga", Index: 2}) {
		t.Fatalf("Series = %+v", comic.Series)
	}
}
