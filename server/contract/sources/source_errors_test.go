package sources_test

import (
	"bytes"
	"encoding/json/v2"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"slices"
	"strings"
	"testing"

	"github.com/voilelab/plainshelf/internal/jsonopt"
	"github.com/voilelab/plainshelf/server/contract/apitest"
	"github.com/voilelab/plainshelf/shelf"
)

const futureBookMessage = "book uses a newer on-disk format than this PlainShelf build supports; upgrade PlainShelf to modify it"

const futureSourceMessage = "source uses a newer on-disk format than this PlainShelf build supports; upgrade PlainShelf to modify it"

func sourceDirs(t *testing.T, env *apitest.Env, bookID string) []string {
	t.Helper()

	dir := filepath.Join(filepath.Dir(env.BookMetaPath(t, bookID)), shelf.SourcesFolder)
	entries, err := os.ReadDir(dir)
	if err != nil {
		t.Fatalf("read %s: %v", dir, err)
	}
	var names []string
	for _, entry := range entries {
		names = append(names, entry.Name())
	}
	return names
}

func bumpSourceSchema(t *testing.T, env *apitest.Env, bookID, sourceID string) (metaPath string, onDisk []byte) {
	t.Helper()

	metaPath = filepath.Join(filepath.Dir(env.BookMetaPath(t, bookID)), shelf.SourcesFolder, sourceID, shelf.SourceMetaFile)
	raw, err := os.ReadFile(metaPath)
	if err != nil {
		t.Fatalf("read source meta: %v", err)
	}
	var meta map[string]any
	if err := json.Unmarshal(raw, &meta); err != nil {
		t.Fatalf("unmarshal source meta: %v", err)
	}
	version, ok := meta["schema_version"].(float64)
	if !ok {
		t.Fatalf("source meta has no schema_version: %s", raw)
	}
	meta["schema_version"] = version + 1
	bumped, err := json.Marshal(meta, jsonopt.Disk())
	if err != nil {
		t.Fatalf("marshal source meta: %v", err)
	}
	if err := os.WriteFile(metaPath, bumped, 0o644); err != nil {
		t.Fatalf("write source meta: %v", err)
	}
	return metaPath, bumped
}

func TestAPICreateSourceRejectsBadRequests(t *testing.T) {
	env := apitest.New(t)
	created := apitest.ImportTextBook(t, env, "Rejecting Source", "", "src.txt", "content")
	url := apitest.BookURL(created.Meta.ID, "sources")
	before := sourceDirs(t, env, created.Meta.ID)

	badSetCurrent := apitest.FormUpload{Fields: [][2]string{{"content", "body"}, {"set_current", "maybe"}}}
	for _, tc := range []struct {
		name string
		req  *http.Request
		want string
	}{
		{"multipart without boundary", newTypedRequest(url, "multipart/form-data", "body"), "invalid multipart form"},
		{"set_current not a bool", badSetCurrent.Request(t, http.MethodPost, url), "set_current must be true or false"},
		{"truncated JSON", newTypedRequest(url, "application/json", `{"content":`), "invalid JSON"},
		{"unknown JSON member", newTypedRequest(url, "application/json", `{"content":"x","colour":"red"}`), `invalid JSON at "colour"`},
	} {
		t.Run(tc.name, func(t *testing.T) {
			rec := env.Do(tc.req)
			apitest.AssertStatus(t, rec, http.StatusBadRequest)
			if !strings.Contains(rec.Body.String(), tc.want) {
				t.Errorf("body = %q, want it to say %q", rec.Body.String(), tc.want)
			}
			if after := sourceDirs(t, env, created.Meta.ID); !slices.Equal(after, before) {
				t.Errorf("source directories = %v after a rejected create, want %v", after, before)
			}
		})
	}
}

func newTypedRequest(url, contentType, body string) *http.Request {
	req := httptest.NewRequest(http.MethodPost, url, strings.NewReader(body))
	req.Header.Set("Content-Type", contentType)
	return req
}

func TestAPICreateSourceFromFormFields(t *testing.T) {
	env := apitest.New(t)
	created := apitest.ImportTextBook(t, env, "Field Source", "", "src.txt", "content")

	upload := apitest.FormUpload{Fields: [][2]string{
		{"content", "# Typed\nin a field"},
		{"format", "md"},
		{"set_current", "true"},
	}}
	rec := env.Do(upload.Request(t, http.MethodPost, apitest.BookURL(created.Meta.ID, "sources")))
	apitest.AssertStatus(t, rec, http.StatusOK)
	sourceID := apitest.DecodeJSON[shelf.SourceMeta](t, rec).ID

	content := env.Get(apitest.SourceURL(created.Meta.ID, sourceID, "content"))
	apitest.AssertStatus(t, content, http.StatusOK)
	if got := content.Body.String(); got != "# Typed\nin a field" {
		t.Errorf("content = %q, want the text sent as a form field", got)
	}
	if got := apitest.CurrentSourceOf(t, env, created.Meta.ID); got != sourceID {
		t.Errorf("current_source = %q, want %q after set_current=true", got, sourceID)
	}
}

func TestAPIFutureBookRefusesSourceWrites(t *testing.T) {
	env := apitest.New(t)
	created := apitest.ImportTextBook(t, env, "Future Sources", "", "src.txt", "content")
	other := apitest.CreateBookSource(t, env, created.Meta.ID)
	current := apitest.CurrentSourceOf(t, env, created.Meta.ID)
	before := sourceDirs(t, env, created.Meta.ID)
	metaPath, bumped := apitest.BumpBookSchemaVersion(t, env, created.Meta.ID, nil)

	rec := env.RequestTyped(http.MethodPost, apitest.BookURL(created.Meta.ID, "sources"),
		"application/json", strings.NewReader(`{"content":"new"}`))
	apitest.AssertErrorEnvelope(t, rec, http.StatusConflict, "UNSUPPORTED_BOOK_SCHEMA_VERSION", futureBookMessage)
	if after := sourceDirs(t, env, created.Meta.ID); !slices.Equal(after, before) {
		t.Errorf("source directories = %v after a refused create, want %v", after, before)
	}

	rec = env.Put(apitest.SourceURL(created.Meta.ID, other, "current"), nil)
	apitest.AssertErrorEnvelope(t, rec, http.StatusConflict, "UNSUPPORTED_BOOK_SCHEMA_VERSION", futureBookMessage)

	after, err := os.ReadFile(metaPath)
	if err != nil {
		t.Fatalf("re-read book.json: %v", err)
	}
	if !bytes.Equal(after, bumped) {
		t.Errorf("book.json changed by refused writes:\n%s", after)
	}
	if got := apitest.CurrentSourceOf(t, env, created.Meta.ID); got != current {
		t.Errorf("current_source = %q, want %q kept", got, current)
	}
}

func TestAPIFutureSourceRefusesWrites(t *testing.T) {
	env := apitest.New(t)
	created := apitest.ImportTextBook(t, env, "Future Source", "", "src.txt", "content")
	sourceID := created.Meta.CurrentSource
	metaPath, bumped := bumpSourceSchema(t, env, created.Meta.ID, sourceID)

	rec := env.Delete(apitest.SourceURL(created.Meta.ID, sourceID, "comment"))
	apitest.AssertErrorEnvelope(t, rec, http.StatusConflict, "UNSUPPORTED_SOURCE_SCHEMA_VERSION", futureSourceMessage)

	rec = env.Post(apitest.SourceURL(created.Meta.ID, sourceID, "refresh"), nil)
	apitest.AssertErrorEnvelope(t, rec, http.StatusConflict, "UNSUPPORTED_SOURCE_SCHEMA_VERSION", futureSourceMessage)

	after, err := os.ReadFile(metaPath)
	if err != nil {
		t.Fatalf("re-read source meta: %v", err)
	}
	if !bytes.Equal(after, bumped) {
		t.Errorf("source meta changed by refused writes:\n%s", after)
	}
}

func TestAPISourceRoutesRejectBadTargets(t *testing.T) {
	env := apitest.New(t)
	created := apitest.ImportTextBook(t, env, "Targets", "", "src.txt", "content")
	bookID, sourceID := created.Meta.ID, created.Meta.CurrentSource

	for _, tc := range []struct {
		name, method, url string
		status            int
		body              string
	}{
		{"get unknown source", http.MethodGet, apitest.SourceURL(bookID, "no-such-source"), http.StatusNotFound, ""},
		{"replace content of unknown source", http.MethodPatch, apitest.SourceURL(bookID, "no-such-source", "content"), http.StatusNotFound, ""},
		{"delete on unknown shelf", http.MethodDelete, apitest.ShelfIDURL("no-such-shelf", "books", bookID, "sources", sourceID), http.StatusNotFound, "shelf not found"},
		{"delete undecodable book_id", http.MethodDelete, apitest.SourceURL("%25zz", sourceID), http.StatusBadRequest, "invalid book_id"},
		{"delete undecodable source_id", http.MethodDelete, apitest.SourceURL(bookID, "%25zz"), http.StatusBadRequest, "invalid source_id"},
	} {
		t.Run(tc.name, func(t *testing.T) {
			rec := env.Request(tc.method, tc.url, strings.NewReader("replacement"))
			apitest.AssertStatus(t, rec, tc.status)
			if !strings.Contains(rec.Body.String(), tc.body) {
				t.Errorf("body = %q, want it to say %q", rec.Body.String(), tc.body)
			}
		})
	}

	if ids := apitest.SourceIDs(t, env, bookID); !slices.Equal(ids, []string{sourceID}) {
		t.Errorf("sources = %v after rejected requests, want only %s", ids, sourceID)
	}
}
