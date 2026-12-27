package server

import (
	"bytes"
	"encoding/json/jsontext"
	"encoding/json/v2"
	"errors"
	"log/slog"
	"maps"
	"net/http"
	"net/http/httptest"
	"regexp"
	"slices"
	"strings"
	"testing"
	"time"

	"github.com/voilelab/plainshelf/internal/fsutil"
	"github.com/voilelab/plainshelf/internal/logutil"
	"github.com/voilelab/plainshelf/internal/taskutil"
	"github.com/voilelab/plainshelf/internal/util"
	"github.com/voilelab/plainshelf/shelf"
)

func TestAPIErrorForKnownSentinels(t *testing.T) {
	tests := []struct {
		name           string
		err            error
		wantStatus     int
		wantMessage    string
		wantRetryAfter string
	}{
		{
			name:        "invalid identifier key",
			err:         shelf.ErrInvalidIdentifierKey,
			wantStatus:  http.StatusBadRequest,
			wantMessage: "identifier key cannot be empty",
		},
		{
			name:        "invalid language tag",
			err:         shelf.ErrInvalidLanguageTag,
			wantStatus:  http.StatusBadRequest,
			wantMessage: "language must be a BCP 47 tag",
		},
		{
			name:        "invalid folder",
			err:         shelf.ErrInvalidFolder,
			wantStatus:  http.StatusBadRequest,
			wantMessage: "invalid folder name",
		},
		{
			name:        "ignored folder name",
			err:         shelf.ErrIgnoredFolderName,
			wantStatus:  http.StatusBadRequest,
			wantMessage: "invalid folder name: this name is skipped by the shelf scanner, so a folder named this way would not stay visible",
		},
		{

			name:        "ignored folder name with a reason",
			err:         &shelf.IgnoredFolderNameError{Folder: "@eaDir", Reason: "Synology index and thumbnail sidecar"},
			wantStatus:  http.StatusBadRequest,
			wantMessage: `invalid folder name: this shelf skips "@eaDir" while scanning (Synology index and thumbnail sidecar), so a folder named this way would not stay visible`,
		},
		{
			name:        "ignored folder name a shelf did not explain",
			err:         &shelf.IgnoredFolderNameError{Folder: "Thumbs"},
			wantStatus:  http.StatusBadRequest,
			wantMessage: `invalid folder name: this shelf skips "Thumbs" while scanning, so a folder named this way would not stay visible`,
		},
		{

			name: "malformed metadata names the file and the member",
			err: &shelf.MalformedMetadataError{
				File: "books/Dune.bookpkg/book.json",
				Err:  errors.New(`duplicate object member name "title"`),
			},
			wantStatus:  http.StatusConflict,
			wantMessage: `books/Dune.bookpkg/book.json is not valid JSON: duplicate object member name "title"; repair the file and try again`,
		},
		{
			name:           "shelf initializing",
			err:            shelf.ErrShelfInitializing,
			wantStatus:     http.StatusServiceUnavailable,
			wantMessage:    "shelf is initializing, please retry shortly",
			wantRetryAfter: "3",
		},
		{
			name:        "shelf locked",
			err:         shelf.ErrShelfLocked,
			wantStatus:  http.StatusConflict,
			wantMessage: "the shelf is open in another process; close it there, then open the shelf again",
		},
		{
			name: "shelf locked names the holder",
			err: &shelf.ShelfLockedError{
				LockPath: "/mnt/nas/shelf/app/library.lock",
				Holder:   &shelf.LockHolder{Host: "nas-reader", PID: 4242, Acquired: time.Date(2026, 12, 20, 9, 30, 0, 0, time.UTC)},
			},
			wantStatus: http.StatusConflict,
			wantMessage: "the shelf is open in another process: /mnt/nas/shelf/app/library.lock is held by PID 4242 on nas-reader, since 2026-12-20T09:30:00Z. " +
				"Close PlainShelf on that machine, then open the shelf again. " +
				"If that machine no longer runs PlainShelf, the network drive may still hold its lock: " +
				"wait for the drive to drop the old connection, or end that session on the NAS or file server. " +
				"Do not delete the lock file while another process holds it.",
		},
		{
			name:        "shelf lock unsupported",
			err:         &shelf.LockUnsupportedError{LockPath: "/mnt/nas/shelf/app/library.lock", Err: errors.ErrUnsupported},
			wantStatus:  http.StatusServiceUnavailable,
			wantMessage: "the shelf's filesystem does not support file locks: locking /mnt/nas/shelf/app/library.lock failed (unsupported operation). Mount the share with lock support, or set lock_mode: none and make sure only one PlainShelf writes to this shelf.",
		},
		{
			name:        "book not found",
			err:         shelf.ErrBookNotFound,
			wantStatus:  http.StatusNotFound,
			wantMessage: "book not found",
		},
		{
			name:        "trashed book not found",
			err:         shelf.ErrTrashedBookNotFound,
			wantStatus:  http.StatusNotFound,
			wantMessage: "trashed book not found",
		},
		{
			name:        "source not found",
			err:         shelf.ErrSourceNotFound,
			wantStatus:  http.StatusNotFound,
			wantMessage: "source not found",
		},
		{
			name:        "read-only shelf",
			err:         fsutil.ErrReadOnly,
			wantStatus:  http.StatusConflict,
			wantMessage: "shelf is opened read-only; this PlainShelf instance cannot modify it",
		},
		{
			name:        "unsupported book schema version",
			err:         shelf.ErrUnsupportedBookSchemaVersion,
			wantStatus:  http.StatusConflict,
			wantMessage: "book uses a newer on-disk format than this PlainShelf build supports; upgrade PlainShelf to modify it",
		},
		{
			name:        "unsupported trash schema version",
			err:         shelf.ErrUnsupportedTrashSchemaVersion,
			wantStatus:  http.StatusConflict,
			wantMessage: "trashed book uses a newer on-disk format than this PlainShelf build supports; upgrade PlainShelf to modify it",
		},
		{
			name:           "worker busy",
			err:            taskutil.ErrWorkerBusy,
			wantStatus:     http.StatusServiceUnavailable,
			wantMessage:    "background worker is busy",
			wantRetryAfter: "5",
		},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {

			wrapped := util.Errorf("%w", tt.err)

			resp, ok := apiErrorFor(wrapped)
			if !ok {
				t.Fatalf("apiErrorFor(%v) not found in table", tt.err)
			}
			if resp.status != tt.wantStatus {
				t.Errorf("status = %d, want %d", resp.status, tt.wantStatus)
			}
			if resp.message != tt.wantMessage {
				t.Errorf("message = %q, want %q", resp.message, tt.wantMessage)
			}
			if resp.retryAfter != tt.wantRetryAfter {
				t.Errorf("retryAfter = %q, want %q", resp.retryAfter, tt.wantRetryAfter)
			}
		})
	}
}

func TestWriteErrSendsRetryAfterHeader(t *testing.T) {
	app := newTestApp(t)

	rec := httptest.NewRecorder()
	app.handlers.core.writeErr(rec, httptest.NewRequest(http.MethodPost, "/api/shelves/s/trash", nil),
		util.Errorf("%w", taskutil.ErrWorkerBusy), "failed to restore trashed book")

	if rec.Code != http.StatusServiceUnavailable {
		t.Fatalf("status = %d, want %d", rec.Code, http.StatusServiceUnavailable)
	}
	if got := rec.Header().Get("Retry-After"); got != "5" {
		t.Fatalf("Retry-After = %q, want %q", got, "5")
	}
	got := decodeErrorEnvelope(t, rec)
	if got.Code != "WORKER_BUSY" {
		t.Fatalf("code = %q, want %q", got.Code, "WORKER_BUSY")
	}
	if got.Message != "background worker is busy" {
		t.Fatalf("message = %q, want the worker-busy message", got.Message)
	}
}

func TestWriteErrLogsMappedUnavailable(t *testing.T) {
	var buf bytes.Buffer
	core := &apiCore{Logger: &logutil.Logger{Logger: slog.New(slog.NewTextHandler(&buf, nil))}}
	req := httptest.NewRequest(http.MethodPost, "/api/shelves/s/downloads/b", nil)
	req = req.WithContext(logutil.WithRequestID(req.Context(), "AQFKZ5AJ"))

	cause := util.Errorf("webdav: PROPFIND: connection refused: %w", fsutil.ErrSourceUnavailable)
	core.writeErr(httptest.NewRecorder(), req, cause, "failed to download book")

	logged := buf.String()
	for _, want := range []string{"request_id=AQFKZ5AJ", "code=SOURCE_UNAVAILABLE", "connection refused"} {
		if !strings.Contains(logged, want) {
			t.Fatalf("log = %q, want it to contain %q", logged, want)
		}
	}
}

func TestWriteErrSkipsLogForRetryAfter(t *testing.T) {
	var buf bytes.Buffer
	core := &apiCore{Logger: &logutil.Logger{Logger: slog.New(slog.NewTextHandler(&buf, nil))}}

	core.writeErr(httptest.NewRecorder(), httptest.NewRequest(http.MethodGet, "/api/shelves/s/books", nil),
		util.Errorf("%w", shelf.ErrShelfInitializing), "failed to list books")

	if buf.Len() != 0 {
		t.Fatalf("log = %q, want nothing for a retryable state", buf.String())
	}
}

func TestWriteErrHidesUnknownError(t *testing.T) {
	app := newTestApp(t)

	rec := httptest.NewRecorder()
	app.handlers.core.writeErr(rec, httptest.NewRequest(http.MethodPost, "/api/shelves/s/trash", nil),
		errors.New("disk offline at /srv/secret-mount"), "failed to restore trashed book")

	if rec.Code != http.StatusInternalServerError {
		t.Fatalf("status = %d, want %d", rec.Code, http.StatusInternalServerError)
	}
	got := decodeErrorEnvelope(t, rec)
	if got.Code != "INTERNAL" {
		t.Fatalf("code = %q, want %q", got.Code, "INTERNAL")
	}
	if got.Message != "failed to restore trashed book" {
		t.Fatalf("message = %q, want the fallback message", got.Message)
	}
	if body := rec.Body.String(); strings.Contains(body, "secret-mount") {
		t.Fatalf("body = %q, must not leak the underlying error", body)
	}
}

func decodeErrorEnvelope(t *testing.T, rec *httptest.ResponseRecorder) apiErrorDetail {
	t.Helper()

	var body apiErrorBody
	if err := json.Unmarshal(rec.Body.Bytes(), &body); err != nil {
		t.Fatalf("decode error body %q: %v", rec.Body.String(), err)
	}
	return body.Error
}

func TestAPIErrorForExcludesTaskChainRunning(t *testing.T) {
	if _, ok := apiErrorFor(util.Errorf("%w", taskutil.ErrTaskChainRunning)); ok {
		t.Fatal("ErrTaskChainRunning must not be in the table; the task handlers answer it with a JSON body")
	}
}

func TestAPIIgnoredFolderErrorPriority(t *testing.T) {
	if !errors.Is(shelf.ErrIgnoredFolderName, shelf.ErrInvalidFolder) {
		t.Fatal("ErrIgnoredFolderName must stay an ErrInvalidFolder for callers that only classify folder errors")
	}

	resp, ok := apiErrorFor(util.Errorf("%w", shelf.ErrIgnoredFolderName))
	if !ok {
		t.Fatal("apiErrorFor(ErrIgnoredFolderName) not found in table")
	}
	if resp.message == "invalid folder name" {
		t.Fatalf("message = %q, want the ignored-name explanation; the entry must precede ErrInvalidFolder", resp.message)
	}
}

func TestAPIErrorCodeListIsPinned(t *testing.T) {
	want := []string{
		"INVALID_IDENTIFIER_KEY",
		"INVALID_STAR",
		"INVALID_LANGUAGE_TAG",
		"INVALID_SERIES",
		"INVALID_BOOK_FORMAT",
		"BOOK_FORMAT_READ_ONLY",
		"IGNORED_FOLDER_NAME",
		"INVALID_FOLDER",
		"FOLDER_NOT_FOUND",
		"INVALID_FOLDER_ICON",
		"FOLDER_META_CONFLICT",
		"FOLDER_META_NOT_WRITABLE",
		"INVALID_IGNORED_DIR",
		"SHELF_CONFIG_CONFLICT",
		"SHELF_CONFIG_NOT_WRITABLE",
		"SHELF_CONFIG_TOO_LARGE",
		"SHELF_INITIALIZING",
		"SHELF_LOCKED",
		"SHELF_LOCK_UNSUPPORTED",
		"BOOK_NOT_FOUND",
		"BOOK_ID_CONFLICT",
		"TRASHED_BOOK_NOT_FOUND",
		"SOURCE_NOT_FOUND",
		"INVALID_PAGE_LIST",
		"INVALID_PAGE_DIRECTION",
		"NOT_IMAGE_SOURCE",
		"PAGE_LIST_CONFLICT",
		"BOOK_META_CONFLICT",
		"INVALID_PAGE_POSITION",
		"INVALID_ASSET_NAME",
		"ASSET_NOT_FOUND",
		"FILE_SOURCE_READ_ONLY",
		"NOT_ARCHIVE_SOURCE",
		"ARCHIVE_NOT_CURRENT",
		"FILE_NOT_CURRENT",
		"BOOK_LINK_NOT_INSIDE",
		"SOURCE_UNAUTHORIZED",
		"NOT_A_SHELF",
		"BOOK_NOT_DOWNLOADED",
		"SOURCE_UNAVAILABLE",
		"DOWNLOAD_UNSUPPORTED",
		"SHELF_READ_ONLY",
		"UNSUPPORTED_BOOK_SCHEMA_VERSION",
		"UNSUPPORTED_SOURCE_SCHEMA_VERSION",
		"UNSUPPORTED_TRASH_SCHEMA_VERSION",
		"MALFORMED_METADATA",
		"EXTERNAL_IMAGE_NOT_IN_SOURCE",
		"EXTERNAL_IMAGE_INVALID_URL",
		"EXTERNAL_IMAGE_BLOCKED",
		"EXTERNAL_IMAGE_NOT_FOUND",
		"EXTERNAL_IMAGE_REFUSED",
		"EXTERNAL_IMAGE_TIMEOUT",
		"EXTERNAL_IMAGE_UNREACHABLE",
		"EXTERNAL_IMAGE_TOO_LARGE",
		"EXTERNAL_IMAGE_UNSUPPORTED_TYPE",
		"WORKER_BUSY",
	}

	got := make([]string, 0, len(apiErrorTable))
	for _, entry := range apiErrorTable {
		got = append(got, entry.response.code)
	}

	if !slices.Equal(got, want) {
		t.Fatalf("codes =\n\t%q\nwant\n\t%q", got, want)
	}

	for _, code := range []string{codeInternal, codeUnknown} {
		if slices.Contains(want, code) {
			t.Errorf("code %q is both a table entry and a fallback", code)
		}
	}
}

func TestAPIErrorCodesAreUniqueAndWellFormed(t *testing.T) {
	wellFormed := regexp.MustCompile(`^[A-Z][A-Z0-9_]*$`)

	seen := map[string]error{}
	for _, entry := range apiErrorTable {
		code := entry.response.code
		if !wellFormed.MatchString(code) {
			t.Errorf("code %q for %v is not SCREAMING_SNAKE", code, entry.sentinel)
		}
		if other, dup := seen[code]; dup {
			t.Errorf("code %q is shared by %v and %v", code, other, entry.sentinel)
		}
		seen[code] = entry.sentinel
	}
}

func TestIgnoredFolderNameErrorCode(t *testing.T) {
	tableEntry, ok := apiErrorFor(util.Errorf("%w", shelf.ErrIgnoredFolderName))
	if !ok {
		t.Fatal("apiErrorFor(ErrIgnoredFolderName) not found in table")
	}

	specific, ok := apiErrorFor(&shelf.IgnoredFolderNameError{Folder: "@eaDir"})
	if !ok {
		t.Fatal("apiErrorFor(*IgnoredFolderNameError) not matched")
	}

	if specific.code != tableEntry.code {
		t.Fatalf("code = %q, want the table's %q: the richer message is the same "+
			"refusal, so a client cannot be made to switch on two codes for it",
			specific.code, tableEntry.code)
	}
}

func TestMalformedMetadataErrorCode(t *testing.T) {
	tableEntry, ok := apiErrorFor(util.Errorf("%w", shelf.ErrMalformedMetadata))
	if !ok {
		t.Fatal("apiErrorFor(ErrMalformedMetadata) not found in table")
	}

	specific, ok := apiErrorFor(&shelf.MalformedMetadataError{File: "shelf.json", Err: errors.New("boom")})
	if !ok {
		t.Fatal("apiErrorFor(*MalformedMetadataError) not matched")
	}

	if specific.code != tableEntry.code {
		t.Fatalf("code = %q, want the table's %q", specific.code, tableEntry.code)
	}
}

func TestWriteErrStatusUnknownVsInternal(t *testing.T) {
	app := newTestApp(t)

	tests := []struct {
		name   string
		status int
		want   string
	}{
		{"caller error", http.StatusBadRequest, codeUnknown},
		{"caller conflict", http.StatusConflict, codeUnknown},
		{"server error", http.StatusInternalServerError, codeInternal},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			rec := httptest.NewRecorder()
			app.handlers.core.writeErrStatus(rec, httptest.NewRequest(http.MethodGet, "/api/meta", nil),
				errors.New("unnamed"), "fallback", tt.status)

			if rec.Code != tt.status {
				t.Fatalf("status = %d, want %d", rec.Code, tt.status)
			}
			if got := decodeErrorEnvelope(t, rec).Code; got != tt.want {
				t.Fatalf("code = %q, want %q", got, tt.want)
			}
		})
	}
}

func TestWriteErrBodyShape(t *testing.T) {
	app := newTestApp(t)

	rec := httptest.NewRecorder()
	app.handlers.core.writeErr(rec, httptest.NewRequest(http.MethodGet, "/api/meta", nil),
		util.Errorf("%w", shelf.ErrBookNotFound), "unused")

	if got := rec.Header().Get("Content-Type"); got != "application/json; charset=utf-8" {
		t.Fatalf("Content-Type = %q, want the JSON content type", got)
	}

	var raw map[string]jsontext.Value
	if err := json.Unmarshal(rec.Body.Bytes(), &raw); err != nil {
		t.Fatalf("decode %q: %v", rec.Body.String(), err)
	}
	if len(raw) != 1 {
		t.Fatalf("top-level keys = %v, want only \"error\"", slices.Sorted(maps.Keys(raw)))
	}

	var detail map[string]any
	if err := json.Unmarshal(raw["error"], &detail); err != nil {
		t.Fatalf("decode error object: %v", err)
	}
	if _, present := detail["incident"]; present {
		t.Errorf("incident is present for a request that carries no ID: %v", detail)
	}
}
