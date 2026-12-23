package server

import (
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"testing"

	"github.com/voilelab/plainshelf/internal/logutil"
)

func TestCacheVisibilityFollowsTheTokenGate(t *testing.T) {
	const imagePath = "/api/shelves/default_shelf/books/some-book/cover"

	cases := []struct {
		name string
		conf *SecurityConf
		want string
	}{
		{
			name: "reads unprotected",
			conf: &SecurityConf{
				Mode:                        SecurityModeLocalToken,
				AllowMissingOriginWithToken: new(true),
			},
			want: "public",
		},
		{
			name: "reads protected",
			conf: &SecurityConf{
				Mode:                        SecurityModeLocalToken,
				ProtectRead:                 true,
				AllowMissingOriginWithToken: new(true),
			},
			want: "private",
		},
		{
			name: "security disabled",
			conf: &SecurityConf{Mode: SecurityModeNone},
			want: "public",
		},
	}

	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			app := newTestAppWithSecurity(t, tc.conf)
			req := httptest.NewRequest(http.MethodGet, imagePath, nil)

			if got := app.handlers.core.cacheVisibility(req); got != tc.want {
				t.Fatalf("cacheVisibility = %q, want %q", got, tc.want)
			}
		})
	}
}

func TestValidateSecurityForListenAddr(t *testing.T) {
	if err := ValidateSecurityForListenAddr(nil, "127.0.0.1:20000"); err != nil {
		t.Fatalf("loopback validation returned error: %v", err)
	}
	if err := ValidateSecurityForListenAddr(nil, "0.0.0.0:20000"); err == nil {
		t.Fatal("non-loopback validation without explicit mode succeeded, want error")
	}

	if err := ValidateSecurityForListenAddr(nil, ":20000"); err == nil {
		t.Fatal("all-interfaces addr validation without explicit mode succeeded, want error")
	}
	if err := ValidateSecurityForListenAddr(&SecurityConf{Mode: SecurityModeNone}, "0.0.0.0:20000"); err != nil {
		t.Fatalf("explicit mode validation returned error: %v", err)
	}
}

func TestInsecureNetworkExposure(t *testing.T) {
	cases := []struct {
		name string
		mode SecurityMode
		addr string
		want bool
	}{
		{name: "none + non-loopback exposes", mode: SecurityModeNone, addr: "0.0.0.0:20000", want: true},
		{name: "none + all-interfaces exposes", mode: SecurityModeNone, addr: ":20000", want: true},
		{name: "none + loopback is local dev", mode: SecurityModeNone, addr: "127.0.0.1:20000", want: false},
		{name: "none + localhost is local dev", mode: SecurityModeNone, addr: "localhost:20000", want: false},
		{name: "local_token never exposes", mode: SecurityModeLocalToken, addr: "0.0.0.0:20000", want: false},
	}

	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			sec, err := NewSecurity(&SecurityConf{Mode: tc.mode})
			if err != nil {
				t.Fatalf("NewSecurity: %v", err)
			}
			if got := sec.InsecureNetworkExposure(tc.addr); got != tc.want {
				t.Fatalf("InsecureNetworkExposure(%q) = %v, want %v", tc.addr, got, tc.want)
			}
		})
	}

	if (*Security)(nil).InsecureNetworkExposure("0.0.0.0:20000") {
		t.Fatal("nil Security reported an exposure")
	}
}

func TestLogAPIAlwaysNeedsToken(t *testing.T) {
	localToken := func(protectRead bool) *SecurityConf {
		return &SecurityConf{
			Mode:                        SecurityModeLocalToken,
			ProtectRead:                 protectRead,
			AllowMissingOriginWithToken: new(true),
		}
	}

	cases := []struct {
		name string
		conf *SecurityConf
		path string
		want bool
	}{
		{"log list without protect_read", localToken(false), "/api/logs", true},
		{"log content without protect_read", localToken(false), "/api/logs/app-2024-01-02/content", true},
		{"log list with protect_read", localToken(true), "/api/logs", true},
		{"security disabled", &SecurityConf{Mode: SecurityModeNone}, "/api/logs", false},

		{"book read without protect_read", localToken(false), "/api/shelves/default_shelf/books", false},
		{"unrelated path sharing the prefix", localToken(false), "/api/logsomething", false},
	}

	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			app := newTestAppWithSecurity(t, tc.conf)
			req := httptest.NewRequest(http.MethodGet, tc.path, nil)

			if got := app.security.requiresToken(req); got != tc.want {
				t.Fatalf("requiresToken(%q) = %v, want %v", tc.path, got, tc.want)
			}
		})
	}
}

func TestShelfScanFollowsProtectRead(t *testing.T) {
	const scanPath = "/api/shelves/default_shelf/scans"

	localToken := func(protectRead bool) *SecurityConf {
		return &SecurityConf{
			Mode:                        SecurityModeLocalToken,
			ProtectRead:                 protectRead,
			AllowMissingOriginWithToken: new(true),
		}
	}

	cases := []struct {
		name   string
		conf   *SecurityConf
		method string
		path   string
		want   bool
	}{
		{"rescan without protect_read", localToken(false), http.MethodPost, scanPath, false},
		{"rescan with protect_read", localToken(true), http.MethodPost, scanPath, true},
		{"security disabled", &SecurityConf{Mode: SecurityModeNone}, http.MethodPost, scanPath, false},

		{"another mutation", localToken(false), http.MethodPost, "/api/shelves/default_shelf/trash", true},
		{"deleting the scan route", localToken(false), http.MethodDelete, scanPath, true},
		{"nested under the scan route", localToken(false), http.MethodPost, scanPath + "/abc", true},
		{"scans without a shelf", localToken(false), http.MethodPost, "/api/shelves//scans", true},
	}

	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			app := newTestAppWithSecurity(t, tc.conf)
			req := httptest.NewRequest(tc.method, tc.path, nil)

			if got := app.security.requiresToken(req); got != tc.want {
				t.Fatalf("requiresToken(%s %q) = %v, want %v", tc.method, tc.path, got, tc.want)
			}
		})
	}
}

func TestTokenExemptScanStillChecksOrigin(t *testing.T) {
	const scanPath = "/api/shelves/default_shelf/scans"

	cases := []struct {
		name    string
		origin  string
		referer string
		want    int
	}{

		{name: "no origin", want: http.StatusOK},
		{name: "allowed origin", origin: "http://127.0.0.1:20000", want: http.StatusOK},
		{name: "cross-site origin", origin: "http://evil.example", want: http.StatusForbidden},
		{name: "cross-site referer", referer: "http://evil.example/page", want: http.StatusForbidden},
		{name: "unparseable origin", origin: "://", want: http.StatusForbidden},
	}

	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			app := newTestAppWithSecurity(t, &SecurityConf{
				Mode:                        SecurityModeLocalToken,
				AllowMissingOriginWithToken: new(true),
			})

			req := httptest.NewRequest(http.MethodPost, scanPath, nil)
			if tc.origin != "" {
				req.Header.Set("Origin", tc.origin)
			}
			if tc.referer != "" {
				req.Header.Set("Referer", tc.referer)
			}

			rec := httptest.NewRecorder()
			app.security.Middleware(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
				w.WriteHeader(http.StatusOK)
			})).ServeHTTP(rec, req)

			if rec.Code != tc.want {
				t.Fatalf("status = %d, want %d", rec.Code, tc.want)
			}
		})
	}
}

func TestLogAPIGatedBesideScanExemption(t *testing.T) {
	app := newTestAppWithSecurity(t, &SecurityConf{
		Mode:                        SecurityModeLocalToken,
		AllowMissingOriginWithToken: new(true),
	})

	for _, path := range []string{"/api/logs", "/api/logs/app-2024-01-02/scans"} {
		req := httptest.NewRequest(http.MethodPost, path, nil)
		if !app.security.requiresToken(req) {
			t.Errorf("requiresToken(POST %q) = false, want true", path)
		}
	}
}

func TestForeignHostIsMisdirected(t *testing.T) {
	app := newTestAppWithSecurity(t, nil)

	cases := []struct {
		name   string
		method string
		path   string
		token  bool
	}{
		{"index", http.MethodGet, "/", false},
		{"spa route", http.MethodGet, "/books/some-book", false},
		{"static file", http.MethodGet, "/favicon.ico", false},
		{"shelf read", http.MethodGet, "/api/shelves/default_shelf/books", false},
		{"logs with token", http.MethodGet, "/api/logs", true},
		{"health", http.MethodGet, "/health", false},
		{"preflight", http.MethodOptions, "/api/shelves/default_shelf/books", false},
	}

	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			req := httptest.NewRequest(tc.method, tc.path, nil)
			req.Host = "evil.example:20000"
			if tc.token {
				req.Header.Set(app.SecurityTokenHeader(), app.SecurityToken())
			}
			rec := httptest.NewRecorder()
			app.Handler().ServeHTTP(rec, req)

			if rec.Code != http.StatusMisdirectedRequest {
				t.Fatalf("status = %d, want 421", rec.Code)
			}
			if strings.Contains(rec.Body.String(), app.SecurityToken()) {
				t.Fatal("response leaked the local token")
			}
		})
	}
}

func TestAllowedHostsReachUIAndAPI(t *testing.T) {
	tierB := &SecurityConf{
		Mode:                        SecurityModeLocalToken,
		ProtectRead:                 true,
		AllowMissingOriginWithToken: new(true),
		AllowedOrigins:              []string{"http://nas.local:20000", "https://books.example.org"},
	}

	cases := []struct {
		name   string
		conf   *SecurityConf
		listen string
		host   string
		want   bool
	}{
		{"loopback ip", nil, "", "127.0.0.1:20000", true},
		{"localhost", nil, "", "localhost:20000", true},
		{"localhost other port", nil, "", "localhost:5173", true},
		{"ipv6 loopback", nil, "", "[::1]:20000", true},
		{"lan ip", nil, "", "192.168.1.10:20000", true},
		{"default origins skip names", nil, "", "nas.local:20000", false},
		{"tier b name", tierB, "", "nas.local:20000", true},
		{"tier b name is case-insensitive", tierB, "", "NAS.local:20000", true},
		{"tier b name wrong port", tierB, "", "nas.local:8080", false},
		{"tier b https default port", tierB, "", "books.example.org", true},
		{"tier b https explicit default port", tierB, "", "books.example.org:443", true},
		{"tier b https other port", tierB, "", "books.example.org:80", false},
		{"listen host", nil, "shelfbox.lan:20000", "shelfbox.lan:20000", true},
		{"listen host other port", nil, "shelfbox.lan:20000", "shelfbox.lan:8080", true},
		{"wildcard listen adds nothing", nil, "0.0.0.0:20000", "evil.example:20000", false},
		{"empty host", nil, "", "", false},
	}

	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			app := newTestAppWithSecurity(t, tc.conf)
			if tc.listen != "" {
				app.AllowListenHost(tc.listen)
			}

			for _, req := range []*http.Request{
				httptest.NewRequest(http.MethodGet, "/", nil),
				httptest.NewRequest(http.MethodGet, "/api/shelves/default_shelf/books", nil),
				httptest.NewRequest(http.MethodPost, "/api/shelves/default_shelf/scans", nil),
			} {
				req.Host = tc.host
				req.Header.Set(app.SecurityTokenHeader(), app.SecurityToken())
				rec := httptest.NewRecorder()
				app.Handler().ServeHTTP(rec, req)

				if got := rec.Code != http.StatusMisdirectedRequest; got != tc.want {
					t.Fatalf("%s %s with Host %q: status %d, allowed = %v, want %v",
						req.Method, req.URL.Path, tc.host, rec.Code, got, tc.want)
				}
				if tc.want && rec.Code >= 400 {
					t.Fatalf("%s %s with Host %q: status %d, want success", req.Method, req.URL.Path, tc.host, rec.Code)
				}
			}
		})
	}
}

func TestSecurityNoneIgnoresHost(t *testing.T) {
	app := newTestAppWithSecurity(t, &SecurityConf{Mode: SecurityModeNone})

	req := httptest.NewRequest(http.MethodGet, "/api/shelves/default_shelf/books", nil)
	req.Host = "evil.example:20000"
	rec := httptest.NewRecorder()
	app.Handler().ServeHTTP(rec, req)

	if rec.Code != http.StatusOK {
		t.Fatalf("status = %d, want 200", rec.Code)
	}
}

func TestLogStartupWarnsBeyondLoopback(t *testing.T) {
	cases := []struct {
		addr string
		warn bool
	}{
		{"127.0.0.1:20000", false},
		{"localhost:20000", false},
		{"[::1]:20000", false},
		{"0.0.0.0:20000", true},
		{"192.168.1.10:20000", true},
		{":20000", true},
	}
	for _, tc := range cases {
		t.Run(tc.addr, func(t *testing.T) {
			logFile := filepath.Join(t.TempDir(), "app.log")
			logger, err := logutil.NewLogger(&logutil.LogConf{
				LogFile: logutil.LogFileConf{Type: logutil.LogFileTypeName, Filename: logFile},
			})
			if err != nil {
				t.Fatalf("NewLogger: %v", err)
			}
			sec, err := NewSecurity(&SecurityConf{Mode: SecurityModeLocalToken})
			if err != nil {
				t.Fatalf("NewSecurity: %v", err)
			}
			sec.LogStartup(logger, tc.addr)
			if err := logger.Close(); err != nil {
				t.Fatalf("Close logger: %v", err)
			}

			bs, err := os.ReadFile(logFile)
			if err != nil {
				t.Fatalf("read log: %v", err)
			}
			got := strings.Contains(string(bs), "no accounts or passwords")
			if got != tc.warn {
				t.Fatalf("network warning logged = %v, want %v; log:\n%s", got, tc.warn, bs)
			}
			if tc.warn && !strings.Contains(string(bs), "WARN") {
				t.Fatalf("network warning is not at WARN level; log:\n%s", bs)
			}
		})
	}
}
