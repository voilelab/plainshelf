package server

import (
	"maps"
	"net/http"
	"slices"
	"sync"
	"time"
)

const requestDrainTimeout = 2 * time.Second

type inflightRequests struct {
	mu      sync.Mutex
	closing bool
	nextID  uint64
	active  map[uint64]string
	drained chan struct{}
}

func (f *inflightRequests) wrap(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		id, ok := f.enter(r.Method + " " + r.URL.Path)
		if !ok {
			http.Error(w, "server is shutting down", http.StatusServiceUnavailable)
			return
		}
		defer f.leave(id)
		next.ServeHTTP(w, r)
	})
}

func (f *inflightRequests) enter(label string) (uint64, bool) {
	f.mu.Lock()
	defer f.mu.Unlock()
	if f.closing {
		return 0, false
	}
	if f.active == nil {
		f.active = map[uint64]string{}
	}
	f.nextID++
	f.active[f.nextID] = label
	return f.nextID, true
}

func (f *inflightRequests) leave(id uint64) {
	f.mu.Lock()
	defer f.mu.Unlock()
	delete(f.active, id)
	if len(f.active) == 0 && f.drained != nil {
		close(f.drained)
		f.drained = nil
	}
}

func (f *inflightRequests) closeAndWait(timeout time.Duration) []string {
	f.mu.Lock()
	f.closing = true
	if len(f.active) == 0 {
		f.mu.Unlock()
		return nil
	}
	if f.drained == nil {
		f.drained = make(chan struct{})
	}
	drained := f.drained
	f.mu.Unlock()

	timer := time.NewTimer(timeout)
	defer timer.Stop()
	select {
	case <-drained:
		return nil
	case <-timer.C:
	}

	f.mu.Lock()
	defer f.mu.Unlock()
	return slices.Sorted(maps.Values(f.active))
}
