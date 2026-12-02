package books_test

import (
	"bytes"
	"fmt"
	"io"
	"math/rand/v2"
	"mime/multipart"
	"net/http"
	"net/textproto"
	"strings"
	"testing"

	"github.com/voilelab/plainshelf/internal/testutil"
	"github.com/voilelab/plainshelf/server/contract/apitest"
)

func TestAPIImportCBZBodyLimit(t *testing.T) {
	for _, tc := range []struct {
		name string
		body int64
		want int
	}{
		{"at limit", apitest.MaxCBZUploadSize, http.StatusBadRequest},
		{"over limit", apitest.MaxCBZUploadSize + 1, http.StatusRequestEntityTooLarge},
	} {
		t.Run(tc.name, func(t *testing.T) {
			t.Setenv("TMPDIR", t.TempDir())
			env := apitest.New(t)
			body, contentType := streamedUpload(t, "big.cbz", "application/zip", tc.body, zeroReader{})
			rec := env.RequestTyped(http.MethodPost, apitest.ShelfURL("books", "import"), contentType, body)
			apitest.AssertStatus(t, rec, tc.want)
			if ids := apitest.ListedBookIDs(t, env); len(ids) != 0 {
				t.Fatalf("refused import left books: %v", ids)
			}
		})
	}
}

func TestAPIImportCBZAboveTextLimit(t *testing.T) {
	t.Setenv("TMPDIR", t.TempDir())
	rng := rand.NewChaCha8([32]byte{})
	entries := map[string][]byte{"1.png": testutil.OnePixelPNG()}
	for i := range 6 {
		filler := make([]byte, 17<<20)
		_, _ = rng.Read(filler)
		entries[fmt.Sprintf("extra/%d.bin", i)] = filler
	}
	archive := testutil.BuildCBZ(t, entries)
	if len(archive) <= apitest.MaxTextUploadSize {
		t.Fatalf("archive is %d bytes, want more than %d", len(archive), apitest.MaxTextUploadSize)
	}
	env := apitest.New(t)
	body, contentType := streamedUpload(t, "big.cbz", "application/zip", 0, bytes.NewReader(archive))
	rec := env.RequestTyped(http.MethodPost, apitest.ShelfURL("books", "import"), contentType, body)
	apitest.AssertStatus(t, rec, http.StatusCreated)
}

func TestAPIImportTextOverTextLimit(t *testing.T) {
	t.Setenv("TMPDIR", t.TempDir())
	env := apitest.New(t)
	body, contentType := streamedUpload(t, "big.txt", apitest.PlainTextContentType, 0, io.LimitReader(repeatByte('x'), apitest.MaxTextUploadSize+1))
	rec := env.RequestTyped(http.MethodPost, apitest.ShelfURL("books", "import"), contentType, body)
	apitest.AssertStatus(t, rec, http.StatusRequestEntityTooLarge)
	if !strings.Contains(rec.Body.String(), "max 100 MB") {
		t.Fatalf("body = %q, want the text limit", rec.Body.String())
	}
	if ids := apitest.ListedBookIDs(t, env); len(ids) != 0 {
		t.Fatalf("refused import left books: %v", ids)
	}
}

func streamedUpload(t *testing.T, filename, mediaType string, total int64, payload io.Reader) (io.Reader, string) {
	t.Helper()
	var buf bytes.Buffer
	w := multipart.NewWriter(&buf)
	header := textproto.MIMEHeader{}
	header.Set("Content-Disposition", fmt.Sprintf(`form-data; name="file"; filename=%q`, filename))
	header.Set("Content-Type", mediaType)
	if _, err := w.CreatePart(header); err != nil {
		t.Fatal(err)
	}
	head := bytes.Clone(buf.Bytes())
	buf.Reset()
	if err := w.Close(); err != nil {
		t.Fatal(err)
	}
	tail := bytes.Clone(buf.Bytes())
	if total > 0 {
		payload = io.LimitReader(payload, total-int64(len(head)+len(tail)))
	}
	return io.MultiReader(bytes.NewReader(head), payload, bytes.NewReader(tail)), w.FormDataContentType()
}

type zeroReader struct{}

func (zeroReader) Read(p []byte) (int, error) {
	clear(p)
	return len(p), nil
}

type repeatByte byte

func (b repeatByte) Read(p []byte) (int, error) {
	for i := range p {
		p[i] = byte(b)
	}
	return len(p), nil
}
