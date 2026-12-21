package main

import (
	"encoding/json/v2"
	"errors"
	"net"
	"net/http"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"

	"github.com/voilelab/plainshelf/internal/jsonopt"
	"github.com/voilelab/plainshelf/internal/lanshare"
	"github.com/voilelab/plainshelf/server"
	"github.com/voilelab/plainshelf/shelf"
)

type lanShareEnv struct {
	dataRoot     string
	shelvesConf  string
	serverApp    *server.App
	share        *lanShare
	shelfRootsBy map[string]string
	adverts      *advertLog
}

func newLANShareEnv(t *testing.T) *lanShareEnv {
	t.Helper()
	oldAddrs, oldListen, oldSave, oldAdvertise := lanAddresses, lanListen, saveLANShare, lanAdvertise
	lanListen = listenAnyPort("")
	lanAddresses = func() ([]string, error) { return []string{"127.0.0.1"}, nil }
	adverts := &advertLog{live: map[*fakeAdvert]string{}}
	lanAdvertise = adverts.advertise
	t.Cleanup(func() {
		lanAddresses, lanListen, saveLANShare, lanAdvertise = oldAddrs, oldListen, oldSave, oldAdvertise
	})

	dataRoot := t.TempDir()
	env := &lanShareEnv{
		dataRoot:     dataRoot,
		shelvesConf:  filepath.Join(dataRoot, "shelves.json"),
		shelfRootsBy: map[string]string{"a": t.TempDir(), "b": t.TempDir()},
		adverts:      adverts,
	}
	conf := &desktopShelvesConfig{}
	var shelves []*shelf.ShelfConfWithID
	for _, id := range []string{"a", "b"} {
		conf.Shelves = append(conf.Shelves, desktopShelfEntry{ID: id, Name: "Shelf " + id, LibRoot: env.shelfRootsBy[id]})
		shelves = append(shelves, &shelf.ShelfConfWithID{ID: id, LibRoot: env.shelfRootsBy[id]})
	}
	if err := saveDesktopShelves(env.shelvesConf, conf); err != nil {
		t.Fatal(err)
	}

	app, err := server.NewApp(&server.AppConf{
		Shelves:   shelves,
		StorePath: t.TempDir(),
		Security:  &server.SecurityConf{Mode: server.SecurityModeNone},
	})
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { _ = app.Close() })
	if err := app.Start(); err != nil {
		t.Fatal(err)
	}
	for _, data := range app.ShelfManager().GetAllShelves() {
		if err := data.WaitReady(t.Context()); err != nil {
			t.Fatal(err)
		}
	}
	env.serverApp = app
	env.share = env.reopen(t)
	return env
}

func listenAnyPort(host string) func(network, addr string) (net.Listener, error) {
	return func(network, addr string) (net.Listener, error) {
		h, _, err := net.SplitHostPort(addr)
		if err != nil {
			return nil, err
		}
		if host != "" {
			h = host
		}
		return net.Listen(network, net.JoinHostPort(h, "0"))
	}
}

func (e *lanShareEnv) reopen(t *testing.T) *lanShare {
	t.Helper()
	s := newLANShare(e.serverApp, e.dataRoot, e.shelvesConf)
	t.Cleanup(s.stop)
	return s
}

func lanGet(t *testing.T, st LANShareStatus, path, token string) int {
	t.Helper()
	req, err := http.NewRequestWithContext(t.Context(), "PROPFIND", st.URL+path, nil)
	if err != nil {
		t.Fatal(err)
	}
	req.Header.Set("Depth", "0")
	if token != "" {
		req.Header.Set("Authorization", "Bearer "+token)
	}
	resp, err := http.DefaultClient.Do(req)
	if err != nil {
		t.Fatalf("PROPFIND %s: %v", path, err)
	}
	resp.Body.Close()
	return resp.StatusCode
}

func TestLANShareOffByDefault(t *testing.T) {
	env := newLANShareEnv(t)
	env.share.startSaved()
	st, err := env.share.status()
	if err != nil {
		t.Fatal(err)
	}
	if st.Enabled || st.Running || st.URL != "" || st.Token != "" {
		t.Fatalf("fresh status = %+v, want off", st)
	}
	for _, s := range st.Shelves {
		if s.Shared {
			t.Errorf("shelf %s shared by default", s.ID)
		}
	}
	if _, err := os.Stat(filepath.Join(env.dataRoot, lanShareTokenName)); !os.IsNotExist(err) {
		t.Errorf("token file exists before sharing was turned on: %v", err)
	}
}

func TestLANShareStartStop(t *testing.T) {
	env := newLANShareEnv(t)
	st, err := env.share.apply(LANShareParams{Enabled: true, ShelfIDs: []string{"a"}})
	if err != nil {
		t.Fatal(err)
	}
	if !st.Running || st.Host != "127.0.0.1" || !strings.HasPrefix(st.URL, "http://127.0.0.1:") || !strings.HasSuffix(st.URL, "/dav/") {
		t.Fatalf("status after enabling = %+v", st)
	}
	if st.Token == "" || !strings.HasPrefix(st.QRCode, "data:image/png;base64,") {
		t.Fatalf("missing token or QR code: %+v", st)
	}
	shared, err := lanshare.Parse(st.ShareText)
	if err != nil || shared.Token != st.Token || len(shared.Shelves) != 1 || shared.Shelves[0].ID != "a" {
		t.Fatalf("share text = %q (%v), want a payload for shelf a with the token", st.ShareText, err)
	}

	if code := lanGet(t, st, "a/", st.Token); code != http.StatusMultiStatus {
		t.Errorf("PROPFIND shared shelf = %d, want 207", code)
	}
	if code := lanGet(t, st, "a/", ""); code != http.StatusUnauthorized {
		t.Errorf("PROPFIND without token = %d, want 401", code)
	}
	for _, path := range []string{"b/", "b/shelf.json", ""} {
		if code := lanGet(t, st, path, st.Token); code != http.StatusNotFound {
			t.Errorf("PROPFIND %q = %d, want 404", path, code)
		}
	}

	st2, err := env.share.apply(LANShareParams{Enabled: true, ShelfIDs: []string{"b"}})
	if err != nil {
		t.Fatal(err)
	}
	if st2.URL != st.URL {
		t.Errorf("URL changed with the selection: %q -> %q", st.URL, st2.URL)
	}
	if code := lanGet(t, st2, "a/", st.Token); code != http.StatusNotFound {
		t.Errorf("PROPFIND unticked shelf = %d, want 404", code)
	}
	if code := lanGet(t, st2, "b/", st.Token); code != http.StatusMultiStatus {
		t.Errorf("PROPFIND ticked shelf = %d, want 207", code)
	}

	addr := strings.TrimSuffix(strings.TrimPrefix(st.URL, "http://"), "/dav/")
	st3, err := env.share.apply(LANShareParams{Enabled: false, ShelfIDs: []string{"b"}})
	if err != nil {
		t.Fatal(err)
	}
	if st3.Running || st3.URL != "" || st3.Token != "" {
		t.Fatalf("status after disabling = %+v", st3)
	}

	conn, err := net.DialTimeout("tcp", addr, time.Second)
	if err == nil {
		conn.Close()
		t.Fatalf("export still accepts connections on %s after disabling", addr)
	}
	ln, err := net.Listen("tcp", addr)
	if err != nil {
		t.Fatalf("port not released: %v", err)
	}
	ln.Close()
}

func lanHostStatus(t *testing.T, st LANShareStatus, host string) int {
	t.Helper()
	req, err := http.NewRequestWithContext(t.Context(), "PROPFIND", st.URL+"a/", nil)
	if err != nil {
		t.Fatal(err)
	}
	req.Host = host
	req.Header.Set("Depth", "0")
	req.Header.Set("Authorization", "Bearer "+st.Token)
	resp, err := http.DefaultClient.Do(req)
	if err != nil {
		t.Fatalf("PROPFIND Host %q: %v", host, err)
	}
	resp.Body.Close()
	return resp.StatusCode
}

func TestLANShareHostCheck(t *testing.T) {
	env := newLANShareEnv(t)
	st, err := env.share.apply(LANShareParams{Enabled: true, ShelfIDs: []string{"a"}})
	if err != nil {
		t.Fatal(err)
	}
	_, port, _ := net.SplitHostPort(strings.TrimSuffix(strings.TrimPrefix(st.URL, "http://"), "/dav/"))

	for _, host := range []string{"127.0.0.1:" + port, mdnsHostName() + ":" + port, strings.ToUpper(mdnsHostName())} {
		if code := lanHostStatus(t, st, host); code != http.StatusMultiStatus {
			t.Errorf("PROPFIND Host %q = %d, want 207", host, code)
		}
	}
	for _, host := range []string{"evil.example:" + port, "other.local:" + port} {
		if code := lanHostStatus(t, st, host); code != http.StatusMisdirectedRequest {
			t.Errorf("PROPFIND Host %q = %d, want 421", host, code)
		}
	}
}

func TestLANShareQRPayload(t *testing.T) {
	env := newLANShareEnv(t)
	st, err := env.share.apply(LANShareParams{Enabled: true, ShelfIDs: []string{"a"}})
	if err != nil {
		t.Fatal(err)
	}
	text, err := json.Marshal(newLANShareQRPayload(st), jsonopt.API())
	if err != nil {
		t.Fatal(err)
	}
	var got struct {
		V       int    `json:"v"`
		URL     string `json:"url"`
		Token   string `json:"token"`
		Shelves []struct {
			ID   string `json:"id"`
			Name string `json:"name"`
			URL  string `json:"url"`
		} `json:"shelves"`
	}
	if err := json.Unmarshal(text, &got); err != nil {
		t.Fatal(err)
	}
	if got.V != 1 || got.URL != st.URL || got.Token != st.Token {
		t.Fatalf("payload = %s", text)
	}

	if len(got.Shelves) != 1 || got.Shelves[0].ID != "a" || got.Shelves[0].Name != "Shelf a" || got.Shelves[0].URL != st.URL+"a/" {
		t.Fatalf("shelves = %s", text)
	}
	if strings.Contains(string(text), `"b"`) || strings.Contains(string(text), "Shelf b") {
		t.Errorf("unticked shelf in payload: %s", text)
	}
	for _, u := range []string{got.URL, got.Shelves[0].URL} {
		if strings.Contains(u, got.Token) {
			t.Errorf("token in URL %q", u)
		}
	}
	if code := lanGet(t, st, "a/", got.Token); code != http.StatusMultiStatus {
		t.Errorf("PROPFIND shelf URL = %d, want 207", code)
	}

	st, err = env.share.apply(LANShareParams{Enabled: true, ShelfIDs: []string{}})
	if err != nil {
		t.Fatal(err)
	}
	text, err = json.Marshal(newLANShareQRPayload(st), jsonopt.API())
	if err != nil {
		t.Fatal(err)
	}
	if !strings.Contains(string(text), `"shelves":[]`) {
		t.Errorf("payload with nothing ticked = %s, want empty shelves", text)
	}
}

func TestLANShareSurvivesRestart(t *testing.T) {
	env := newLANShareEnv(t)
	st, err := env.share.apply(LANShareParams{Enabled: true, ShelfIDs: []string{"b"}})
	if err != nil {
		t.Fatal(err)
	}
	env.share.stop()

	data, err := os.ReadFile(filepath.Join(env.dataRoot, lanShareConfigName))
	if err != nil {
		t.Fatal(err)
	}
	var saved lanShareConfig
	if err := json.Unmarshal(data, &saved); err != nil {
		t.Fatal(err)
	}
	if !saved.Enabled || len(saved.ShelfIDs) != 1 || saved.ShelfIDs[0] != "b" {
		t.Errorf("saved config = %+v", saved)
	}
	for id, root := range env.shelfRootsBy {
		for _, name := range []string{lanShareConfigName, lanShareTokenName} {
			if _, err := os.Stat(filepath.Join(root, name)); err == nil {
				t.Errorf("%s written into shelf %s", name, id)
			}
		}
	}

	again := env.reopen(t)
	again.startSaved()
	st2, err := again.status()
	if err != nil {
		t.Fatal(err)
	}
	if !st2.Running || st2.Token != st.Token {
		t.Fatalf("after restart: running=%v token changed=%v (%s)", st2.Running, st2.Token != st.Token, st2.Error)
	}
	if code := lanGet(t, st2, "b/", st.Token); code != http.StatusMultiStatus {
		t.Errorf("PROPFIND after restart = %d, want 207", code)
	}
}

func TestLANShareRefusesForeignHost(t *testing.T) {
	env := newLANShareEnv(t)
	for _, host := range []string{"0.0.0.0", "10.9.9.9"} {
		st, err := env.share.apply(LANShareParams{Enabled: true, Host: host})
		if err == nil || st.Running || st.Enabled {
			t.Errorf("host %s: err=%v status=%+v, want refused and off", host, err, st)
		}
	}
}

func TestLANShareSavedMissingAddress(t *testing.T) {
	env := newLANShareEnv(t)
	if _, err := env.share.apply(LANShareParams{Enabled: true}); err != nil {
		t.Fatal(err)
	}
	env.share.stop()

	lanAddresses = func() ([]string, error) { return []string{"192.0.2.7"}, nil }
	again := env.reopen(t)
	again.startSaved()
	st, err := again.status()
	if err != nil {
		t.Fatal(err)
	}
	if !st.Enabled || st.Running || st.Error == "" {
		t.Errorf("status = %+v, want enabled, not running, with an error", st)
	}
}

func TestLANShareRecoversFromGoneAddress(t *testing.T) {
	env := newLANShareEnv(t)
	if _, err := env.share.apply(LANShareParams{Enabled: true}); err != nil {
		t.Fatal(err)
	}
	env.share.stop()

	lanAddresses = func() ([]string, error) { return []string{"192.0.2.7"}, nil }
	lanListen = listenAnyPort("127.0.0.1")
	again := env.reopen(t)
	again.startSaved()

	st, err := again.status()
	if err != nil {
		t.Fatal(err)
	}
	if st.Host != "192.0.2.7" {
		t.Fatalf("status host = %q, want the current address", st.Host)
	}
	for _, host := range []string{"127.0.0.1", ""} {
		if _, err := again.apply(LANShareParams{Enabled: false}); err != nil {
			t.Fatal(err)
		}
		st, err = again.apply(LANShareParams{Enabled: true, Host: host})
		if err != nil {
			t.Fatalf("host %q: %v", host, err)
		}
		if !st.Running || st.Host != "192.0.2.7" {
			t.Errorf("host %q: status = %+v, want running on 192.0.2.7", host, st)
		}
	}
}

func failSave(t *testing.T) (restore func()) {
	t.Helper()
	real := saveLANShare
	saveLANShare = func(string, lanShareConfig) error { return errors.New("disk full") }
	return func() { saveLANShare = real }
}

func lanDialable(addr string) bool {
	conn, err := net.DialTimeout("tcp", addr, time.Second)
	if err != nil {
		return false
	}
	conn.Close()
	return true
}

func TestLANShareUnsavedEnableDoesNotOpen(t *testing.T) {
	env := newLANShareEnv(t)
	restore := failSave(t)
	st, err := env.share.apply(LANShareParams{Enabled: true, ShelfIDs: []string{"a"}})
	restore()
	if err == nil {
		t.Fatal("apply succeeded with an unwritable config")
	}
	if st.Running || st.Enabled || env.share.isShared("a") {
		t.Errorf("status = %+v, want nothing applied", st)
	}
}

func TestLANShareUnsavedWideningDoesNotApply(t *testing.T) {
	env := newLANShareEnv(t)
	st, err := env.share.apply(LANShareParams{Enabled: true, ShelfIDs: []string{"a"}})
	if err != nil {
		t.Fatal(err)
	}
	restore := failSave(t)
	_, err = env.share.apply(LANShareParams{Enabled: true, ShelfIDs: []string{"a", "b"}})
	restore()
	if err == nil {
		t.Fatal("apply succeeded with an unwritable config")
	}
	if code := lanGet(t, st, "b/", st.Token); code != http.StatusNotFound {
		t.Errorf("PROPFIND unsaved shelf = %d, want 404", code)
	}
}

func TestLANShareUnsavedDisableStopsAndSaysSo(t *testing.T) {
	env := newLANShareEnv(t)
	st, err := env.share.apply(LANShareParams{Enabled: true, ShelfIDs: []string{"a"}})
	if err != nil {
		t.Fatal(err)
	}
	addr := strings.TrimSuffix(strings.TrimPrefix(st.URL, "http://"), "/dav/")

	restore := failSave(t)
	if _, err := env.share.apply(LANShareParams{Enabled: false, ShelfIDs: []string{"a"}}); err == nil {
		t.Fatal("apply hid the failed save")
	}

	if lanDialable(addr) {
		t.Fatal("export still listening after switching off")
	}

	st2, err := env.share.status()
	if err != nil {
		t.Fatal(err)
	}
	if st2.Running || !strings.Contains(st2.Error, "not saved") {
		t.Errorf("status = %+v, want stopped with the unsaved warning", st2)
	}

	restore()
	st3, err := env.share.apply(LANShareParams{Enabled: false, ShelfIDs: []string{"a"}})
	if err != nil {
		t.Fatal(err)
	}
	if st3.Error != "" {
		t.Errorf("warning kept after a successful save: %q", st3.Error)
	}
	if saved, _ := loadLANShareConfig(filepath.Join(env.dataRoot, lanShareConfigName)); saved.Enabled {
		t.Error("lan_share.json still enabled after the retry")
	}
}

func TestLANShareRejectsUnknownShelf(t *testing.T) {
	env := newLANShareEnv(t)
	if _, err := env.share.apply(LANShareParams{Enabled: true, ShelfIDs: []string{"nope"}}); err == nil {
		t.Fatal("apply accepted an unknown shelf")
	}
	if st, _ := env.share.status(); st.Running {
		t.Error("listener started for a refused selection")
	}
}

func TestLANShareForgetsRemovedShelf(t *testing.T) {
	env := newLANShareEnv(t)
	if _, err := env.share.apply(LANShareParams{Enabled: false, ShelfIDs: []string{"a", "b"}}); err != nil {
		t.Fatal(err)
	}
	if err := env.share.forgetShelf("a"); err != nil {
		t.Fatal(err)
	}
	if env.share.isShared("a") || !env.share.isShared("b") {
		t.Error("forgetShelf did not drop only the removed shelf")
	}
	saved, err := loadLANShareConfig(filepath.Join(env.dataRoot, lanShareConfigName))
	if err != nil {
		t.Fatal(err)
	}
	if len(saved.ShelfIDs) != 1 || saved.ShelfIDs[0] != "b" {
		t.Errorf("saved shelf ids = %v, want [b]", saved.ShelfIDs)
	}
}

func TestLANShareRotateToken(t *testing.T) {
	env := newLANShareEnv(t)
	st, err := env.share.apply(LANShareParams{Enabled: true, ShelfIDs: []string{"a"}})
	if err != nil {
		t.Fatal(err)
	}
	rotated, err := env.share.rotateToken()
	if err != nil {
		t.Fatal(err)
	}
	if rotated.Token == "" || rotated.Token == st.Token {
		t.Fatalf("token not replaced: %q", rotated.Token)
	}
	if code := lanGet(t, rotated, "a/", st.Token); code != http.StatusUnauthorized {
		t.Errorf("old token = %d, want 401", code)
	}
	if code := lanGet(t, rotated, "a/", rotated.Token); code != http.StatusMultiStatus {
		t.Errorf("new token = %d, want 207", code)
	}
}

func TestLANAddressesExcludeLoopback(t *testing.T) {
	addrs, err := detectLANAddresses()
	if err != nil {
		t.Fatal(err)
	}
	for _, a := range addrs {
		ip := net.ParseIP(a)
		if ip == nil || ip.To4() == nil || ip.IsLoopback() || ip.IsUnspecified() || ip.IsLinkLocalUnicast() {
			t.Errorf("unexpected address %q", a)
		}
	}
}
