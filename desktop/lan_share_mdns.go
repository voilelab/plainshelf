package main

import (
	"net"
	"os"
	"strings"

	"github.com/hashicorp/mdns"
	"github.com/voilelab/plainshelf/internal/util"
)

const (
	lanShareMDNSType    = "_webdav._tcp"
	lanShareMDNSTXTApp  = "app=plainshelf"
	lanShareMDNSTXTPath = "path=/dav/"
)

type lanAdvert interface {
	Shutdown() error
}

var lanAdvertise = advertiseLANShare

func advertiseLANShare(host string, port int) (lanAdvert, error) {
	zone, err := lanShareZone(host, port, hostLabel())
	if err != nil {
		return nil, err
	}
	iface, err := interfaceOf(zone.IPs[0])
	if err != nil {
		return nil, err
	}
	srv, err := mdns.NewServer(&mdns.Config{Zone: zone, Iface: iface})
	if err != nil {
		return nil, util.Errorf("%w", err)
	}
	return srv, nil
}

func lanShareZone(host string, port int, label string) (*mdns.MDNSService, error) {
	ip := net.ParseIP(host).To4()
	if ip == nil {
		return nil, util.Errorf("LAN share address %q is not IPv4", host)
	}
	instance := "PlainShelf"
	if label != "" {
		instance += " (" + label + ")"
	}
	zone, err := mdns.NewMDNSService(instance, lanShareMDNSType, "", mdnsName(label)+".", port,
		[]net.IP{ip}, []string{lanShareMDNSTXTApp, lanShareMDNSTXTPath})
	if err != nil {
		return nil, util.Errorf("%w", err)
	}
	return zone, nil
}

func mdnsName(label string) string {
	return label + ".local"
}

func mdnsHostName() string {
	return mdnsName(hostLabel())
}

func hostLabel() string {
	name, err := os.Hostname()
	if err != nil {
		return dnsLabel("")
	}
	return dnsLabel(name)
}

func dnsLabel(name string) string {
	name, _, _ = strings.Cut(name, ".")
	name = strings.Map(func(r rune) rune {
		if r == '-' || r >= '0' && r <= '9' || r >= 'a' && r <= 'z' || r >= 'A' && r <= 'Z' {
			return r
		}
		return '-'
	}, name)
	if name = strings.Trim(name, "-"); name == "" {
		return "plainshelf"
	}
	return name
}

func interfaceOf(ip net.IP) (*net.Interface, error) {
	ifaces, err := net.Interfaces()
	if err != nil {
		return nil, util.Errorf("%w", err)
	}
	for i := range ifaces {
		addrs, err := ifaces[i].Addrs()
		if err != nil {
			continue
		}
		for _, addr := range addrs {
			if n, ok := addr.(*net.IPNet); ok && n.IP.Equal(ip) {
				return &ifaces[i], nil
			}
		}
	}
	return nil, util.Errorf("no network interface has address %s", ip)
}
