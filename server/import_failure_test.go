package server

import (
	"bytes"
	"log/slog"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"testing"

	"github.com/voilelab/plainshelf/internal/epub"
	"github.com/voilelab/plainshelf/internal/logutil"
	"github.com/voilelab/plainshelf/internal/util"
	"github.com/voilelab/plainshelf/shelf"
)

func TestImportFailureKeepsRawLog(t *testing.T) {
	const raw = "internal/epub.openPackage: not a readable epub archive"
	_, err := epub.Parse(strings.NewReader("not a zip"), 9, epub.Options{})

	var logs bytes.Buffer
	logger := &logutil.Logger{Logger: slog.New(slog.NewTextHandler(&logs, nil))}
	handlers := &importHandlers{apiCore: &apiCore{Logger: logger}}
	handlers.writeImportError(httptest.NewRecorder(), httptest.NewRequest(http.MethodPost, "/", nil),
		&importInputError{cause: err}, shelf.BookFormatEPUB)
	if !strings.Contains(logs.String(), raw) {
		t.Errorf("upload log = %q, want it to keep %q", logs.String(), raw)
	}

	logs.Reset()
	app := newTestApp(t)
	app.Logger.Logger = logger.Logger
	path := filepath.Join(t.TempDir(), "broken.epub")
	if err := os.WriteFile(path, []byte("not a zip"), 0o600); err != nil {
		t.Fatal(err)
	}
	if _, err := app.ImportFromLocalPath("default_shelf", path, nil, ""); err == nil {
		t.Fatal("a broken epub was imported")
	}
	if !strings.Contains(logs.String(), raw) {
		t.Errorf("local import log = %q, want it to keep %q", logs.String(), raw)
	}
}

func TestImportFailureOf(t *testing.T) {
	limit := util.Errorf("%w", util.LimitError("epub exceeds 2000 page limit"))
	for _, tc := range []struct {
		name string
		err  error
		want string
	}{
		{"epub limit", &importInputError{cause: limit}, codeImportContentTooLarge},
		{"comic page type", &importInputError{cause: util.Errorf("%w", epub.ErrPageImageType)}, codeImportNotComic},
		{"storage failure", os.ErrPermission, ""},
	} {
		if got, ok := ImportFailureOf(tc.err); got.Code != tc.want || ok != (tc.want != "") {
			t.Errorf("%s: failure = %+v, %v; want code %q", tc.name, got, ok, tc.want)
		}
	}
}
