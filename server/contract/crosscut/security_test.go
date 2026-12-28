package crosscut_test

import (
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"slices"
	"strings"
	"testing"

	"github.com/voilelab/plainshelf/server/contract/apitest"

	"github.com/voilelab/plainshelf/server"
	"go.yaml.in/yaml/v3"
)

const mutationBody = `true`

func TestAPIMutationsRequireLocalToken(t *testing.T) {
	env := apitest.New(t, apitest.WithSecurity(apitest.LocalTokenSecurity()))

	if len(env.App.SecurityToken()) < 32 {
		t.Fatalf("security token length = %d, want at least 32", len(env.App.SecurityToken()))
	}

	rec := env.DoRaw(httptest.NewRequest(http.MethodGet, "/health", nil))
	apitest.AssertStatus(t, rec, http.StatusOK)
	if strings.TrimSpace(rec.Body.String()) != "1" {
		t.Fatalf("health body = %q, want 1", rec.Body.String())
	}

	rec = env.DoRaw(httptest.NewRequest(http.MethodGet, apitest.BooksURL(), nil))
	apitest.AssertStatus(t, rec, http.StatusOK)

	rec = env.DoRaw(httptest.NewRequest(http.MethodPost, apitest.SettingPath, strings.NewReader(mutationBody)))
	apitest.AssertStatus(t, rec, http.StatusUnauthorized)

	req := httptest.NewRequest(http.MethodPost, apitest.SettingPath, strings.NewReader(mutationBody))
	req.Header.Set(env.App.SecurityTokenHeader(), "wrong-token")
	rec = env.DoRaw(req)
	apitest.AssertStatus(t, rec, http.StatusUnauthorized)

	req = httptest.NewRequest(http.MethodPost, apitest.SettingPath, strings.NewReader(mutationBody))
	req.Header.Set(env.App.SecurityTokenHeader(), env.App.SecurityToken())
	rec = env.DoRaw(req)
	apitest.AssertStatus(t, rec, http.StatusNoContent)
}

func TestAPISecurityOriginAndCORSContract(t *testing.T) {
	env := apitest.New(t, apitest.WithSecurity(apitest.LocalTokenSecurity()))

	req := httptest.NewRequest(http.MethodPost, apitest.SettingPath, strings.NewReader(mutationBody))
	req.Header.Set(env.App.SecurityTokenHeader(), env.App.SecurityToken())
	req.Header.Set("Origin", "http://evil.example")
	rec := env.DoRaw(req)
	apitest.AssertStatus(t, rec, http.StatusForbidden)
	if got := rec.Header().Get("Access-Control-Allow-Origin"); got != "" {
		t.Fatalf("disallowed CORS origin header = %q, want empty", got)
	}

	req = httptest.NewRequest(http.MethodPost, apitest.SettingPath, strings.NewReader(mutationBody))
	req.Header.Set(env.App.SecurityTokenHeader(), env.App.SecurityToken())
	req.Header.Set("Origin", "http://localhost:20000")
	rec = env.DoRaw(req)
	apitest.AssertStatus(t, rec, http.StatusNoContent)
	if got := rec.Header().Get("Access-Control-Allow-Origin"); got != "http://localhost:20000" {
		t.Fatalf("allowed CORS origin header = %q, want http://localhost:20000", got)
	}

	if got := rec.Header().Get("Access-Control-Expose-Headers"); got != "X-Request-Id, Content-Disposition" {
		t.Fatalf("exposed headers = %q, want X-Request-Id and Content-Disposition", got)
	}

	req = httptest.NewRequest(http.MethodPost, apitest.SettingPath, strings.NewReader(mutationBody))
	req.Header.Set(env.App.SecurityTokenHeader(), env.App.SecurityToken())
	req.Header.Set("Referer", "http://localhost:20000/books")
	rec = env.DoRaw(req)
	apitest.AssertStatus(t, rec, http.StatusNoContent)

	req = httptest.NewRequest(http.MethodOptions, apitest.SettingPath, nil)
	req.Header.Set("Origin", "http://localhost:20000")
	req.Header.Set("Access-Control-Request-Method", "POST")
	rec = env.DoRaw(req)
	apitest.AssertStatus(t, rec, http.StatusNoContent)
	if got := rec.Header().Get("Access-Control-Allow-Origin"); got != "http://localhost:20000" {
		t.Fatalf("preflight origin header = %q, want http://localhost:20000", got)
	}
}

func TestAPISecurityContainerDefaults(t *testing.T) {
	confPath := filepath.Join(apitest.RepoRoot(t), "docker", "config.yaml")
	bs, err := os.ReadFile(confPath)
	if err != nil {
		t.Fatalf("read %s: %v", confPath, err)
	}

	var conf server.SrvConf
	if err := yaml.Unmarshal(bs, &conf); err != nil {
		t.Fatalf("parse %s: %v", confPath, err)
	}
	if conf.AppConf == nil || conf.AppConf.Security == nil {
		t.Fatalf("container config has no app_conf.security block")
	}

	env := apitest.New(t, apitest.WithSecurity(conf.AppConf.Security))

	rec := env.DoRaw(httptest.NewRequest(http.MethodPost, apitest.SettingPath, strings.NewReader(mutationBody)))
	apitest.AssertStatus(t, rec, http.StatusUnauthorized)

	req := httptest.NewRequest(http.MethodPost, apitest.SettingPath, strings.NewReader(mutationBody))
	req.Header.Set(env.App.SecurityTokenHeader(), env.App.SecurityToken())
	rec = env.DoRaw(req)
	apitest.AssertStatus(t, rec, http.StatusNoContent)
}

func TestAPISecurityProtectReadOptionContract(t *testing.T) {
	security := apitest.LocalTokenSecurity()
	security.ProtectRead = true
	env := apitest.New(t, apitest.WithSecurity(security))

	rec := env.DoRaw(httptest.NewRequest(http.MethodGet, apitest.BooksURL(), nil))
	apitest.AssertStatus(t, rec, http.StatusUnauthorized)

	req := httptest.NewRequest(http.MethodGet, apitest.BooksURL(), nil)
	req.Header.Set("Authorization", "Bearer "+env.App.SecurityToken())
	rec = env.DoRaw(req)
	apitest.AssertStatus(t, rec, http.StatusOK)
}

// A browser leaves the default port out of Origin and Referer, so the same
// origin written with or without it has to match; nothing else may merge.
func TestAPISecurityOriginDefaultPortContract(t *testing.T) {
	cases := []struct {
		name    string
		allowed string
		origin  string
		ok      bool
	}{
		{"http listed with :80", "http://demo.example:80", "http://demo.example", true},
		{"https listed with :443", "https://demo.example:443", "https://demo.example", true},
		{"http request with :80", "http://demo.example", "http://demo.example:80", true},
		{"https request with :443", "https://demo.example", "https://demo.example:443", true},
		{"non-default port", "http://demo.example", "http://demo.example:8080", false},
		{"non-default port listed", "http://demo.example:8080", "http://demo.example", false},
		{"https on :80", "https://demo.example:80", "https://demo.example", false},
		{"http on :443", "http://demo.example:443", "http://demo.example", false},
		{"unlisted host", "http://demo.example:80", "http://other.example", false},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			security := apitest.LocalTokenSecurity()
			security.AllowedOrigins = []string{tc.allowed}
			env := apitest.New(t, apitest.WithSecurity(security))
			want := http.StatusForbidden
			if tc.ok {
				want = http.StatusNoContent
			}

			req := httptest.NewRequest(http.MethodPost, apitest.SettingPath, strings.NewReader(mutationBody))
			req.Header.Set(env.App.SecurityTokenHeader(), env.App.SecurityToken())
			req.Header.Set("Origin", tc.origin)
			rec := env.DoRaw(req)
			apitest.AssertStatus(t, rec, want)
			wantACAO := ""
			if tc.ok {
				wantACAO = tc.origin
			}
			if got := rec.Header().Get("Access-Control-Allow-Origin"); got != wantACAO {
				t.Fatalf("Access-Control-Allow-Origin = %q, want %q", got, wantACAO)
			}

			req = httptest.NewRequest(http.MethodPost, apitest.SettingPath, strings.NewReader(mutationBody))
			req.Header.Set(env.App.SecurityTokenHeader(), env.App.SecurityToken())
			req.Header.Set("Referer", tc.origin+"/books")
			rec = env.DoRaw(req)
			apitest.AssertStatus(t, rec, want)
		})
	}
}

func TestForbiddenOriginNamesOriginAndSetting(t *testing.T) {
	logFile := filepath.Join(t.TempDir(), "app.log")
	env := apitest.New(t,
		apitest.WithSecurity(apitest.LocalTokenSecurity()),
		apitest.WithAppLogFile(logFile),
	)
	const lanOrigin = "http://192.168.1.50:20000"

	for range 3 {
		req := httptest.NewRequest(http.MethodPost, apitest.SettingPath, strings.NewReader(mutationBody))
		req.Header.Set(env.App.SecurityTokenHeader(), env.App.SecurityToken())
		req.Header.Set("Origin", lanOrigin)
		rec := env.DoRaw(req)
		apitest.AssertErrorEnvelope(t, rec, http.StatusForbidden, "FORBIDDEN_ORIGIN",
			"origin "+lanOrigin+" is not in app_conf.security.allowed_origins; add it there and restart the server")
		if got := apitest.DecodeJSON[apitest.ErrorEnvelope](t, rec).Error.Entries; !slices.Equal(got, []string{lanOrigin}) {
			t.Fatalf("error entries = %q, want the rejected origin", got)
		}
	}

	req := httptest.NewRequest(http.MethodOptions, apitest.SettingPath, nil)
	req.Header.Set("Origin", lanOrigin)
	req.Header.Set("Access-Control-Request-Method", "POST")
	rec := env.DoRaw(req)
	apitest.AssertStatus(t, rec, http.StatusForbidden)
	if body := apitest.DecodeJSON[apitest.ErrorEnvelope](t, rec); body.Error.Code != "FORBIDDEN_ORIGIN" {
		t.Fatalf("preflight error code = %q, want FORBIDDEN_ORIGIN", body.Error.Code)
	}

	bs, err := os.ReadFile(logFile)
	if err != nil {
		t.Fatalf("read log: %v", err)
	}
	var warnings []string
	for line := range strings.SplitSeq(string(bs), "\n") {
		if strings.Contains(line, lanOrigin) && strings.Contains(line, "app_conf.security.allowed_origins") {
			warnings = append(warnings, line)
		}
	}
	if len(warnings) != 1 || !strings.Contains(warnings[0], "WARN") {
		t.Fatalf("origin warnings = %q, want one WARN line for four rejections", warnings)
	}
}

func TestForbiddenOriginWithoutOrigin(t *testing.T) {
	security := apitest.LocalTokenSecurity()
	security.AllowMissingOriginWithToken = new(false)
	env := apitest.New(t, apitest.WithSecurity(security))

	req := httptest.NewRequest(http.MethodPost, apitest.SettingPath, strings.NewReader(mutationBody))
	req.Header.Set(env.App.SecurityTokenHeader(), env.App.SecurityToken())
	rec := env.DoRaw(req)
	apitest.AssertErrorEnvelope(t, rec, http.StatusForbidden, "FORBIDDEN_ORIGIN",
		"the request has no usable Origin or Referer header, so app_conf.security.allowed_origins cannot match it")
}
