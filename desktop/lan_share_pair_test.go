package main

import (
	"bytes"
	"io"
	"log"
	"net/http"
	"strings"
	"testing"
	"time"

	"github.com/voilelab/plainshelf/internal/lanshare"
	"github.com/voilelab/plainshelf/server"
)

func pairShareOn(t *testing.T) (*lanShareEnv, LANShareStatus) {
	t.Helper()
	env := newLANShareEnv(t)
	st, err := env.share.apply(LANShareParams{Enabled: true, ShelfIDs: []string{"a"}})
	if err != nil {
		t.Fatal(err)
	}
	return env, st
}

func startPair(t *testing.T, env *lanShareEnv) LANSharePairing {
	t.Helper()
	st, err := env.share.startPairing()
	if err != nil {
		t.Fatal(err)
	}
	if st.Pairing.State != lanPairActive || len(st.Pairing.Code) != lanshare.PairCodeDigits || st.Pairing.ExpiresAt == 0 {
		t.Fatalf("pairing after start = %+v", st.Pairing)
	}
	return st.Pairing
}

func pairURL(st LANShareStatus) string {
	return strings.TrimSuffix(st.URL, "/dav/") + lanshare.PairPath
}

func pairPost(t *testing.T, st LANShareStatus, method, body string, edit func(*http.Request)) (int, string) {
	t.Helper()
	req, err := http.NewRequestWithContext(t.Context(), method, pairURL(st), strings.NewReader(body))
	if err != nil {
		t.Fatal(err)
	}
	req.Header.Set("Content-Type", "application/json")
	if edit != nil {
		edit(req)
	}
	resp, err := http.DefaultClient.Do(req)
	if err != nil {
		t.Fatal(err)
	}
	defer resp.Body.Close()
	data, _ := io.ReadAll(resp.Body)
	return resp.StatusCode, string(data)
}

func codeBody(code string) string { return `{"code":"` + code + `"}` }

func wrongCode(code string) string {
	if code == "000000" {
		return "000001"
	}
	return "000000"
}

func TestLANPairNoPairingIs404(t *testing.T) {
	_, st := pairShareOn(t)
	for _, method := range []string{http.MethodPost, http.MethodGet, "PROPFIND"} {
		if code, _ := pairPost(t, st, method, codeBody("123456"), nil); code != http.StatusNotFound {
			t.Errorf("%s /pair without a pairing = %d, want 404", method, code)
		}
	}
}

func TestLANPairSuccessReturnsPayload(t *testing.T) {
	env, st := pairShareOn(t)
	p := startPair(t, env)

	code, body := pairPost(t, st, http.MethodPost, codeBody(p.Code), nil)
	if code != http.StatusOK {
		t.Fatalf("POST correct code = %d", code)
	}
	got, err := lanshare.Parse(body)
	if err != nil || got.Token != st.Token || len(got.Shelves) != 1 || got.Shelves[0].ID != "a" {
		t.Fatalf("payload = %q (%v)", body, err)
	}
	after, err := env.share.status()
	if err != nil {
		t.Fatal(err)
	}
	if after.Pairing.State != lanPairPaired || after.Pairing.Code != "" || after.Pairing.Device != "127.0.0.1" {
		t.Fatalf("pairing after success = %+v", after.Pairing)
	}
	if after.Token != st.Token {
		t.Errorf("pairing rotated the token")
	}
	if code, _ := pairPost(t, st, http.MethodPost, codeBody(p.Code), nil); code != http.StatusNotFound {
		t.Errorf("replayed code = %d, want 404", code)
	}
}

func TestLANPairClientRoundTrip(t *testing.T) {
	env, st := pairShareOn(t)
	p := startPair(t, env)
	got, err := lanshare.Pair(t.Context(), st.URL, p.Code[:3]+" "+p.Code[3:])
	if err != nil || got.Token != st.Token {
		t.Fatalf("Pair = %+v, %v", got, err)
	}
}

func TestLANPairWrongCodesVoid(t *testing.T) {
	env, st := pairShareOn(t)
	p := startPair(t, env)
	for i := 1; i <= lanPairAttempts; i++ {
		code, body := pairPost(t, st, http.MethodPost, codeBody(wrongCode(p.Code)), nil)
		if code != http.StatusForbidden {
			t.Fatalf("wrong attempt %d = %d, want 403", i, code)
		}
		if strings.Contains(body, "left") || strings.ContainsAny(strings.TrimSpace(body), "0123456789") {
			t.Errorf("wrong attempt %d disclosed something: %q", i, body)
		}
	}
	if code, _ := pairPost(t, st, http.MethodPost, codeBody(p.Code), nil); code != http.StatusNotFound {
		t.Errorf("correct code after the limit = %d, want 404", code)
	}
	after, _ := env.share.status()
	if after.Pairing.State != lanPairVoided || after.Pairing.Code != "" {
		t.Fatalf("pairing after the limit = %+v", after.Pairing)
	}

	p = startPair(t, env)
	if code, _ := pairPost(t, st, http.MethodPost, codeBody(p.Code), nil); code != http.StatusOK {
		t.Errorf("new pairing after voiding = %d, want 200", code)
	}
}

func TestLANPairRestartResetsAttempts(t *testing.T) {
	env, st := pairShareOn(t)
	old := startPair(t, env)
	for range lanPairAttempts - 1 {
		pairPost(t, st, http.MethodPost, codeBody(wrongCode(old.Code)), nil)
	}
	p := startPair(t, env)
	if p.Code != old.Code {
		if code, _ := pairPost(t, st, http.MethodPost, codeBody(old.Code), nil); code != http.StatusForbidden {
			t.Errorf("replaced code = %d, want 403", code)
		}
	}
	if code, _ := pairPost(t, st, http.MethodPost, codeBody(p.Code), nil); code != http.StatusOK {
		t.Errorf("current code after restart = %d, want 200", code)
	}
}

func TestLANPairExpires(t *testing.T) {
	old := lanPairLifetime
	lanPairLifetime = 50 * time.Millisecond
	t.Cleanup(func() { lanPairLifetime = old })
	env, st := pairShareOn(t)
	changed := make(chan LANShareStatus, 16)
	env.share.watch(func(s LANShareStatus) { changed <- s })
	p := startPair(t, env)

	deadline := time.After(5 * time.Second)
wait:
	for {
		select {
		case s := <-changed:
			if s.Pairing.State == lanPairExpired {
				break wait
			}
		case <-deadline:
			t.Fatal("no change notification for the expiry")
		}
	}
	if code, _ := pairPost(t, st, http.MethodPost, codeBody(p.Code), nil); code != http.StatusNotFound {
		t.Errorf("expired code = %d, want 404", code)
	}
}

func TestLANPairRefusesUnacceptable(t *testing.T) {
	env, st := pairShareOn(t)
	p := startPair(t, env)
	cases := map[string]struct {
		body string
		edit func(*http.Request)
	}{
		"dns host":    {codeBody(p.Code), func(r *http.Request) { r.Host = "rebind.example:20001" }},
		"origin":      {codeBody(p.Code), func(r *http.Request) { r.Header.Set("Origin", "http://evil.example") }},
		"not json":    {"code=" + p.Code, nil},
		"no code":     {`{"pin":"123456"}`, nil},
		"number code": {`{"code":123456}`, nil},
		"oversized":   {`{"code":"` + p.Code + `","pad":"` + strings.Repeat("x", 2048) + `"}`, nil},
	}
	for name, c := range cases {
		for range lanPairAttempts {
			if code, _ := pairPost(t, st, http.MethodPost, c.body, c.edit); code != http.StatusNotFound {
				t.Fatalf("%s = %d, want 404", name, code)
			}
		}
	}
	code, _ := pairPost(t, st, http.MethodGet, "", nil)
	if code != http.StatusMethodNotAllowed {
		t.Errorf("GET during a pairing = %d, want 405", code)
	}
	if code, _ := pairPost(t, st, http.MethodPost, codeBody(p.Code), nil); code != http.StatusOK {
		t.Errorf("correct code after refused requests = %d, want 200 (they must not count)", code)
	}
}

func TestLANPairLeavesDAVUnchanged(t *testing.T) {
	env, st := pairShareOn(t)
	startPair(t, env)
	if code := lanGet(t, st, "a/", ""); code != http.StatusUnauthorized {
		t.Errorf("PROPFIND without token during pairing = %d, want 401", code)
	}
	if code := lanGet(t, st, "a/", st.Token); code != http.StatusMultiStatus {
		t.Errorf("PROPFIND with token during pairing = %d, want 207", code)
	}
	req, err := http.NewRequestWithContext(t.Context(), http.MethodPut, st.URL+"a/x.txt", strings.NewReader("x"))
	if err != nil {
		t.Fatal(err)
	}
	req.Header.Set("Authorization", "Bearer "+st.Token)
	resp, err := http.DefaultClient.Do(req)
	if err != nil {
		t.Fatal(err)
	}
	resp.Body.Close()
	if resp.StatusCode != http.StatusMethodNotAllowed {
		t.Errorf("PUT during pairing = %d, want 405", resp.StatusCode)
	}
}

func TestLANPairCancelledByRotateAndStop(t *testing.T) {
	env, st := pairShareOn(t)
	p := startPair(t, env)
	rotated, err := env.share.rotateToken()
	if err != nil {
		t.Fatal(err)
	}
	if rotated.Pairing.State != "" {
		t.Errorf("pairing after Replace token = %+v", rotated.Pairing)
	}
	if code, _ := pairPost(t, st, http.MethodPost, codeBody(p.Code), nil); code != http.StatusNotFound {
		t.Errorf("code after Replace token = %d, want 404", code)
	}

	startPair(t, env)
	if err := env.share.disable(); err != nil {
		t.Fatal(err)
	}
	if _, err := env.share.startPairing(); err == nil {
		t.Error("pairing started while sharing is off")
	}
	on, err := env.share.apply(LANShareParams{Enabled: true, ShelfIDs: []string{"a"}})
	if err != nil {
		t.Fatal(err)
	}
	if on.Pairing.State != "" {
		t.Errorf("pairing survived turning sharing off: %+v", on.Pairing)
	}
}

func TestLANPairCodeNeverLogged(t *testing.T) {
	var buf bytes.Buffer
	oldOut, oldFlags := log.Writer(), log.Flags()
	log.SetOutput(&buf)
	log.SetFlags(0)
	t.Cleanup(func() { log.SetOutput(oldOut); log.SetFlags(oldFlags) })
	env, st := pairShareOn(t)

	var codes []string
	p := startPair(t, env)
	codes = append(codes, p.Code)
	for range lanPairAttempts {
		pairPost(t, st, http.MethodPost, codeBody(wrongCode(p.Code)), nil)
	}
	p = startPair(t, env)
	codes = append(codes, p.Code)
	pairPost(t, st, http.MethodPost, codeBody(p.Code), nil)

	out := buf.String()
	for _, want := range []string{"pairing started", "voided", "paired a device from 127.0.0.1"} {
		if !strings.Contains(out, want) {
			t.Errorf("log lacks %q:\n%s", want, out)
		}
	}
	for _, c := range append(codes, wrongCode(codes[0])) {
		if strings.Contains(out, c) {
			t.Errorf("log contains a code %q:\n%s", c, out)
		}
	}
	if strings.Contains(out, st.Token) {
		t.Errorf("log contains the token")
	}
}

func TestLANPairRotateDuringRedeem(t *testing.T) {
	env, st := pairShareOn(t)
	p := startPair(t, env)

	env.share.mu.Lock()
	done := make(chan int, 1)
	go func() {
		code, _ := pairPost(t, st, http.MethodPost, codeBody(p.Code), nil)
		done <- code
	}()
	time.Sleep(100 * time.Millisecond)
	if _, err := server.RotateDAVExportToken(env.share.tokenFile); err != nil {
		env.share.mu.Unlock()
		t.Fatal(err)
	}
	env.share.pair.cancel()
	env.share.mu.Unlock()

	if code := <-done; code != http.StatusNotFound {
		t.Errorf("code redeemed across Replace token = %d, want 404", code)
	}
}
