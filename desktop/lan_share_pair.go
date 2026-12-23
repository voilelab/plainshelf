package main

import (
	"crypto/rand"
	"crypto/subtle"
	"encoding/json/v2"
	"fmt"
	"io"
	"log"
	"math/big"
	"net"
	"net/http"
	"sync"
	"time"

	"github.com/voilelab/plainshelf/internal/lanshare"
	"github.com/voilelab/plainshelf/internal/lanshareqr"
	"github.com/voilelab/plainshelf/internal/util"
)

const (
	lanPairMaxBody  = 1 << 10
	lanPairAttempts = 5

	lanPairActive  = "active"
	lanPairPaired  = "paired"
	lanPairVoided  = "voided"
	lanPairExpired = "expired"
)

var lanPairLifetime = 3 * time.Minute

type LANSharePairing struct {
	State     string `json:"state"`
	Code      string `json:"code"`
	ExpiresAt int64  `json:"expires_at"`
	Device    string `json:"device"`
}

type lanPairing struct {
	mu      sync.Mutex
	state   string
	code    string
	expires time.Time
	wrong   int
	device  string
	round   int
	timer   *time.Timer
}

type lanPairOutcome int

const (
	lanPairNone lanPairOutcome = iota
	lanPairWrong
	lanPairVoid
	lanPairMatch
)

func newLANPairCode() (string, error) {
	n, err := rand.Int(rand.Reader, big.NewInt(1_000_000))
	if err != nil {
		return "", util.Errorf("%w", err)
	}
	return fmt.Sprintf("%0*d", lanshare.PairCodeDigits, n.Int64()), nil
}

func (p *lanPairing) start(code string, onExpire func()) {
	p.mu.Lock()
	defer p.mu.Unlock()
	p.endLocked("")
	p.round++
	round := p.round
	p.state, p.code, p.wrong, p.device = lanPairActive, code, 0, ""
	p.expires = time.Now().Add(lanPairLifetime)
	p.timer = time.AfterFunc(lanPairLifetime, func() {
		if p.expire(round) {
			onExpire()
		}
	})
}

func (p *lanPairing) endLocked(state string) {
	if p.timer != nil {
		p.timer.Stop()
		p.timer = nil
	}
	p.state, p.code, p.expires = state, "", time.Time{}
}

func (p *lanPairing) cancel() {
	p.mu.Lock()
	defer p.mu.Unlock()
	p.endLocked("")
}

func (p *lanPairing) expire(round int) bool {
	p.mu.Lock()
	defer p.mu.Unlock()
	if p.round != round || p.state != lanPairActive {
		return false
	}
	p.endLocked(lanPairExpired)
	return true
}

func (p *lanPairing) activeLocked() bool {
	if p.state != lanPairActive {
		return false
	}
	if !time.Now().Before(p.expires) {
		p.endLocked(lanPairExpired)
		return false
	}
	return true
}

func (p *lanPairing) waiting() bool {
	p.mu.Lock()
	defer p.mu.Unlock()
	return p.activeLocked()
}

func (p *lanPairing) try(code, device string) lanPairOutcome {
	p.mu.Lock()
	defer p.mu.Unlock()
	if !p.activeLocked() {
		return lanPairNone
	}
	if len(code) == len(p.code) && subtle.ConstantTimeCompare([]byte(code), []byte(p.code)) == 1 {
		p.endLocked(lanPairPaired)
		p.device = device
		return lanPairMatch
	}
	p.wrong++
	if p.wrong >= lanPairAttempts {
		p.endLocked(lanPairVoided)
		return lanPairVoid
	}
	return lanPairWrong
}

func (p *lanPairing) snapshot() LANSharePairing {
	p.mu.Lock()
	defer p.mu.Unlock()
	p.activeLocked()
	snap := LANSharePairing{State: p.state, Code: p.code, Device: p.device}
	if !p.expires.IsZero() {
		snap.ExpiresAt = p.expires.UnixMilli()
	}
	return snap
}

func lanPairAcceptable(r *http.Request) bool {
	if r.Header.Get("Origin") != "" {
		return false
	}
	host, _, err := net.SplitHostPort(r.Host)
	if err != nil {
		host = r.Host
	}
	return net.ParseIP(host) != nil
}

func readLANPairCode(w http.ResponseWriter, r *http.Request) (string, bool) {
	data, err := io.ReadAll(http.MaxBytesReader(w, r.Body, lanPairMaxBody))
	if err != nil {
		return "", false
	}
	var req lanshare.PairRequest
	if err := json.Unmarshal(data, &req); err != nil || req.Code == nil {
		return "", false
	}
	return *req.Code, true
}

func remoteHost(r *http.Request) string {
	host, _, err := net.SplitHostPort(r.RemoteAddr)
	if err != nil {
		return r.RemoteAddr
	}
	return host
}

func (s *lanShare) handler() http.Handler {
	dav := s.app.DAVExportShelvesHandler(s.tokenFile, s.isShared, []string{mdnsHostName()})
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path == lanshare.PairPath {
			s.servePair(w, r)
			return
		}
		dav.ServeHTTP(w, r)
	})
}

func (s *lanShare) servePair(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Cache-Control", "no-store")
	if !s.pair.waiting() || !lanPairAcceptable(r) {
		http.NotFound(w, r)
		return
	}
	if r.Method != http.MethodPost {
		w.Header().Set("Allow", http.MethodPost)
		http.Error(w, "method not allowed", http.StatusMethodNotAllowed)
		return
	}
	code, ok := readLANPairCode(w, r)
	if !ok {
		http.NotFound(w, r)
		return
	}
	device := remoteHost(r)
	outcome, text, err := s.redeemPair(code, device)
	switch outcome {
	case lanPairNone:
		http.NotFound(w, r)
		return
	case lanPairWrong:
		http.Error(w, "forbidden", http.StatusForbidden)
		return
	case lanPairVoid:
		log.Println("LAN share pairing code voided after too many wrong attempts, last from", device)
		http.Error(w, "forbidden", http.StatusForbidden)
		s.changed()
		return
	case lanPairMatch:
	}
	if err != nil {
		log.Println("LAN share pairing could not build the payload:", err)
		http.NotFound(w, r)
		s.changed()
		return
	}
	log.Println("LAN share paired a device from", device)
	w.Header().Set("Content-Type", "application/json")
	_, _ = io.WriteString(w, text)
	s.changed()
}

func (s *lanShare) redeemPair(code, device string) (lanPairOutcome, string, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	outcome := s.pair.try(code, device)
	if outcome != lanPairMatch {
		return outcome, "", nil
	}
	shelves, err := loadDesktopShelves(s.shelvesConfigPath)
	if err != nil {
		return outcome, "", util.Errorf("loading shelf config: %w", err)
	}
	st := s.statusLocked(shelves)
	if !st.Running || st.Token == "" {
		return outcome, "", util.NewError("sharing is not running")
	}
	text, err := lanshareqr.Text(newLANShareQRPayload(st))
	return outcome, text, err
}

func (s *lanShare) startPairing() (LANShareStatus, error) {
	defer s.changed()
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.srv == nil {
		return LANShareStatus{}, util.NewError("turn on sharing before pairing a device")
	}
	code, err := newLANPairCode()
	if err != nil {
		return LANShareStatus{}, err
	}
	s.pair.start(code, func() {
		log.Println("LAN share pairing code expired")
		s.changed()
	})
	log.Println("LAN share pairing started")
	shelves, err := loadDesktopShelves(s.shelvesConfigPath)
	if err != nil {
		return LANShareStatus{}, util.Errorf("loading shelf config: %w", err)
	}
	return s.statusLocked(shelves), nil
}

func (a *DesktopApp) StartLANSharePairing() (LANShareStatus, error) {
	if a.lanShare == nil {
		return LANShareStatus{}, util.NewError("desktop backend app instance is nil")
	}
	return a.lanShare.startPairing()
}
