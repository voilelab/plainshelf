package shelves_test

import (
	"encoding/json/v2"
	"errors"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"slices"
	"strings"
	"testing"

	"github.com/voilelab/plainshelf/server/contract/apitest"
	"github.com/voilelab/plainshelf/shelf"
)

type ignoredDirsResponse struct {
	Source      string `json:"source"`
	IgnoredDirs []struct {
		Name   string `json:"name"`
		Reason string `json:"reason"`
	} `json:"ignored_dirs"`
	Defaults []struct {
		Name string `json:"name"`
	} `json:"defaults"`
	Version  string `json:"version"`
	ReadOnly bool   `json:"read_only"`
}

func ignoredDirsURL() string {
	return apitest.ShelfURL("ignored-dirs")
}

func getIgnoredDirs(t *testing.T, env *apitest.Env) ignoredDirsResponse {
	t.Helper()
	return apitest.GetJSON[ignoredDirsResponse](t, env, ignoredDirsURL())
}

func putIgnoredDirs(env *apitest.Env, list, version string) *httptest.ResponseRecorder {
	body := `{"ignored_dirs":` + list + `,"version":"` + version + `"}`
	return env.Put(ignoredDirsURL(), strings.NewReader(body))
}

func ignoredNames(resp ignoredDirsResponse) []string {
	names := []string{}
	for _, dir := range resp.IgnoredDirs {
		names = append(names, dir.Name)
	}
	return names
}

func shelfConfigPath(env *apitest.Env) string {
	return filepath.Join(env.LibRoot, "shelf.json")
}

func assertNoShelfConfig(t *testing.T, env *apitest.Env) {
	t.Helper()
	if _, err := os.Stat(shelfConfigPath(env)); !errors.Is(err, os.ErrNotExist) {
		t.Fatalf("stat shelf.json = %v, want no file written", err)
	}
}

func TestAPIIgnoredDirsRoundTripContract(t *testing.T) {
	env := apitest.New(t)
	snapshot := apitest.ImportTextBook(t, env, "Snapshot Book", "@Snapshot", "snap.txt", "body")
	kept := apitest.ImportTextBook(t, env, "Kept Book", "Fiction", "kept.txt", "body")

	got := getIgnoredDirs(t, env)
	if got.Source != "default" || got.Version != "" || got.ReadOnly ||
		!slices.Equal(ignoredNames(got), []string{"@eaDir", "#recycle", "$RECYCLE.BIN", "lost+found"}) {
		t.Fatalf("fresh shelf = %+v, want the built-in defaults", got)
	}

	if len(got.Defaults) != 4 || got.Defaults[0].Name != "@eaDir" {
		t.Fatalf("defaults = %+v, want the built-in list", got.Defaults)
	}

	rec := putIgnoredDirs(env, `[{"name":"@Snapshot","reason":"snapshots"}]`, got.Version)
	apitest.AssertStatus(t, rec, http.StatusOK)
	written := apitest.DecodeJSON[ignoredDirsResponse](t, rec)
	if written.Source != "shelf_json" || written.Version == "" ||
		len(written.IgnoredDirs) != 1 || written.IgnoredDirs[0].Name != "@Snapshot" || written.IgnoredDirs[0].Reason != "snapshots" {
		t.Fatalf("PUT response = %+v, want the written list from shelf.json", written)
	}
	if len(written.Defaults) != 4 {
		t.Fatalf("PUT defaults = %+v, want the built-in list beside a replacing one", written.Defaults)
	}
	if again := getIgnoredDirs(t, env); again.Version != written.Version || again.Source != "shelf_json" {
		t.Fatalf("GET after PUT = %+v, want %+v", again, written)
	}

	apitest.AssertBookIDs(t, apitest.ListedBookIDs(t, env), kept.Meta.ID)
	folders := apitest.GetJSON[[]shelf.FolderPath](t, env, apitest.ShelfURL("folders"))
	if slices.ContainsFunc(folders, func(f shelf.FolderPath) bool { return slices.Contains(f, "@Snapshot") }) {
		t.Fatalf("GET .../folders = %v, want @Snapshot skipped without a restart", folders)
	}

	rec = putIgnoredDirs(env, `null`, written.Version)
	apitest.AssertStatus(t, rec, http.StatusOK)
	if reset := apitest.DecodeJSON[ignoredDirsResponse](t, rec); reset.Source != "default" {
		t.Fatalf("PUT null = %+v, want the defaults back", reset)
	}
	apitest.AssertBookIDs(t, apitest.ListedBookIDs(t, env), kept.Meta.ID, snapshot.Meta.ID)
}

func TestAPIIgnoredDirsKeepsUnknownFields(t *testing.T) {
	env := apitest.New(t)
	const original = `{"schema_version": 1, "scan": {"ignored_dirs": [], "later": true}, "reader": {"theme": "dark"}}`
	if err := os.WriteFile(shelfConfigPath(env), []byte(original), 0o600); err != nil {
		t.Fatalf("write shelf.json: %v", err)
	}

	apitest.AssertStatus(t, putIgnoredDirs(env, `[{"name":"Thumbs"}]`, getIgnoredDirs(t, env).Version), http.StatusOK)

	raw, err := os.ReadFile(shelfConfigPath(env))
	if err != nil {
		t.Fatalf("read shelf.json: %v", err)
	}
	var file struct {
		Scan struct {
			Later bool `json:"later"`
		} `json:"scan"`
		Reader map[string]string `json:"reader"`
	}
	if err := json.Unmarshal(raw, &file); err != nil || !file.Scan.Later || file.Reader["theme"] != "dark" {
		t.Fatalf("shelf.json after PUT = %s (%v), want the unknown members kept", raw, err)
	}
}

func TestAPIIgnoredDirsRefusalsContract(t *testing.T) {
	env := apitest.New(t)

	apitest.AssertErrorEnvelope(t, putIgnoredDirs(env, `[{"name":"a/b"}]`, ""), http.StatusBadRequest,
		"INVALID_IGNORED_DIR", "invalid ignored directory: each name is one directory name, not a path, and cannot start with a dot")
	apitest.AssertStatus(t, putIgnoredDirs(env, `["@Snapshot"]`, ""), http.StatusBadRequest)
	apitest.AssertStatus(t, env.Put(ignoredDirsURL(), strings.NewReader(`{"version":""}`)), http.StatusBadRequest)
	assertNoShelfConfig(t, env)

	huge := `[{"name":"@Snapshot","reason":"` + strings.Repeat("x", 1<<20) + `"}]`
	apitest.AssertErrorEnvelope(t, putIgnoredDirs(env, huge, ""), http.StatusRequestEntityTooLarge,
		"SHELF_CONFIG_TOO_LARGE", "this list would make shelf.json larger than PlainShelf reads, so it was not written")
	assertNoShelfConfig(t, env)

	apitest.AssertStatus(t, putIgnoredDirs(env, `[]`, ""), http.StatusOK)
	apitest.AssertErrorEnvelope(t, putIgnoredDirs(env, `[]`, ""), http.StatusConflict,
		"SHELF_CONFIG_CONFLICT", "shelf.json changed since it was read; read it again and retry")

	if err := os.WriteFile(shelfConfigPath(env), []byte(`{"schema_version": "bad"}`), 0o600); err != nil {
		t.Fatalf("write shelf.json: %v", err)
	}
	apitest.AssertErrorEnvelope(t, putIgnoredDirs(env, `[]`, getIgnoredDirs(t, env).Version), http.StatusConflict,
		"SHELF_CONFIG_NOT_WRITABLE", "shelf.json cannot be read safely by this server, so it was left unchanged; repair or remove the file")
}

func TestAPIIgnoredDirsReadOnlyShelf(t *testing.T) {
	env := apitest.New(t, apitest.WithReadOnlyShelf())

	if got := getIgnoredDirs(t, env); !got.ReadOnly || got.Source != "default" {
		t.Fatalf("GET = %+v, want the defaults marked read-only", got)
	}
	apitest.AssertErrorEnvelope(t, putIgnoredDirs(env, `[{"name":"@Snapshot"}]`, ""), http.StatusConflict,
		"SHELF_READ_ONLY", "shelf is opened read-only; this PlainShelf instance cannot modify it")
	assertNoShelfConfig(t, env)
}

func TestAPIIgnoredDirsWriteNeedsToken(t *testing.T) {
	env := apitest.New(t, apitest.WithSecurity(apitest.LocalTokenSecurity()))

	apitest.AssertStatus(t, env.DoRaw(httptest.NewRequest(http.MethodGet, ignoredDirsURL(), nil)), http.StatusOK)

	body := `{"ignored_dirs":[{"name":"@Snapshot"}],"version":""}`
	apitest.AssertStatus(t, env.DoRaw(httptest.NewRequest(http.MethodPut, ignoredDirsURL(), strings.NewReader(body))), http.StatusUnauthorized)
	assertNoShelfConfig(t, env)

	apitest.AssertStatus(t, env.Put(ignoredDirsURL(), strings.NewReader(body)), http.StatusOK)
}
