package server

import (
	"net"
	"net/http"
	"slices"
)

const ServerAccessPath = "/api/server-access"

type accessHandlers struct {
	*apiCore

	security   *Security
	confPath   string
	listenAddr string
}

type ServerAccessResponse struct {
	ConfPath       string   `json:"conf_path"`
	ListenAddr     string   `json:"listen_addr"`
	LoopbackOnly   bool     `json:"loopback_only"`
	SecurityMode   string   `json:"security_mode"`
	ProtectRead    bool     `json:"protect_read"`
	AllowedOrigins []string `json:"allowed_origins"`
	LANAddresses   []string `json:"lan_addresses"`
}

func (h *accessHandlers) getServerAccess(w http.ResponseWriter, r *http.Request) {
	conf := normalizeSecurityConf(nil)
	if h.security != nil {
		conf = h.security.conf
	}
	h.writeJSON(w, http.StatusOK, ServerAccessResponse{
		ConfPath:       h.confPath,
		ListenAddr:     h.listenAddr,
		LoopbackOnly:   isLoopbackListenAddr(h.listenAddr),
		SecurityMode:   string(conf.Mode),
		ProtectRead:    conf.ProtectRead,
		AllowedOrigins: append([]string{}, conf.AllowedOrigins...),
		LANAddresses:   privateIPv4Addrs(),
	})
}

func privateIPv4Addrs() []string {
	addrs := []string{}
	ifaceAddrs, err := net.InterfaceAddrs()
	if err != nil {
		return addrs
	}
	for _, addr := range ifaceAddrs {
		ipNet, ok := addr.(*net.IPNet)
		if !ok {
			continue
		}
		ip := ipNet.IP.To4()
		if ip == nil || !ip.IsPrivate() {
			continue
		}
		addrs = append(addrs, ip.String())
	}
	slices.Sort(addrs)
	return slices.Compact(addrs)
}
