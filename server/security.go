package server

import (
	"crypto/rand"
	"crypto/subtle"
	"encoding/base64"
	"net"
	"net/http"
	"net/url"
	"strings"
	"sync"

	"github.com/voilelab/plainshelf/internal/logutil"
	"github.com/voilelab/plainshelf/internal/util"
)

type SecurityMode string

const (
	SecurityModeUnset      SecurityMode = ""
	SecurityModeLocalToken SecurityMode = "local_token"
	SecurityModeNone       SecurityMode = "none"
	SecurityModePassword   SecurityMode = "password"
	SecurityModeExternal   SecurityMode = "external"

	defaultTokenHeader = "X-PlainShelf-Token"
)

type SecurityConf struct {
	Mode                        SecurityMode `yaml:"mode"`
	ProtectRead                 bool         `yaml:"protect_read"`
	TokenHeader                 string       `yaml:"token_header"`
	AllowMissingOriginWithToken *bool        `yaml:"allow_missing_origin_with_token"`
	AllowedOrigins              []string     `yaml:"allowed_origins"`
}

type Security struct {
	conf           SecurityConf
	token          string
	allowedOrigins map[string]struct{}
	allowedHosts   map[string]struct{}
	allowedNames   map[string]struct{}

	logger         *logutil.Logger
	warnedOriginMu sync.Mutex
	warnedOrigins  map[string]struct{}
}

const (
	codeForbiddenOrigin   = "FORBIDDEN_ORIGIN"
	allowedOriginsSetting = "app_conf.security.allowed_origins"
	maxWarnedOrigins      = 256
)

func NewSecurity(conf *SecurityConf) (*Security, error) {
	confValue := normalizeSecurityConf(conf)
	switch confValue.Mode {
	case SecurityModeLocalToken, SecurityModeNone:
	case SecurityModePassword, SecurityModeExternal:
		return nil, util.Errorf("security mode %q is reserved but not implemented yet", confValue.Mode)
	default:
		return nil, util.Errorf("unknown security mode %q", confValue.Mode)
	}
	sec := &Security{
		conf:           confValue,
		allowedOrigins: make(map[string]struct{}, len(confValue.AllowedOrigins)),
		allowedHosts:   make(map[string]struct{}, len(confValue.AllowedOrigins)),
		allowedNames:   map[string]struct{}{"localhost": {}},
		warnedOrigins:  map[string]struct{}{},
	}

	for _, origin := range confValue.AllowedOrigins {
		normalized, err := normalizeOrigin(origin)
		if err != nil {
			return nil, util.Errorf("invalid security allowed_origin %q: %w", origin, err)
		}
		sec.allowedOrigins[normalized] = struct{}{}
		for _, host := range originHostForms(normalized) {
			sec.allowedHosts[host] = struct{}{}
		}
	}

	if confValue.Mode == SecurityModeLocalToken {
		token, err := generateLocalToken()
		if err != nil {
			return nil, util.Errorf("generate local token: %w", err)
		}
		sec.token = token
	}

	return sec, nil
}

func normalizeSecurityConf(conf *SecurityConf) SecurityConf {
	confValue := SecurityConf{}
	if conf != nil {
		confValue = *conf
	}
	if confValue.Mode == SecurityModeUnset {
		confValue.Mode = SecurityModeLocalToken
	}
	if strings.TrimSpace(confValue.TokenHeader) == "" {
		confValue.TokenHeader = defaultTokenHeader
	}
	if confValue.Mode == SecurityModeLocalToken && confValue.AllowMissingOriginWithToken == nil {
		confValue.AllowMissingOriginWithToken = new(true)
	}
	if confValue.Mode == SecurityModeLocalToken && len(confValue.AllowedOrigins) == 0 {
		confValue.AllowedOrigins = defaultAllowedOrigins()
	}
	return confValue
}

func defaultAllowedOrigins() []string {
	return []string{
		"http://127.0.0.1:20000",
		"http://localhost:20000",
		"http://127.0.0.1:5173",
		"http://localhost:5173",
	}
}

func generateLocalToken() (string, error) {
	tokenBytes := make([]byte, 32)
	if _, err := rand.Read(tokenBytes); err != nil {
		return "", err
	}
	return base64.RawURLEncoding.EncodeToString(tokenBytes), nil
}

func ValidateSecurityForListenAddr(conf *SecurityConf, listenAddr string) error {
	if conf != nil && conf.Mode != SecurityModeUnset {
		return nil
	}
	if isLoopbackListenAddr(listenAddr) {
		return nil
	}
	return util.Errorf("app_conf.security.mode must be set when server_conf.addr %q is not loopback", listenAddr)
}

func (sec *Security) InsecureNetworkExposure(listenAddr string) bool {
	return sec != nil && sec.conf.Mode == SecurityModeNone && !isLoopbackListenAddr(listenAddr)
}

func originHostForms(normalizedOrigin string) []string {
	scheme, host, _ := strings.Cut(normalizedOrigin, "://")
	if _, _, err := net.SplitHostPort(host); err == nil {
		return []string{host}
	}
	defaultPort := map[string]string{"http": "80", "https": "443"}[scheme]
	if defaultPort == "" {
		return []string{host}
	}
	return []string{host, net.JoinHostPort(strings.Trim(host, "[]"), defaultPort)}
}

func (sec *Security) AllowListenHost(listenAddr string) {
	if sec == nil {
		return
	}
	if name := listenHostName(listenAddr); name != "" {
		sec.allowedNames[name] = struct{}{}
	}
}

func listenHostName(addr string) string {
	host, _, err := net.SplitHostPort(addr)
	if err != nil {
		host = addr
	}
	host = strings.ToLower(strings.Trim(strings.TrimSpace(host), "[]"))
	if net.ParseIP(host) != nil {
		return ""
	}
	return host
}

func (sec *Security) isAllowedHost(hostHeader string) bool {
	return hostAllowed(hostHeader, sec.allowedHosts, sec.allowedNames)
}

func (sec *Security) originHostNames() []string {
	if sec == nil {
		return nil
	}
	var names []string
	for origin := range sec.allowedOrigins {
		_, host, _ := strings.Cut(origin, "://")
		if name := listenHostName(host); name != "" {
			names = append(names, name)
		}
	}
	return names
}

func hostAllowed(hostHeader string, exact, names map[string]struct{}) bool {
	hostHeader = strings.ToLower(strings.TrimSpace(hostHeader))
	if hostHeader == "" {
		return false
	}
	if _, ok := exact[hostHeader]; ok {
		return true
	}
	name, _, err := net.SplitHostPort(hostHeader)
	if err != nil {
		name = hostHeader
	}
	name = strings.Trim(name, "[]")
	if net.ParseIP(name) != nil {
		return true
	}
	_, ok := names[name]
	return ok
}

func isLoopbackListenAddr(addr string) bool {
	host, _, err := net.SplitHostPort(addr)
	if err != nil {
		host = addr
	}
	host = strings.Trim(strings.TrimSpace(host), "[]")
	if host == "localhost" {
		return true
	}
	ip := net.ParseIP(host)
	return ip != nil && ip.IsLoopback()
}

const unusedFeaturesPolicy = "accelerometer=(), camera=(), geolocation=(), gyroscope=(), magnetometer=(), " +
	"microphone=(), midi=(), payment=(), usb=()"

func setStaticSecurityHeaders(h http.Header) {
	h.Set("X-Content-Type-Options", "nosniff")
	h.Set("X-Frame-Options", "DENY")
	h.Set("Referrer-Policy", "no-referrer")
	h.Set("Permissions-Policy", unusedFeaturesPolicy)
}

func (sec *Security) Middleware(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		setStaticSecurityHeaders(w.Header())

		if sec == nil || sec.conf.Mode == SecurityModeNone {
			next.ServeHTTP(w, r)
			return
		}

		if !sec.isAllowedHost(r.Host) {
			http.Error(w, "misdirected request", http.StatusMisdirectedRequest)
			return
		}

		sec.applyCORS(w, r)

		if r.Method == http.MethodOptions && strings.HasPrefix(r.URL.Path, "/api/") {
			if !sec.isAllowedRequestOrigin(r) {
				sec.rejectOrigin(w, r)
				return
			}
			w.WriteHeader(http.StatusNoContent)
			return
		}

		switch {
		case sec.requiresToken(r):
			tokenOK := sec.validToken(r)
			if !tokenOK {
				http.Error(w, "unauthorized", http.StatusUnauthorized)
				return
			}
			if !sec.originAllowedForProtectedRequest(r, tokenOK) {
				sec.rejectOrigin(w, r)
				return
			}
		case sec.isTokenExemptScan(r):
			if !sec.originAllowedForTokenExemptRequest(r) {
				sec.rejectOrigin(w, r)
				return
			}
		}

		next.ServeHTTP(w, r)
	})
}

func (sec *Security) rejectOrigin(w http.ResponseWriter, r *http.Request) {
	origin, _ := sec.requestOrigin(r)
	sec.warnRejectedOrigin(origin, r)

	detail := apiErrorDetail{
		Code:    codeForbiddenOrigin,
		Message: "the request has no usable Origin or Referer header, so " + allowedOriginsSetting + " cannot match it",
	}
	if origin != "" {
		detail.Message = "origin " + origin + " is not in " + allowedOriginsSetting + "; add it there and restart the server"
		detail.Entries = []string{origin}
	}
	bs, err := marshalAPIResponse(apiErrorBody{Error: detail})
	if err != nil {
		http.Error(w, "forbidden origin", http.StatusForbidden)
		return
	}
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.WriteHeader(http.StatusForbidden)
	_, _ = w.Write(bs)
}

func (sec *Security) warnRejectedOrigin(origin string, r *http.Request) {
	if sec.logger == nil {
		return
	}
	sec.warnedOriginMu.Lock()
	_, seen := sec.warnedOrigins[origin]
	if !seen {
		if len(sec.warnedOrigins) >= maxWarnedOrigins {
			clear(sec.warnedOrigins)
		}
		sec.warnedOrigins[origin] = struct{}{}
	}
	sec.warnedOriginMu.Unlock()
	if seen {
		return
	}
	sec.logger.Warn("Rejected a request whose origin is not allowed; add the origin to the setting and restart",
		"origin", origin,
		"setting", allowedOriginsSetting,
		"method", r.Method,
		"path", r.URL.Path,
	)
}

func (sec *Security) requiresToken(r *http.Request) bool {
	if sec == nil || sec.conf.Mode == SecurityModeNone {
		return false
	}
	if r.URL.Path == "/health" {
		return false
	}
	if !strings.HasPrefix(r.URL.Path, "/api/") {
		return false
	}
	if IsLogAPIPath(r.URL.Path) || r.URL.Path == ServerAccessPath {
		return true
	}
	if sec.conf.ProtectRead {
		return true
	}
	if sec.isTokenExemptScan(r) {
		return false
	}
	return IsMutatingMethod(r.Method)
}

func (sec *Security) isTokenExemptScan(r *http.Request) bool {
	return sec != nil && sec.conf.Mode != SecurityModeNone && !sec.conf.ProtectRead &&
		isShelfScanRequest(r)
}

func IsLogAPIPath(path string) bool {
	return path == "/api/logs" || strings.HasPrefix(path, "/api/logs/")
}

func IsMutatingMethod(method string) bool {
	switch method {
	case http.MethodPost, http.MethodPut, http.MethodPatch, http.MethodDelete:
		return true
	default:
		return false
	}
}

func (sec *Security) validToken(r *http.Request) bool {
	if sec.conf.Mode != SecurityModeLocalToken {
		return sec.conf.Mode == SecurityModeNone
	}
	if sec.token == "" {
		return false
	}
	for _, candidate := range []string{bearerToken(r.Header.Get("Authorization")), r.Header.Get(sec.conf.TokenHeader)} {
		if candidate == "" {
			continue
		}
		if subtle.ConstantTimeCompare([]byte(candidate), []byte(sec.token)) == 1 {
			return true
		}
	}
	return false
}

func bearerToken(header string) string {
	const prefix = "Bearer "
	if len(header) < len(prefix) || !strings.EqualFold(header[:len(prefix)], prefix) {
		return ""
	}
	return strings.TrimSpace(header[len(prefix):])
}

func (sec *Security) originAllowedForProtectedRequest(r *http.Request, tokenOK bool) bool {
	origin, hasOrigin := sec.requestOrigin(r)
	if !hasOrigin {
		return tokenOK && sec.allowMissingOriginWithToken()
	}
	return sec.isAllowedOrigin(origin)
}

func (sec *Security) originAllowedForTokenExemptRequest(r *http.Request) bool {
	origin, hasOrigin := sec.requestOrigin(r)
	if !hasOrigin {
		return true
	}
	return sec.isAllowedOrigin(origin)
}

func (sec *Security) isAllowedRequestOrigin(r *http.Request) bool {
	origin, ok := sec.requestOrigin(r)
	return ok && sec.isAllowedOrigin(origin)
}

func (sec *Security) requestOrigin(r *http.Request) (string, bool) {
	if origin := strings.TrimSpace(r.Header.Get("Origin")); origin != "" {
		normalized, err := normalizeOrigin(origin)
		if err != nil {
			return "", true
		}
		return normalized, true
	}

	if referer := strings.TrimSpace(r.Header.Get("Referer")); referer != "" {
		u, err := url.Parse(referer)
		if err != nil || u.Scheme == "" || u.Host == "" {
			return "", true
		}
		normalized, err := normalizeOrigin(u.Scheme + "://" + u.Host)
		if err != nil {
			return "", true
		}
		return normalized, true
	}

	return "", false
}

func (sec *Security) isAllowedOrigin(origin string) bool {
	_, ok := sec.allowedOrigins[origin]
	return ok
}

func normalizeOrigin(origin string) (string, error) {
	origin = strings.TrimSpace(origin)
	if origin == "" {
		return "", util.Errorf("empty origin")
	}
	u, err := url.Parse(origin)
	if err != nil {
		return "", err
	}
	if u.Scheme == "" || u.Host == "" {
		return "", util.Errorf("origin must include scheme and host")
	}
	if u.Path != "" && u.Path != "/" {
		return "", util.Errorf("origin must not include path")
	}
	if u.RawQuery != "" || u.Fragment != "" || u.User != nil {
		return "", util.Errorf("origin must not include user info, query, or fragment")
	}
	scheme, host := strings.ToLower(u.Scheme), strings.ToLower(u.Host)

	switch scheme {
	case "http":
		host = strings.TrimSuffix(host, ":80")
	case "https":
		host = strings.TrimSuffix(host, ":443")
	}
	return scheme + "://" + host, nil
}

func (sec *Security) applyCORS(w http.ResponseWriter, r *http.Request) {
	originHeader := strings.TrimSpace(r.Header.Get("Origin"))
	if originHeader == "" {
		return
	}
	origin, err := normalizeOrigin(originHeader)
	if err != nil || !sec.isAllowedOrigin(origin) {
		return
	}
	h := w.Header()
	h.Set("Access-Control-Allow-Origin", originHeader)
	h.Add("Vary", "Origin")
	h.Set("Access-Control-Allow-Methods", "GET, POST, PUT, PATCH, DELETE, OPTIONS")
	h.Set("Access-Control-Allow-Headers", "Accept, Authorization, Content-Type, "+sec.conf.TokenHeader)

	h.Set("Access-Control-Expose-Headers", RequestIDHeader+", Content-Disposition")
}

func (sec *Security) allowMissingOriginWithToken() bool {
	return sec.conf.AllowMissingOriginWithToken != nil && *sec.conf.AllowMissingOriginWithToken
}

func (sec *Security) Token() string {
	if sec == nil {
		return ""
	}
	return sec.token
}

func (sec *Security) TokenHeader() string {
	if sec == nil || strings.TrimSpace(sec.conf.TokenHeader) == "" {
		return defaultTokenHeader
	}
	return sec.conf.TokenHeader
}

func (sec *Security) IsEnabled() bool {
	return sec != nil && sec.conf.Mode != SecurityModeNone
}

func (sec *Security) LogStartup(logger *logutil.Logger, listenAddr string) {
	if sec == nil {
		return
	}
	if !isLoopbackListenAddr(listenAddr) {
		logger.Warn("PlainShelf has no accounts or passwords; anyone on the same network can read and change your books. Only listen beyond loopback on a network you trust",
			"addr", listenAddr,
			"setting", "server_conf.addr",
		)
	}
	switch sec.conf.Mode {
	case SecurityModeLocalToken:
		logger.Debug("Local token security enabled; mutating /api requests require token header or Authorization: Bearer token", "token_header", sec.TokenHeader())
	case SecurityModeNone:
		logger.Warn("PlainShelf API security is disabled by app_conf.security.mode=none")
	default:
		logger.Info("Security mode configured", "mode", sec.conf.Mode)
	}
}
