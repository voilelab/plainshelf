package platform_test

import (
	"net"
	"net/http"
	"net/http/httptest"
	"path/filepath"
	"slices"
	"strings"
	"testing"

	"github.com/voilelab/plainshelf/server"
	"github.com/voilelab/plainshelf/server/contract/apitest"
)

func TestServerAccessLoopbackContract(t *testing.T) {
	env := apitest.New(t, apitest.WithSecurity(&server.SecurityConf{Mode: server.SecurityModeLocalToken}))
	confPath := filepath.Join(t.TempDir(), "config.yaml")
	env.App.SetServerAccess(confPath, "127.0.0.1:20000")

	rec := env.Get(server.ServerAccessPath)
	apitest.AssertStatus(t, rec, http.StatusOK)
	apitest.AssertJSONContentType(t, rec)
	got := apitest.DecodeJSON[server.ServerAccessResponse](t, rec)

	if got.ConfPath != confPath || got.ListenAddr != "127.0.0.1:20000" || !got.LoopbackOnly {
		t.Fatalf("access = %+v, want loopback listener with the config path", got)
	}
	if got.SecurityMode != "local_token" || got.ProtectRead {
		t.Fatalf("security = %q protect_read=%v, want local_token without protect_read", got.SecurityMode, got.ProtectRead)
	}
	if !slices.Contains(got.AllowedOrigins, "http://127.0.0.1:20000") {
		t.Fatalf("allowed origins = %q, want the default loopback origins", got.AllowedOrigins)
	}
	if got.LANAddresses == nil {
		t.Fatalf("lan_addresses is null, want an array")
	}
	for _, addr := range got.LANAddresses {
		if ip := net.ParseIP(addr); ip == nil || ip.To4() == nil || !ip.IsPrivate() {
			t.Fatalf("lan address %q is not a private IPv4 address", addr)
		}
	}
	if body := rec.Body.String(); strings.Contains(body, env.App.SecurityToken()) {
		t.Fatalf("access body leaks the local token: %s", body)
	}
}

func TestServerAccessLANListenerContract(t *testing.T) {
	security := apitest.LocalTokenSecurity()
	security.ProtectRead = true
	security.AllowedOrigins = []string{"http://192.168.1.50:20000"}
	env := apitest.New(t, apitest.WithSecurity(security))
	env.App.SetServerAccess("", "0.0.0.0:20000")

	got := apitest.GetJSON[server.ServerAccessResponse](t, env, server.ServerAccessPath)
	if got.LoopbackOnly || !got.ProtectRead || !slices.Equal(got.AllowedOrigins, []string{"http://192.168.1.50:20000"}) {
		t.Fatalf("access = %+v, want a LAN listener with protect_read and the configured origin", got)
	}
}

func TestServerAccessRequiresToken(t *testing.T) {
	env := apitest.New(t, apitest.WithSecurity(apitest.LocalTokenSecurity()))

	rec := env.DoRaw(httptest.NewRequest(http.MethodGet, server.ServerAccessPath, nil))
	apitest.AssertStatus(t, rec, http.StatusUnauthorized)
}
