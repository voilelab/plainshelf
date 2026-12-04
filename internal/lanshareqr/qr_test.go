package lanshareqr

import (
	"strconv"
	"strings"
	"testing"

	"github.com/voilelab/plainshelf/internal/lanshare"
)

func TestTextBeyondQRCapacity(t *testing.T) {
	root := "http://192.168.1.20:20001/dav/"
	p := lanshare.Payload{V: lanshare.Version, URL: root, Token: strings.Repeat("t", 43)}
	for i := range 60 {
		id := "shelf_" + strconv.Itoa(i)
		p.Shelves = append(p.Shelves, lanshare.Shelf{ID: id, Name: "Shelf " + strconv.Itoa(i), URL: root + id + "/"})
	}
	if _, err := Encode(p); err == nil {
		t.Fatal("Encode accepted a payload past QR capacity")
	}
	text, err := Text(p)
	if err != nil {
		t.Fatal(err)
	}
	got, err := lanshare.Parse(text)
	if err != nil || len(got.Shelves) != 60 {
		t.Fatalf("Parse(Text) = %d shelves, %v; want 60", len(got.Shelves), err)
	}
}
