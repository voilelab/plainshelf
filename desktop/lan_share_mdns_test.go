package main

import (
	"errors"
	"net"
	"slices"
	"strconv"
	"sync"
	"testing"
)

type advertLog struct {
	mu    sync.Mutex
	calls int
	live  map[*fakeAdvert]string
}

type fakeAdvert struct{ log *advertLog }

func (l *advertLog) advertise(host string, port int) (lanAdvert, error) {
	l.mu.Lock()
	defer l.mu.Unlock()
	l.calls++
	a := &fakeAdvert{log: l}
	l.live[a] = net.JoinHostPort(host, strconv.Itoa(port))
	return a, nil
}

func (a *fakeAdvert) Shutdown() error {
	a.log.mu.Lock()
	defer a.log.mu.Unlock()
	delete(a.log.live, a)
	return nil
}

func (l *advertLog) liveAddrs() []string {
	l.mu.Lock()
	defer l.mu.Unlock()
	var out []string
	for _, addr := range l.live {
		out = append(out, addr)
	}
	return out
}

func (l *advertLog) callCount() int {
	l.mu.Lock()
	defer l.mu.Unlock()
	return l.calls
}

func TestLANShareAdvertisesBoundAddress(t *testing.T) {
	env := newLANShareEnv(t)
	if _, err := env.share.apply(LANShareParams{Enabled: true, ShelfIDs: []string{"a"}}); err != nil {
		t.Fatal(err)
	}
	live := env.adverts.liveAddrs()
	if len(live) != 1 || live[0] != env.share.bound {
		t.Fatalf("mDNS adverts = %v, want exactly the bound listener %s", live, env.share.bound)
	}

	if err := env.share.disable(); err != nil {
		t.Fatal(err)
	}
	if live := env.adverts.liveAddrs(); len(live) != 0 {
		t.Fatalf("mDNS adverts after disable = %v, want none", live)
	}
}

func TestLANShareOffNeverAdvertises(t *testing.T) {
	env := newLANShareEnv(t)
	if _, err := env.share.apply(LANShareParams{Enabled: false, ShelfIDs: []string{"a"}}); err != nil {
		t.Fatal(err)
	}
	env.reopen(t).startSaved()
	if n := env.adverts.callCount(); n != 0 {
		t.Fatalf("advertised %d times while sharing is off, want 0", n)
	}
}

func TestLANShareAddressChangeMovesAdvert(t *testing.T) {
	env := newLANShareEnv(t)
	lanAddresses = func() ([]string, error) { return []string{"127.0.0.1", "127.0.0.2"}, nil }
	if _, err := env.share.apply(LANShareParams{Enabled: true, Host: "127.0.0.1", ShelfIDs: []string{"a"}}); err != nil {
		t.Fatal(err)
	}
	if _, err := env.share.apply(LANShareParams{Enabled: true, Host: "127.0.0.2", ShelfIDs: []string{"a"}}); err != nil {
		t.Fatal(err)
	}
	live := env.adverts.liveAddrs()
	if len(live) != 1 || live[0] != env.share.bound {
		t.Fatalf("mDNS adverts = %v, want only the new listener %s", live, env.share.bound)
	}
}

func TestLANShareAdvertFailureKeepsShare(t *testing.T) {
	env := newLANShareEnv(t)
	lanAdvertise = func(string, int) (lanAdvert, error) { return nil, errors.New("multicast unavailable") }
	st, err := env.share.apply(LANShareParams{Enabled: true, ShelfIDs: []string{"a"}})
	if err != nil {
		t.Fatal(err)
	}
	if !st.Running || st.Error != "" {
		t.Fatalf("status = running %v, error %q; want running without error", st.Running, st.Error)
	}
}

func TestLANShareZoneRecords(t *testing.T) {
	zone, err := lanShareZone("192.168.1.20", 20001, "desk")
	if err != nil {
		t.Fatal(err)
	}
	if zone.Instance != "PlainShelf (desk)" || zone.Service != "_webdav._tcp" || zone.Port != 20001 {
		t.Fatalf("zone = %q %q %d", zone.Instance, zone.Service, zone.Port)
	}
	if zone.HostName != "desk.local." || len(zone.IPs) != 1 || !zone.IPs[0].Equal(net.ParseIP("192.168.1.20")) {
		t.Fatalf("zone host = %q %v", zone.HostName, zone.IPs)
	}
	for _, want := range []string{"app=plainshelf", "path=/dav/"} {
		if !slices.Contains(zone.TXT, want) {
			t.Fatalf("TXT = %v, missing %q", zone.TXT, want)
		}
	}
}

func TestLANShareZoneRejectsIPv6(t *testing.T) {
	if _, err := lanShareZone("fe80::1", 20001, "desk"); err == nil {
		t.Fatal("an IPv6 address was accepted")
	}
}

func TestDNSLabelFromHostname(t *testing.T) {
	for in, want := range map[string]string{
		"Studio-Mac.local": "Studio-Mac",
		"王的電腦":             "plainshelf",
		"my_pc":            "my-pc",
		"":                 "plainshelf",
	} {
		if got := dnsLabel(in); got != want {
			t.Errorf("dnsLabel(%q) = %q, want %q", in, got, want)
		}
	}
}
