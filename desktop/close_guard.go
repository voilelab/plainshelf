package main

import (
	"context"
	"sync"
	"time"
)

const (
	closeRequestedEvent    = "close-requested"
	defaultCloseAckTimeout = 5 * time.Second
)

type closeGuard struct {
	ackTimeout time.Duration

	mu       sync.Mutex
	unsaved  bool
	closing  bool
	ackTimer *time.Timer
}

func (g *closeGuard) setUnsaved(unsaved bool) {
	g.mu.Lock()
	defer g.mu.Unlock()
	g.unsaved = unsaved
}

func (g *closeGuard) requestClose(onNoAck func()) (allowed bool) {
	g.mu.Lock()
	defer g.mu.Unlock()
	if g.closing || !g.unsaved {
		g.closing = true
		return true
	}
	if g.ackTimer == nil {
		g.ackTimer = time.AfterFunc(g.ackTimeout, onNoAck)
	}
	return false
}

func (g *closeGuard) acknowledge() (stillOpen bool) {
	g.mu.Lock()
	defer g.mu.Unlock()
	if g.ackTimer != nil {
		g.ackTimer.Stop()
		g.ackTimer = nil
	}
	return !g.closing
}

func (g *closeGuard) allowClose() {
	g.mu.Lock()
	defer g.mu.Unlock()
	g.closing = true
}

func (a *DesktopApp) beforeClose(context.Context) (prevent bool) {
	if !a.closeGuard.requestClose(a.DiscardAndClose) {
		a.native.emit(closeRequestedEvent, nil)
		return true
	}
	a.Shutdown()
	return false
}

func (a *DesktopApp) SetUnsavedChanges(unsaved bool) {
	a.closeGuard.setUnsaved(unsaved)
}

func (a *DesktopApp) AcknowledgeCloseRequest() {
	if a.closeGuard.acknowledge() {
		a.native.showWindow()
	}
}

func (a *DesktopApp) DiscardAndClose() {
	a.closeGuard.allowClose()
	a.native.quit()
}
