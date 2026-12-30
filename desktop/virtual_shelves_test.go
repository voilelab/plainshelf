package main

import (
	"bytes"
	"encoding/json/v2"
	"errors"
	"log"
	"maps"
	"net/http/httptest"
	"os"
	"path/filepath"
	"slices"
	"strings"
	"sync"
	"testing"

	"github.com/voilelab/plainshelf/internal/lanshare"
	"github.com/voilelab/plainshelf/server"
	"github.com/voilelab/plainshelf/shelf"
)

type fakeSecrets struct {
	mu sync.Mutex
	m  map[string]string

	failDelete bool
	setErr     error
}

func newFakeSecrets() *fakeSecrets { return &fakeSecrets{m: map[string]string{}} }

func (f *fakeSecrets) Get(id string) (string, error) {
	f.mu.Lock()
	defer f.mu.Unlock()
	secret, ok := f.m[id]
	if !ok {
		return "", errSecretNotFound
	}
	return secret, nil
}

func (f *fakeSecrets) Set(id, secret string) error {
	f.mu.Lock()
	defer f.mu.Unlock()
	if f.setErr != nil {
		return f.setErr
	}
	f.m[id] = secret
	return nil
}

func (f *fakeSecrets) Delete(id string) error {
	f.mu.Lock()
	defer f.mu.Unlock()
	if f.failDelete {
		return errors.New("keychain is locked")
	}
	delete(f.m, id)
	return nil
}

func davExport(t *testing.T) (url, token string) {
	t.Helper()
	_, url, token = davExportApp(t)
	return url, token
}

func davExportApp(t *testing.T) (exporter *server.App, url, token string) {
	t.Helper()
	dir := t.TempDir()
	exporter, err := server.NewApp(&server.AppConf{
		Shelves:   []*shelf.ShelfConfWithID{{ID: "default_shelf", LibRoot: filepath.Join(dir, "shelf")}},
		StorePath: filepath.Join(dir, "store"),
		Security:  &server.SecurityConf{Mode: server.SecurityModeNone},
	})
	if err != nil {
		t.Fatalf("NewApp exporter: %v", err)
	}
	t.Cleanup(func() { exporter.Close() })
	tokenFile := filepath.Join(dir, "dav.token")
	if err := server.EnsureDAVExportToken(tokenFile); err != nil {
		t.Fatalf("EnsureDAVExportToken: %v", err)
	}
	bs, err := os.ReadFile(tokenFile)
	if err != nil {
		t.Fatal(err)
	}
	srv := httptest.NewServer(exporter.DAVExportHandler(tokenFile))
	t.Cleanup(srv.Close)
	return exporter, srv.URL + "/dav/default_shelf/", strings.TrimSpace(string(bs))
}

func desktopAppWithSecrets(t *testing.T, secrets *fakeSecrets) *DesktopApp {
	t.Helper()
	dir := t.TempDir()
	serverApp, err := server.NewApp(&server.AppConf{
		StorePath:   filepath.Join(dir, "store"),
		Security:    &server.SecurityConf{Mode: server.SecurityModeNone},
		Credentials: desktopCredentialResolver{store: secrets},
	})
	if err != nil {
		t.Fatalf("NewApp: %v", err)
	}
	a := &DesktopApp{app: serverApp, shelvesConfigPath: filepath.Join(dir, "shelves.json"), secrets: secrets}
	t.Cleanup(func() {
		if a.app != nil {
			a.app.Close()
		}
	})
	if err := a.AddShelf(AddShelfParams{Name: "Local", LibRoot: filepath.Join(dir, "local"), CreateLibRoot: true}); err != nil {
		t.Fatalf("AddShelf local: %v", err)
	}
	return a
}

func TestCheckShelfSourceErrorTypes(t *testing.T) {
	url, token := davExport(t)
	a := &DesktopApp{}

	check, err := a.CheckShelfSource(ShelfSourceParams{Source: shelf.SourcePlainShelf, URL: url, Secret: token})
	if err != nil || check.Code != "" {
		t.Fatalf("CheckShelfSource with the token = %+v, %v; want a shelf", check, err)
	}
	check, err = a.CheckShelfSource(ShelfSourceParams{Source: shelf.SourcePlainShelf, URL: url, Secret: "wrong"})
	if err != nil || check.Code != server.SourceCheckUnauthorized {
		t.Fatalf("CheckShelfSource with a wrong token = %+v, %v; want %s", check, err, server.SourceCheckUnauthorized)
	}

	closed := httptest.NewServer(nil)
	closedURL := closed.URL + "/dav/x/"
	closed.Close()
	check, err = a.CheckShelfSource(ShelfSourceParams{Source: shelf.SourceWebDAV, URL: closedURL})
	if err != nil || check.Code != server.SourceCheckUnavailable {
		t.Fatalf("CheckShelfSource on a closed port = %+v, %v; want %s", check, err, server.SourceCheckUnavailable)
	}
}

func TestAddVirtualShelfSecretInKeychain(t *testing.T) {
	url, token := davExport(t)
	secrets := newFakeSecrets()
	a := desktopAppWithSecrets(t, secrets)

	err := a.AddShelf(AddShelfParams{
		Name:   "Living room",
		Remote: ShelfSourceParams{Source: shelf.SourcePlainShelf, URL: url, Secret: " " + token + " "},
	})
	if err != nil {
		t.Fatalf("AddShelf virtual: %v", err)
	}
	const id = "living-room"
	if got, _ := secrets.Get(id); got != token {
		t.Fatalf("keychain holds %q, want the token", got)
	}

	raw, err := os.ReadFile(a.shelvesConfigPath)
	if err != nil {
		t.Fatal(err)
	}
	if strings.Contains(string(raw), token) {
		t.Fatalf("shelves.json carries the secret: %s", raw)
	}
	conf, err := loadDesktopShelves(a.shelvesConfigPath)
	if err != nil {
		t.Fatal(err)
	}
	if len(conf.Shelves) != 1 || conf.Shelves[0].LibRoot == "" || conf.Shelves[0].Source != nil {
		t.Fatalf("local shelves = %+v, want the one local shelf with lib_root", conf.Shelves)
	}
	if len(conf.VirtualShelves) != 1 {
		t.Fatalf("virtual shelves = %+v, want one", conf.VirtualShelves)
	}
	entry := conf.VirtualShelves[0]
	want := shelf.SourceConf{Type: shelf.SourcePlainShelf, URL: url, Credential: "host:" + id}
	if entry.ID != id || entry.LibRoot != "" || entry.Source == nil || *entry.Source != want {
		t.Fatalf("virtual entry = %+v (source %+v), want source %+v", entry, entry.Source, want)
	}

	assertShelfReadOnly(t, a, id, true)

	details, err := a.GetShelfDetails(id)
	if err != nil {
		t.Fatalf("GetShelfDetails: %v", err)
	}
	if details.Source != shelf.SourcePlainShelf || details.URL != url || !details.ReadOnly || details.Path != "" {
		t.Fatalf("details = %+v", details)
	}
	if bs, _ := json.Marshal(details); strings.Contains(string(bs), token) {
		t.Fatalf("details carry the secret: %s", bs)
	}

	if err := a.ModifyShelf(ModifyShelfParams{ShelfID: id, Name: "Lounge"}); err != nil {
		t.Fatalf("ModifyShelf: %v", err)
	}
	conf, _ = loadDesktopShelves(a.shelvesConfigPath)
	if conf.VirtualShelves[0].Name != "Lounge" || conf.VirtualShelves[0].Source == nil {
		t.Fatalf("modified entry = %+v", conf.VirtualShelves[0])
	}

	if err := a.RemoveShelf(id); err != nil {
		t.Fatalf("RemoveShelf: %v", err)
	}
	if _, err := secrets.Get(id); err == nil {
		t.Fatal("RemoveShelf left the secret in the keychain")
	}
	if _, ok := a.app.ShelfManager().GetShelf(id); ok {
		t.Fatal("RemoveShelf left the shelf open")
	}
	conf, _ = loadDesktopShelves(a.shelvesConfigPath)
	if len(conf.VirtualShelves) != 0 || len(conf.Shelves) != 1 {
		t.Fatalf("after RemoveShelf: %+v", conf)
	}
}

func TestAddVirtualShelfRefusesUnopenable(t *testing.T) {
	secrets := newFakeSecrets()
	a := desktopAppWithSecrets(t, secrets)
	for _, remote := range []ShelfSourceParams{
		{Source: shelf.SourcePCloud, URL: "https://example.com/"},
		{Source: shelf.SourcePlainShelf, URL: "https://example.com/"},
		{Source: shelf.SourceWebDAV, URL: "ftp://example.com/"},
	} {
		if err := a.AddShelf(AddShelfParams{Name: "Remote", Remote: remote}); err == nil {
			t.Errorf("AddShelf(%+v) succeeded", remote)
		}
	}
	if len(secrets.m) != 0 {
		t.Fatalf("a refused shelf left secrets behind: %v", secrets.m)
	}
	conf, _ := loadDesktopShelves(a.shelvesConfigPath)
	if len(conf.VirtualShelves) != 0 {
		t.Fatalf("a refused shelf was saved: %+v", conf.VirtualShelves)
	}
}

type legacyDesktopShelvesConfig struct {
	Shelves []struct {
		ID      string `json:"id"`
		Name    string `json:"name"`
		LibRoot string `json:"lib_root"`
	} `json:"shelves"`
}

func TestVirtualEntryOpensInOlderBuild(t *testing.T) {
	url, token := davExport(t)
	a := desktopAppWithSecrets(t, newFakeSecrets())
	err := a.AddShelf(AddShelfParams{
		Name:   "NAS",
		Remote: ShelfSourceParams{Source: shelf.SourceWebDAV, URL: url, Username: "reader", Secret: token},
	})
	if err != nil {
		t.Fatalf("AddShelf virtual: %v", err)
	}

	raw, err := os.ReadFile(a.shelvesConfigPath)
	if err != nil {
		t.Fatal(err)
	}
	var legacy legacyDesktopShelvesConfig
	if err := json.Unmarshal(raw, &legacy); err != nil {
		t.Fatalf("an older build cannot decode shelves.json: %v", err)
	}
	var confs []*shelf.ShelfConfWithID
	for _, e := range legacy.Shelves {
		confs = append(confs, &shelf.ShelfConfWithID{ID: e.ID, Name: e.Name, LibRoot: e.LibRoot})
	}
	if len(confs) != 1 || confs[0].ID != "local" {
		t.Fatalf("an older build reads shelves %+v, want the local one", legacy.Shelves)
	}
	a.app.Close()
	a.app = nil
	old, err := server.NewApp(&server.AppConf{
		Shelves:   confs,
		StorePath: filepath.Join(t.TempDir(), "store"),
		Security:  &server.SecurityConf{Mode: server.SecurityModeNone},
	})
	if err != nil {
		t.Fatalf("an older build fails to start: %v", err)
	}
	old.Close()
}

func TestDesktopCredentialResolver(t *testing.T) {
	secrets := newFakeSecrets()
	_ = secrets.Set("nas", "s3cret")
	r := desktopCredentialResolver{store: secrets}

	if got, err := r.Resolve(t.Context(), "host:nas"); err != nil || got != "s3cret" {
		t.Fatalf("host:nas = %q, %v", got, err)
	}
	if _, err := r.Resolve(t.Context(), "host:missing"); err == nil {
		t.Fatal("host:missing resolved")
	}
	t.Setenv("PLAINSHELF_TEST_SECRET", "from-env")
	if got, err := r.Resolve(t.Context(), "env:PLAINSHELF_TEST_SECRET"); err != nil || got != "from-env" {
		t.Fatalf("env: = %q, %v; want the default resolver's answer", got, err)
	}
}

func TestOpenVirtualShelvesSkipsOneThatFails(t *testing.T) {
	url, _ := davExport(t)
	a := desktopAppWithSecrets(t, newFakeSecrets())
	errs := openVirtualShelves(a.app, []desktopShelfEntry{{
		ID:     "gone",
		Name:   "Gone",
		Source: &shelf.SourceConf{Type: shelf.SourcePlainShelf, URL: url, Credential: "host:gone"},
	}})
	if len(errs) != 1 {
		t.Fatalf("errors = %v, want one", errs)
	}
	if _, ok := a.app.ShelfManager().GetShelf("local"); !ok {
		t.Fatal("the local shelf is not open")
	}
}

func TestRemoveVirtualShelfKeychainFailure(t *testing.T) {
	url, token := davExport(t)
	secrets := newFakeSecrets()
	a := desktopAppWithSecrets(t, secrets)
	err := a.AddShelf(AddShelfParams{
		Name:   "Living room",
		Remote: ShelfSourceParams{Source: shelf.SourcePlainShelf, URL: url, Secret: token},
	})
	if err != nil {
		t.Fatalf("AddShelf virtual: %v", err)
	}
	const id = "living-room"

	secrets.failDelete = true
	if err := a.RemoveShelf(id); err == nil {
		t.Fatal("RemoveShelf succeeded with a refusing keychain")
	}
	if _, ok := a.app.ShelfManager().GetShelf(id); !ok {
		t.Fatal("the shelf was closed although its secret stayed")
	}
	if conf, _ := loadDesktopShelves(a.shelvesConfigPath); conf.find(id) == nil {
		t.Fatal("the entry was removed although its secret stayed")
	}

	secrets.failDelete = false
	if err := a.RemoveShelf(id); err != nil {
		t.Fatalf("retried RemoveShelf: %v", err)
	}
	if _, err := secrets.Get(id); err == nil {
		t.Fatal("the retry left the secret in the keychain")
	}
}

func TestFailedVirtualShelfManagement(t *testing.T) {
	secrets := newFakeSecrets()
	a := desktopAppWithSecrets(t, secrets)
	url, token := davExport(t)
	conf, err := loadDesktopShelves(a.shelvesConfigPath)
	if err != nil {
		t.Fatal(err)
	}
	conf.VirtualShelves = append(conf.VirtualShelves, desktopShelfEntry{
		ID: "failed", Name: "Remote", ReadOnly: true,
		Source: &shelf.SourceConf{Type: shelf.SourceWebDAV, URL: url, Credential: hostCredentialPrefix + "failed"},
	})
	if err := saveDesktopShelves(a.shelvesConfigPath, conf); err != nil {
		t.Fatal(err)
	}
	if errs := openVirtualShelves(a.app, conf.VirtualShelves); len(errs) != 1 {
		t.Fatalf("startup failures = %d, want 1", len(errs))
	}
	details, err := a.ListShelfDetails()
	if err != nil {
		t.Fatal(err)
	}
	if len(details) != 2 || details[0].Source != "" || details[0].OpenError != "" ||
		details[1].ID != "failed" || details[1].Source != shelf.SourceWebDAV ||
		details[1].URL != url || details[1].OpenError == "" {
		t.Fatalf("management details = %+v", details)
	}
	if err := a.RetryShelf("failed"); err == nil || strings.Contains(err.Error(), token) {
		t.Fatalf("retry without secret = %v", err)
	}
	if err := secrets.Set("failed", token); err != nil {
		t.Fatal(err)
	}
	if err := a.RetryShelf("failed"); err != nil {
		t.Fatalf("retry after unlocking: %v", err)
	}
	if err := a.RetryShelf("failed"); err != nil {
		t.Fatalf("retry already open: %v", err)
	}
	detail, err := a.GetShelfDetails("failed")
	if err != nil || detail.OpenError != "" {
		t.Fatalf("opened details = %+v, %v", detail, err)
	}

	if err := a.app.RemoveShelf("failed"); err != nil {
		t.Fatal(err)
	}
	if err := a.RemoveShelf("failed"); err != nil {
		t.Fatal(err)
	}
	if _, err := secrets.Get("failed"); !errors.Is(err, errSecretNotFound) {
		t.Fatalf("secret remains: %v", err)
	}
	details, err = a.ListShelfDetails()
	if err != nil || len(details) != 1 {
		t.Fatalf("after removal = %+v, %v", details, err)
	}
	if err := a.RetryShelf(details[0].ID); err != nil {
		t.Fatalf("retry an open local shelf: %v", err)
	}
}

type testShare struct {
	exporter  *server.App
	tokenFile string
}

func newTestShare(t *testing.T, titles ...string) *testShare {
	t.Helper()
	dir := t.TempDir()
	exporter, err := server.NewApp(&server.AppConf{
		Shelves:   []*shelf.ShelfConfWithID{{ID: "default_shelf", LibRoot: filepath.Join(dir, "shelf")}},
		StorePath: filepath.Join(dir, "store"),
		Security:  &server.SecurityConf{Mode: server.SecurityModeNone},
	})
	if err != nil {
		t.Fatalf("NewApp exporter: %v", err)
	}
	t.Cleanup(func() { exporter.Close() })
	exported, _ := exporter.ShelfManager().GetShelf("default_shelf")
	if err := exported.WaitReady(t.Context()); err != nil {
		t.Fatal(err)
	}
	for _, title := range titles {
		if _, err := exported.NewBook(nil, title); err != nil {
			t.Fatal(err)
		}
	}
	if _, err := exported.ExportBookCache(); err != nil {
		t.Fatal(err)
	}
	share := &testShare{exporter: exporter, tokenFile: filepath.Join(dir, "dav.token")}
	if err := server.EnsureDAVExportToken(share.tokenFile); err != nil {
		t.Fatal(err)
	}
	return share
}

func (s *testShare) serve(t *testing.T) string {
	t.Helper()
	srv := httptest.NewServer(s.exporter.DAVExportHandler(s.tokenFile))
	t.Cleanup(srv.Close)
	return srv.URL + "/dav/default_shelf/"
}

func (s *testShare) token(t *testing.T) string {
	t.Helper()
	bs, err := os.ReadFile(s.tokenFile)
	if err != nil {
		t.Fatal(err)
	}
	return strings.TrimSpace(string(bs))
}

func (s *testShare) rotate(t *testing.T) {
	t.Helper()
	if _, err := server.RotateDAVExportToken(s.tokenFile); err != nil {
		t.Fatal(err)
	}
}

func (s *testShare) text(t *testing.T, url string) string {
	t.Helper()
	return importText(t, url, s.token(t), []lanshare.Shelf{{ID: "default_shelf", Name: "Their name", URL: url}})
}

const loungeID = "lounge"

func desktopAppReading(t *testing.T, share *testShare, url string) (*DesktopApp, *fakeSecrets) {
	t.Helper()
	secrets := newFakeSecrets()
	a := desktopAppWithSecrets(t, secrets)
	err := a.AddShelf(AddShelfParams{
		Name:   "Lounge",
		Remote: ShelfSourceParams{Source: shelf.SourcePlainShelf, URL: url, Secret: share.token(t)},
	})
	if err != nil {
		t.Fatal(err)
	}
	loungeTitles(t, a)
	return a, secrets
}

func loungeTitles(t *testing.T, a *DesktopApp) []string {
	t.Helper()
	open, ok := a.app.ShelfManager().GetShelf(loungeID)
	if !ok {
		t.Fatal("the shelf is not open")
	}
	if err := open.WaitReady(t.Context()); err != nil {
		t.Fatal(err)
	}
	if _, err := open.RescanUnthrottled(); err != nil {
		t.Fatalf("Rescan: %v", err)
	}
	books, err := open.ListBooks()
	if err != nil {
		t.Fatal(err)
	}
	var titles []string
	for _, book := range books {
		titles = append(titles, book.Title())
	}
	slices.Sort(titles)
	return titles
}

func reconnect(t *testing.T, a *DesktopApp, params ReconnectShelfParams) ReconnectShelfResult {
	t.Helper()
	params.ShelfID = loungeID
	result, err := a.ReconnectShelf(params)
	if err != nil {
		t.Fatalf("ReconnectShelf: %v", err)
	}
	return result
}

func assertLounge(t *testing.T, a *DesktopApp, secrets *fakeSecrets, url, token string) {
	t.Helper()
	conf, err := loadDesktopShelves(a.shelvesConfigPath)
	if err != nil {
		t.Fatal(err)
	}
	if len(conf.VirtualShelves) != 1 {
		t.Fatalf("virtual shelves = %+v, want one", conf.VirtualShelves)
	}
	entry := conf.VirtualShelves[0]
	want := shelf.SourceConf{Type: shelf.SourcePlainShelf, URL: url, Credential: "host:" + loungeID}
	if entry.ID != loungeID || entry.Name != "Lounge" || *entry.Source != want {
		t.Fatalf("entry = %+v (source %+v), want Lounge at %+v", entry, entry.Source, want)
	}
	if secrets.m[loungeID] != token {
		t.Fatalf("keychain holds %q, want %q", secrets.m[loungeID], token)
	}
	if raw, _ := os.ReadFile(a.shelvesConfigPath); strings.Contains(string(raw), token) {
		t.Fatalf("shelves.json carries the token: %s", raw)
	}
	if _, open := a.app.ShelfManager().GetShelf(loungeID); !open {
		t.Fatal("the shelf is not open")
	}
}

func TestReconnectReplacedToken(t *testing.T) {
	var logged bytes.Buffer
	log.SetOutput(&logged)
	t.Cleanup(func() { log.SetOutput(os.Stderr) })
	share := newTestShare(t, "Emma")
	url := share.serve(t)
	a, secrets := desktopAppReading(t, share, url)
	old := share.token(t)
	share.rotate(t)

	result := reconnect(t, a, ReconnectShelfParams{URL: url, Secret: "wrong"})
	if result.Status != reconnectRefused || result.Reason != server.SourceCheckUnauthorized {
		t.Fatalf("wrong token = %+v", result)
	}
	assertLounge(t, a, secrets, url, old)

	if result := reconnect(t, a, ReconnectShelfParams{ShareText: share.text(t, url)}); result.Status != reconnectUpdated {
		t.Fatalf("new share text = %+v", result)
	}
	assertLounge(t, a, secrets, url, share.token(t))
	if titles := loungeTitles(t, a); !slices.Equal(titles, []string{"Emma"}) {
		t.Fatalf("books after reconnecting = %v", titles)
	}

	share.rotate(t)
	if result := reconnect(t, a, ReconnectShelfParams{URL: url, Secret: share.token(t)}); result.Status != reconnectUpdated {
		t.Fatalf("typed token = %+v", result)
	}
	assertLounge(t, a, secrets, url, share.token(t))
	if strings.Contains(logged.String(), share.token(t)) {
		t.Fatalf("the log carries the token: %s", logged.String())
	}
}

func TestReconnectMovedSameToken(t *testing.T) {
	share := newTestShare(t, "Emma")
	a, secrets := desktopAppReading(t, share, share.serve(t))
	moved := share.serve(t)

	if result := reconnect(t, a, ReconnectShelfParams{ShareText: share.text(t, moved)}); result.Status != reconnectUpdated {
		t.Fatalf("same token at a new address = %+v", result)
	}
	assertLounge(t, a, secrets, moved, share.token(t))
}

func TestReconnectMovedNewToken(t *testing.T) {
	share := newTestShare(t, "Emma", "Persuasion")
	url := share.serve(t)
	a, secrets := desktopAppReading(t, share, url)
	oldScope := a.scopeOf(t, loungeID)
	old := share.token(t)
	moved := share.serve(t)
	share.rotate(t)
	params := ReconnectShelfParams{ShareText: share.text(t, moved)}

	result := reconnect(t, a, params)
	want := ReconnectShelfResult{Status: reconnectConfirm, Reason: reasonOverlap, URL: moved, Saved: 2, Shared: 2}
	if result != want {
		t.Fatalf("new token at a new address = %+v, want %+v", result, want)
	}
	assertLounge(t, a, secrets, url, old)

	params.Confirmed = true
	if result := reconnect(t, a, params); result.Status != reconnectUpdated {
		t.Fatalf("confirmed = %+v", result)
	}
	assertLounge(t, a, secrets, moved, share.token(t))
	if ids := a.app.OfflineBookIDs(oldScope); len(ids) != 0 {
		t.Fatalf("offline copies stayed at the old address: %v", ids)
	}
	if ids := a.app.OfflineBookIDs(a.scopeOf(t, loungeID)); len(ids) != 2 {
		t.Fatalf("offline copies at the new address = %v, want both books", ids)
	}
}

func (a *DesktopApp) scopeOf(t *testing.T, id string) string {
	t.Helper()
	conf, err := loadDesktopShelves(a.shelvesConfigPath)
	if err != nil {
		t.Fatal(err)
	}
	return conf.find(id).Source.Scope()
}

func TestReconnectRefusesOtherShelf(t *testing.T) {
	share := newTestShare(t, "Emma")
	url := share.serve(t)
	a, secrets := desktopAppReading(t, share, url)
	other := newTestShare(t, "Dracula")

	for _, confirmed := range []bool{false, true} {
		params := ReconnectShelfParams{ShareText: other.text(t, other.serve(t)), Confirmed: confirmed}
		result := reconnect(t, a, params)
		if result.Status != reconnectRefused || result.Reason != reasonDifferent {
			t.Fatalf("another shelf, confirmed %v = %+v", confirmed, result)
		}
		assertLounge(t, a, secrets, url, share.token(t))
	}
}

func TestReconnectRefusals(t *testing.T) {
	share := newTestShare(t, "Emma")
	url := share.serve(t)
	a, secrets := desktopAppReading(t, share, url)
	listed := share.serve(t)
	err := a.AddShelf(AddShelfParams{
		Name:   "Listed",
		Remote: ShelfSourceParams{Source: shelf.SourcePlainShelf, URL: listed, Secret: share.token(t)},
	})
	if err != nil {
		t.Fatal(err)
	}
	elsewhere := importText(t, url, "t", []lanshare.Shelf{{ID: "comics", Name: "Comics", URL: url + "comics/"}})

	for _, tc := range []struct {
		reason string
		params ReconnectShelfParams
	}{
		{reasonShareInvalid, ReconnectShelfParams{ShareText: "hello"}},
		{reasonShareUnsupported, ReconnectShelfParams{ShareText: `{"v":2}`}},
		{reasonAddressInvalid, ReconnectShelfParams{URL: "192.168.1.20", Secret: "t"}},
		{reasonNotShared, ReconnectShelfParams{ShareText: elsewhere}},
		{reasonAddressListed, ReconnectShelfParams{ShareText: share.text(t, listed)}},
	} {
		result := reconnect(t, a, tc.params)
		if result.Status != reconnectRefused || result.Reason != tc.reason {
			t.Errorf("result = %+v, want %s", result, tc.reason)
		}
	}
	if err := a.RemoveShelf("listed"); err != nil {
		t.Fatal(err)
	}
	assertLounge(t, a, secrets, url, share.token(t))
}

func TestReconnectKeepsShelfOnFailure(t *testing.T) {
	share := newTestShare(t, "Emma")
	url := share.serve(t)
	a, secrets := desktopAppReading(t, share, url)
	old := share.token(t)
	moved := share.serve(t)
	share.rotate(t)
	params := ReconnectShelfParams{ShelfID: loungeID, ShareText: share.text(t, moved), Confirmed: true}

	secrets.setErr = errors.New("keychain refused secret " + share.token(t))
	if _, err := a.ReconnectShelf(params); err == nil || strings.Contains(err.Error(), share.token(t)) {
		t.Fatalf("refusing keychain = %v", err)
	}
	secrets.setErr = nil
	assertLounge(t, a, secrets, url, old)

	conf, err := loadDesktopShelves(a.shelvesConfigPath)
	if err != nil {
		t.Fatal(err)
	}
	entry := conf.find(loungeID)
	entry.ScanInterval = "not a duration"
	if err := a.switchLogin(conf, entry, newLogin(entry, moved, "", share.token(t))); err == nil {
		t.Fatal("switched to a shelf that cannot open")
	}
	conf.find(loungeID).ScanInterval = ""
	if err := saveDesktopShelves(a.shelvesConfigPath, conf); err != nil {
		t.Fatal(err)
	}
	if err := a.RetryShelf(loungeID); err != nil {
		t.Fatal(err)
	}
	assertLounge(t, a, secrets, url, old)
	if ids := a.app.OfflineBookIDs(a.scopeOf(t, loungeID)); len(ids) != 1 {
		t.Fatalf("offline copies after undoing = %v, want the one book", ids)
	}
}

func TestReconnectShelfThatIsNotOpen(t *testing.T) {
	share := newTestShare(t, "Emma")
	url := share.serve(t)
	a, secrets := desktopAppReading(t, share, url)
	if err := a.app.RemoveShelf(loungeID); err != nil {
		t.Fatal(err)
	}
	delete(secrets.m, loungeID)

	if result := reconnect(t, a, ReconnectShelfParams{URL: url, Secret: share.token(t)}); result.Status != reconnectUpdated {
		t.Fatalf("result = %+v", result)
	}
	assertLounge(t, a, secrets, url, share.token(t))
}

func TestReconnectUndoReopensWithSecret(t *testing.T) {
	url, token := davExport(t)
	secrets := newFakeSecrets()
	a := desktopAppWithSecrets(t, secrets)
	err := a.AddShelf(AddShelfParams{
		Name:   "Lounge",
		Remote: ShelfSourceParams{Source: shelf.SourceWebDAV, URL: url, Secret: token},
	})
	if err != nil {
		t.Fatal(err)
	}
	conf, err := loadDesktopShelves(a.shelvesConfigPath)
	if err != nil {
		t.Fatal(err)
	}

	a.shelvesConfigPath = filepath.Join(a.shelvesConfigPath, "shelves.json")
	entry := conf.find(loungeID)
	if err := a.switchLogin(conf, entry, newLogin(entry, "http://127.0.0.1:1/open/", "", "")); err == nil {
		t.Fatal("switched although the shelf list could not be saved")
	}
	if secrets.m[loungeID] != token {
		t.Fatal("the old secret was not restored")
	}
	if _, open := a.app.ShelfManager().GetShelf(loungeID); !open {
		t.Fatal("the old shelf was not opened again")
	}
}

func offlineDirs(t *testing.T, a *DesktopApp) []string {
	t.Helper()
	dirs, err := filepath.Glob(filepath.Join(filepath.Dir(a.shelvesConfigPath), "store", "offline", "*"))
	if err != nil {
		t.Fatal(err)
	}
	return dirs
}

func downloadAll(t *testing.T, a *DesktopApp, shelfID string) string {
	t.Helper()
	open := mustShelf(t, a, shelfID)
	if err := open.WaitReady(t.Context()); err != nil {
		t.Fatal(err)
	}
	books, err := open.ListBooks()
	if err != nil || len(books) == 0 {
		t.Fatalf("books = %v, %v; want some to download", books, err)
	}
	for _, book := range books {
		if _, err := open.DownloadBook(book.ID()); err != nil {
			t.Fatal(err)
		}
	}
	return books[0].ID()
}

func addRemote(t *testing.T, a *DesktopApp, name, url, token string) {
	t.Helper()
	err := a.AddShelf(AddShelfParams{
		Name:   name,
		Remote: ShelfSourceParams{Source: shelf.SourcePlainShelf, URL: url, Secret: token},
	})
	if err != nil {
		t.Fatal(err)
	}
}

func TestRemoveShelfDeletesOfflineCopies(t *testing.T) {
	share, other := newTestShare(t, "Emma"), newTestShare(t, "Dracula")
	a, _ := desktopAppReading(t, share, share.serve(t))
	addRemote(t, a, "Other", other.serve(t), other.token(t))
	downloadAll(t, a, loungeID)
	kept := downloadAll(t, a, "other")
	if dirs := offlineDirs(t, a); len(dirs) != 2 {
		t.Fatalf("offline directories = %v, want one per remote shelf", dirs)
	}

	if err := a.RemoveShelf(loungeID); err != nil {
		t.Fatal(err)
	}
	if dirs := offlineDirs(t, a); len(dirs) != 1 {
		t.Fatalf("offline directories = %v, want only the other shelf's", dirs)
	}
	if state, _ := mustShelf(t, a, "other").DownloadStatus(kept); state != shelf.DownloadDownloaded {
		t.Fatalf("the other shelf's book is %q, want it kept", state)
	}
}

func TestRemoveClosedShelfOfflineCopies(t *testing.T) {
	share := newTestShare(t, "Emma")
	a, _ := desktopAppReading(t, share, share.serve(t))
	downloadAll(t, a, loungeID)
	if err := a.app.RemoveShelf(loungeID); err != nil {
		t.Fatal(err)
	}

	if err := a.RemoveShelf(loungeID); err != nil {
		t.Fatal(err)
	}
	if dirs := offlineDirs(t, a); len(dirs) != 0 {
		t.Fatalf("offline directories = %v, want none", dirs)
	}
}

func TestRemoveShelfKeepsSharedCopies(t *testing.T) {
	share := newTestShare(t, "Emma")
	url := share.serve(t)
	a, _ := desktopAppReading(t, share, url)
	addRemote(t, a, "Twin", url, share.token(t))
	downloadAll(t, a, loungeID)

	for _, tc := range []struct {
		id   string
		dirs int
	}{{loungeID, 1}, {"twin", 0}} {
		if err := a.RemoveShelf(tc.id); err != nil {
			t.Fatal(err)
		}
		if dirs := offlineDirs(t, a); len(dirs) != tc.dirs {
			t.Fatalf("after removing %s: offline directories = %v, want %d", tc.id, dirs, tc.dirs)
		}
	}
}

func TestDownloadedBookAfterRestart(t *testing.T) {
	share := newTestShare(t)
	exported, _ := share.exporter.ShelfManager().GetShelf("default_shelf")
	originals := map[string]string{}
	for _, title := range []string{"Emma", "Dracula"} {
		book, err := exported.NewBook(nil, title)
		if err != nil {
			t.Fatal(err)
		}
		originals[book.ID()] = addFileSource(t, book, shelf.BookFormatPDF, []byte("%PDF-1.7 "+title))
	}
	if _, err := exported.ExportBookCache(); err != nil {
		t.Fatal(err)
	}
	srv := httptest.NewServer(share.exporter.DAVExportHandler(share.tokenFile))
	t.Cleanup(srv.Close)
	a, secrets := desktopAppReading(t, share, srv.URL+"/dav/default_shelf/")
	ids := slices.Collect(maps.Keys(originals))
	downloaded, missing := ids[0], ids[1]
	if _, err := mustShelf(t, a, loungeID).DownloadBook(downloaded); err != nil {
		t.Fatal(err)
	}

	srv.Close()
	a.app.Close()
	restarted, err := server.NewApp(&server.AppConf{
		StorePath:   filepath.Join(filepath.Dir(a.shelvesConfigPath), "store"),
		Security:    &server.SecurityConf{Mode: server.SecurityModeNone},
		Credentials: desktopCredentialResolver{store: secrets},
	})
	if err != nil {
		t.Fatal(err)
	}
	a.app = restarted
	conf, err := loadDesktopShelves(a.shelvesConfigPath)
	if err != nil {
		t.Fatal(err)
	}
	if failures := openVirtualShelves(a.app, conf.VirtualShelves); len(failures) != 0 {
		t.Fatalf("opening with the share off = %v", failures)
	}
	if err := mustShelf(t, a, loungeID).WaitReady(t.Context()); err != nil {
		t.Fatal(err)
	}

	a.openedCopiesDir = filepath.Join(t.TempDir(), "opened")
	native := &savingNative{path: filepath.Join(t.TempDir(), "saved")}
	a.native = native
	stubDefaultApp(t, func(string) error { return nil })

	if got := shelfOriginal(t, a, loungeID, downloaded, originals[downloaded]); !strings.HasPrefix(got, "%PDF-1.7 ") {
		t.Fatalf("downloaded book = %q", got)
	}
	if result, err := a.OpenSourceExternally(loungeID, downloaded, originals[downloaded]); err != nil || result.Code != "" {
		t.Fatalf("opening the downloaded book = %+v, %v", result, err)
	}
	if err := a.SaveBookPackage(loungeID, downloaded); err != nil {
		t.Fatalf("saving the downloaded book: %v", err)
	}

	result, err := a.OpenSourceExternally(loungeID, missing, originals[missing])
	if err != nil || result.Code != ExternalOpenNeedsConnection {
		t.Fatalf("opening a book that is not downloaded = %+v, %v; want %s", result, err, ExternalOpenNeedsConnection)
	}
	for name, err := range map[string]error{
		"original": a.SaveSourceDownload(loungeID, missing, originals[missing]),
		"package":  a.SaveBookPackage(loungeID, missing),
	} {
		if err == nil || err.Error() != bookNotDownloadedCode {
			t.Errorf("saving the %s of a book that is not downloaded = %v, want %s", name, err, bookNotDownloadedCode)
		}
	}
}
