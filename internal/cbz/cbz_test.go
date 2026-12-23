package cbz

import (
	"archive/zip"
	"bytes"
	"fmt"
	"image"
	"image/png"
	"os"
	"reflect"
	"strings"
	"testing"

	"github.com/voilelab/plainshelf/internal/seriesmeta"
)

func TestArchiveLimits(t *testing.T) {
	for _, tc := range []struct {
		name  string
		count int
		size  uint64
		want  string
	}{
		{"entry count", 2001, 0, "2000 entry"},
		{"entry size", 1, maxEntryBytes + 1, "20 MiB"},
		{"total size", 103, maxEntryBytes, "2 GiB"},
	} {
		t.Run(tc.name, func(t *testing.T) {
			var buf bytes.Buffer
			zw := zip.NewWriter(&buf)
			for i := 0; i < tc.count; i++ {
				_, err := zw.CreateRaw(&zip.FileHeader{Name: fmt.Sprintf("%d.txt", i), Method: zip.Store, UncompressedSize64: tc.size})
				if err != nil {
					t.Fatal(err)
				}
			}
			if err := zw.Close(); err != nil {
				t.Fatal(err)
			}
			_, err := Open(bytes.NewReader(buf.Bytes()), int64(buf.Len()))
			if err == nil || !strings.Contains(err.Error(), tc.want) {
				t.Fatalf("err = %v, want %q", err, tc.want)
			}
		})
	}
}

func TestNaturalOrder(t *testing.T) {
	for _, pair := range [][2]string{
		{"2.jpg", "10.jpg"}, {"ch2/10.jpg", "ch10/1.jpg"},
		{"page9.jpg", "page1000000000000000000000000.jpg"},
		{"page001.jpg", "page1.jpg"}, {"PAGE1.JPG", "page1.jpg"},
	} {
		if naturalCompare(pair[0], pair[1]) >= 0 || naturalCompare(pair[1], pair[0]) <= 0 {
			t.Fatalf("order %q", pair)
		}
	}
}

func TestReadEntryBounds(t *testing.T) {
	var buf bytes.Buffer
	zw := zip.NewWriter(&buf)
	w, err := zw.Create("bomb.png")
	if err != nil {
		t.Fatal(err)
	}
	if _, err := w.Write(make([]byte, maxEntryBytes+1)); err != nil {
		t.Fatal(err)
	}
	if err := zw.Close(); err != nil {
		t.Fatal(err)
	}
	zr, err := zip.NewReader(bytes.NewReader(buf.Bytes()), int64(buf.Len()))
	if err != nil {
		t.Fatal(err)
	}
	if _, err := readEntry(zr.File[0]); err == nil || !strings.Contains(err.Error(), "20 MiB") {
		t.Fatalf("err = %v", err)
	}
}

func TestRejectSymlink(t *testing.T) {
	var buf bytes.Buffer
	zw := zip.NewWriter(&buf)
	header := &zip.FileHeader{Name: ".hidden/link.jpg"}
	header.SetMode(os.ModeSymlink | 0777)
	if _, err := zw.CreateHeader(header); err != nil {
		t.Fatal(err)
	}
	if err := zw.Close(); err != nil {
		t.Fatal(err)
	}
	_, err := Open(bytes.NewReader(buf.Bytes()), int64(buf.Len()))
	if err == nil || !strings.Contains(err.Error(), "not a regular file") {
		t.Fatalf("err = %v", err)
	}
}

func TestParseComicInfo(t *testing.T) {
	for _, tc := range []struct {
		name, info string
		want       comicMeta
	}{
		{"title is trimmed", `<Title>  Saga  </Title>`, comicMeta{Title: "Saga"}},
		{"writer split on commas", `<Writer>A, B ,, </Writer>`, comicMeta{Authors: []string{"A", "B"}}},
		{"manga right to left", `<Manga> YesAndRightToLeft </Manga>`, comicMeta{Direction: "rtl"}},
		{"manga yes is left to right", `<Manga>Yes</Manga>`, comicMeta{}},
		{"series and number", `<Series>Saga</Series><Number>3</Number>`, comicMeta{Series: &seriesmeta.Series{Name: "Saga", Index: 3}}},
		{"fractional number", `<Series> Saga </Series><Number>1.5</Number>`, comicMeta{Series: &seriesmeta.Series{Name: "Saga", Index: 1.5}}},
		{"series without number", `<Series>Saga</Series>`, comicMeta{}},
		{"special number", `<Series>Saga</Series><Number>Special</Number>`, comicMeta{}},
		{"negative number", `<Series>Saga</Series><Number>-1</Number>`, comicMeta{}},
		{"empty number", `<Series>Saga</Series><Number></Number>`, comicMeta{}},
		{"blank series", `<Series> </Series><Number>1</Number>`, comicMeta{}},
		{"empty", ``, comicMeta{}},
	} {
		t.Run(tc.name, func(t *testing.T) {
			got, err := parseComicInfo([]byte("<ComicInfo>" + tc.info + "</ComicInfo>"))
			if err != nil {
				t.Fatal(err)
			}
			if !reflect.DeepEqual(got, tc.want) {
				t.Fatalf("parseComicInfo = %+v, want %+v", got, tc.want)
			}
		})
	}
}

func TestParseComicInfoMalformed(t *testing.T) {
	_, err := parseComicInfo([]byte("<ComicInfo>"))
	if err == nil || !strings.Contains(err.Error(), "invalid ComicInfo.xml") {
		t.Fatalf("err = %v, want invalid ComicInfo.xml", err)
	}
}

func TestOpenSkipsHiddenComicInfo(t *testing.T) {
	info := []byte("<ComicInfo><Title>Hidden</Title></ComicInfo>")
	for _, name := range []string{".meta/ComicInfo.xml", "__MACOSX/ComicInfo.xml"} {
		t.Run(name, func(t *testing.T) {
			archive := buildZip(t, map[string][]byte{"1.png": onePixelPNG(t), name: info})
			book, err := Open(bytes.NewReader(archive), int64(len(archive)))
			if err != nil {
				t.Fatal(err)
			}
			if book.Title != "" {
				t.Fatalf("Title = %q, want the hidden ComicInfo.xml ignored", book.Title)
			}
		})
	}
}

func TestOpenCopiesComicInfo(t *testing.T) {
	archive := buildZip(t, map[string][]byte{
		"1.png":         onePixelPNG(t),
		"ComicInfo.xml": []byte("<ComicInfo><Title>T</Title><Writer>A</Writer><Manga>YesAndRightToLeft</Manga><Series>S</Series><Number>2</Number></ComicInfo>"),
	})
	book, err := Open(bytes.NewReader(archive), int64(len(archive)))
	if err != nil {
		t.Fatal(err)
	}
	got := comicMeta{Title: book.Title, Authors: book.Authors, Direction: book.Direction, Series: book.Series}
	want := comicMeta{Title: "T", Authors: []string{"A"}, Direction: "rtl", Series: &seriesmeta.Series{Name: "S", Index: 2}}
	if !reflect.DeepEqual(got, want) {
		t.Fatalf("Open metadata = %+v, want %+v", got, want)
	}
}

func buildZip(t *testing.T, entries map[string][]byte) []byte {
	t.Helper()
	var buf bytes.Buffer
	zw := zip.NewWriter(&buf)
	for name, body := range entries {
		w, err := zw.Create(name)
		if err != nil {
			t.Fatal(err)
		}
		if _, err := w.Write(body); err != nil {
			t.Fatal(err)
		}
	}
	if err := zw.Close(); err != nil {
		t.Fatal(err)
	}
	return buf.Bytes()
}

func onePixelPNG(t *testing.T) []byte {
	t.Helper()
	var buf bytes.Buffer
	if err := png.Encode(&buf, image.NewGray(image.Rect(0, 0, 1, 1))); err != nil {
		t.Fatal(err)
	}
	return buf.Bytes()
}

func TestOpenMergesComicInfoFiles(t *testing.T) {
	archive := buildZip(t, map[string][]byte{
		"1.png":           onePixelPNG(t),
		"a/ComicInfo.xml": []byte("<ComicInfo><Title>First</Title><Writer>A</Writer><Manga>YesAndRightToLeft</Manga></ComicInfo>"),
		"b/ComicInfo.xml": []byte("<ComicInfo><Title>Second</Title><Writer>B</Writer></ComicInfo>"),
	})
	book, err := Open(bytes.NewReader(archive), int64(len(archive)))
	if err != nil {
		t.Fatal(err)
	}
	if book.Title != "Second" || !reflect.DeepEqual(book.Authors, []string{"A", "B"}) || book.Direction != "rtl" {
		t.Fatalf("book = %+v, want the last title, authors from both files, and rtl kept", book)
	}
}
