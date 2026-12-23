package server

import (
	"bytes"
	"errors"
	"mime/multipart"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"testing"

	"github.com/voilelab/plainshelf/internal/testutil"
	"github.com/voilelab/plainshelf/internal/util"
	"github.com/voilelab/plainshelf/shelf"
)

func TestValidateImportFileHeader(t *testing.T) {
	tests := []struct {
		name        string
		filename    string
		contentType string
		wantErr     bool
	}{
		{
			name:        "txt text plain",
			filename:    "book.txt",
			contentType: "text/plain",
		},
		{
			name:        "txt text plain with charset",
			filename:    "book.TXT",
			contentType: "text/plain; charset=utf-8",
		},
		{
			name:        "reject unsupported extension",
			filename:    "book.cbr",
			contentType: "text/plain",
			wantErr:     true,
		},
		{
			name:        "epub with its own media type",
			filename:    "book.epub",
			contentType: "application/epub+zip",
		},
		{
			name:        "epub sent as a generic zip",
			filename:    "book.EPUB",
			contentType: "application/zip",
		},
		{
			name:        "epub sent as an opaque download",
			filename:    "book.epub",
			contentType: "application/octet-stream",
		},
		{
			name:     "epub with no content type",
			filename: "book.epub",
		},
		{
			name:        "reject epub sent as text",
			filename:    "book.epub",
			contentType: "text/plain",
			wantErr:     true,
		},
		{
			name:        "reject non text content type",
			filename:    "book.txt",
			contentType: "application/octet-stream",
			wantErr:     true,
		},
		{
			name:     "reject missing content type",
			filename: "book.txt",
			wantErr:  true,
		},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			header := &multipart.FileHeader{
				Filename: tt.filename,
				Header:   make(map[string][]string),
			}
			if tt.contentType != "" {
				header.Header.Set("Content-Type", tt.contentType)
			}

			message, err := validateImportFileHeader(header)
			if tt.wantErr && err == nil {
				t.Fatal("expected error")
			}
			if !tt.wantErr && err != nil {
				t.Fatalf("unexpected error: %v", err)
			}

			if tt.wantErr {
				if message == "" {
					t.Fatal("rejection returned no client message")
				}
				if strings.Contains(message, "plainshelf/server") {
					t.Fatalf("message = %q, must not name internal packages", message)
				}
			} else if message != "" {
				t.Fatalf("message = %q, want empty when accepted", message)
			}
		})
	}
}

func TestImportMediaTypeMessages(t *testing.T) {
	const (
		cbz      = "book file content type must be application/vnd.comicbook+zip"
		pdf      = "book file content type must be application/pdf"
		epub     = "book file content type must be application/epub+zip"
		text     = "book file content type must be text/plain"
		markdown = "book file content type must be text/markdown or text/plain"
	)
	for _, tt := range []struct{ filename, contentType, want string }{
		{"a.cbz", "", ""},
		{"a.CBZ", "application/vnd.comicbook+zip", ""},
		{"a.cbz", "application/x-cbz", ""},
		{"a.cbz", "application/zip", ""},
		{"a.cbz", "application/octet-stream", ""},
		{"a.cbz", "image/png", cbz},
		{"a.cbz", ";", cbz},
		{"a.pdf", "", ""},
		{"a.pdf", "Application/PDF", ""},
		{"a.pdf", "application/x-pdf", ""},
		{"a.pdf", "application/octet-stream", ""},
		{"a.pdf", "application/zip", pdf},
		{"a.epub", "text/plain", epub},
		{"a.epub", ";", epub},
		{"a.txt", "", text},
		{"a.txt", "text/markdown", text},
		{"a.md", "", ""},
		{"a.md", "text/plain; charset=utf-8", ""},
		{"a.md", "text/markdown", ""},
		{"a.md", "text/x-markdown", ""},
		{"a.md", "application/octet-stream", ""},
		{"a.md", "application/pdf", markdown},
		{"a.cbr", "", "book file must be a .txt, .md, .epub, .cbz or .pdf file"},
	} {
		t.Run(tt.filename+" "+tt.contentType, func(t *testing.T) {
			header := &multipart.FileHeader{Filename: tt.filename, Header: map[string][]string{}}
			header.Header.Set("Content-Type", tt.contentType)
			got, err := validateImportFileHeader(header)
			if got != tt.want || (err != nil) != (tt.want != "") {
				t.Fatalf("message = %q, err = %v; want message %q", got, err, tt.want)
			}
		})
	}
}

func TestBodyTooLargeUsesMaxBytesError(t *testing.T) {
	wrapped := errors.Join(errors.New("parse multipart"), &http.MaxBytesError{Limit: maxImportBodySize})
	if !isRequestBodyTooLarge(wrapped) {
		t.Fatal("expected wrapped http.MaxBytesError to be recognized")
	}
	if isRequestBodyTooLarge(errors.New("http: request body too large")) {
		t.Fatal("plain string-compatible error must not be recognized as MaxBytesError")
	}
}

func TestEPUBImportErrorClassifies(t *testing.T) {
	tests := []struct {
		name         string
		err          error
		wantStatus   int
		wantBody     string
		forbidInBody string
	}{
		{
			name:       "invalid archive is a client error",
			err:        &importInputError{cause: errors.New("broken archive")},
			wantStatus: http.StatusBadRequest,
			wantBody:   "broken archive",
		},
		{
			name:         "storage failure is a generic server error",
			err:          errors.New("disk is full at /private/shelf"),
			wantStatus:   http.StatusInternalServerError,
			wantBody:     "failed to import epub",
			forbidInBody: "/private/shelf",
		},
		{

			name:       "a refused folder is a client error",
			err:        util.Errorf("%w", shelf.ErrInvalidFolder),
			wantStatus: http.StatusBadRequest,
			wantBody:   "invalid folder name",
		},
	}

	app := newTestApp(t)

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			rec := httptest.NewRecorder()
			app.handlers.imports.writeImportError(rec,
				httptest.NewRequest(http.MethodPost, "/api/shelves/s/books/import", nil), tt.err, shelf.BookFormatEPUB)

			if rec.Code != tt.wantStatus {
				t.Fatalf("status = %d, want %d; body = %q", rec.Code, tt.wantStatus, rec.Body.String())
			}
			if !strings.Contains(rec.Body.String(), tt.wantBody) {
				t.Errorf("body = %q, want it to contain %q", rec.Body.String(), tt.wantBody)
			}
			if tt.forbidInBody != "" && strings.Contains(rec.Body.String(), tt.forbidInBody) {
				t.Errorf("body = %q, must not expose %q", rec.Body.String(), tt.forbidInBody)
			}
		})
	}
}

func TestMultipartDefaultContentType(t *testing.T) {
	var body bytes.Buffer
	writer := multipart.NewWriter(&body)
	part, err := writer.CreateFormFile("file", "book.txt")
	if err != nil {
		t.Fatalf("CreateFormFile: %v", err)
	}
	if _, err := part.Write([]byte("hello")); err != nil {
		t.Fatalf("Write: %v", err)
	}
	if err := writer.Close(); err != nil {
		t.Fatalf("Close: %v", err)
	}

	reader := multipart.NewReader(&body, writer.Boundary())
	form, err := reader.ReadForm(32 << 20)
	if err != nil {
		t.Fatalf("ReadForm: %v", err)
	}
	defer form.RemoveAll()

	files := form.File["file"]
	if len(files) != 1 {
		t.Fatalf("expected one file, got %d", len(files))
	}
	if _, err := validateImportFileHeader(files[0]); err == nil {
		t.Fatal("expected default application/octet-stream upload to be rejected")
	}
}

func TestImportLocalPathStripsExtension(t *testing.T) {
	app := newTestApp(t)

	srcPath := filepath.Join(t.TempDir(), "遮天.txt")
	if err := os.WriteFile(srcPath, []byte("第一章\n\n內文。\n"), 0o600); err != nil {
		t.Fatalf("write source book: %v", err)
	}

	book, err := app.ImportFromLocalPath("default_shelf", srcPath, nil, "")
	if err != nil {
		t.Fatalf("ImportFromLocalPath returned error: %v", err)
	}
	if got := book.GetMeta().Title; got != "遮天" {
		t.Fatalf("title = %q, want 遮天", got)
	}
}

func TestImportLocalPathEPUBStrategy(t *testing.T) {
	app := newTestApp(t)

	srcPath := filepath.Join(t.TempDir(), "comic.epub")
	if err := os.WriteFile(srcPath, testutil.BuildComicTestEPUB(t, 2), 0o600); err != nil {
		t.Fatal(err)
	}

	book, err := app.ImportFromLocalPath("default_shelf", srcPath, nil, `{"preset":"images","include_description":true}`)
	if err != nil {
		t.Fatal(err)
	}
	if got := book.GetMeta().Format; got != shelf.BookFormatImages {
		t.Fatalf("format = %q, want images", got)
	}

	if _, err := app.ImportFromLocalPath("default_shelf", srcPath, nil, `{"preset":"custom"}`); err == nil {
		t.Fatal("unknown preset was accepted")
	}

	book, err = app.ImportFromLocalPath("default_shelf", srcPath, nil, "")
	if err != nil {
		t.Fatal(err)
	}
	if got := book.GetMeta().Format; got != shelf.BookFormatMarkdown {
		t.Fatalf("format without a strategy = %q, want the markdown default", got)
	}
}

func TestValidateLocalImportPath(t *testing.T) {
	tmpDir := t.TempDir()
	validPath := filepath.Join(tmpDir, "book.txt")
	if err := os.WriteFile(validPath, []byte("hello"), 0o644); err != nil {
		t.Fatalf("WriteFile: %v", err)
	}
	epubPath := filepath.Join(tmpDir, "book.epub")
	if err := os.WriteFile(epubPath, []byte("PK"), 0o644); err != nil {
		t.Fatalf("WriteFile: %v", err)
	}

	tests := []struct {
		name    string
		input   string
		wantErr bool
	}{
		{name: "valid txt file", input: validPath},
		{name: "trimmed path", input: " " + validPath + " "},
		{name: "valid epub file", input: epubPath},
		{name: "reject empty", input: "", wantErr: true},
		{name: "reject unsupported extension", input: filepath.Join(tmpDir, "book.cbz"), wantErr: true},
		{name: "reject missing file", input: filepath.Join(tmpDir, "absent.epub"), wantErr: true},
		{name: "reject directory", input: tmpDir, wantErr: true},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			_, err := validateLocalImportPath(tt.input)
			if tt.wantErr && err == nil {
				t.Fatal("expected error")
			}
			if !tt.wantErr && err != nil {
				t.Fatalf("unexpected error: %v", err)
			}
		})
	}
}
