package server

import (
	"context"
	"errors"
	"net/http"

	"github.com/voilelab/plainshelf/shelf"
)

type shelfLeases struct {
	held []*shelf.ShelfLease
}

type shelfLeasesKey struct{}

func withShelfLeases(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		leases := &shelfLeases{}
		defer leases.release()
		next.ServeHTTP(w, r.WithContext(context.WithValue(r.Context(), shelfLeasesKey{}, leases)))
	})
}

func shelfLeasesOf(r *http.Request) *shelfLeases {
	return r.Context().Value(shelfLeasesKey{}).(*shelfLeases)
}

func (l *shelfLeases) release() {
	for _, lease := range l.held {
		lease.Release()
	}
}

func (l *shelfLeases) retain() *shelfLeases {
	retained := &shelfLeases{}
	for _, lease := range l.held {
		retained.held = append(retained.held, lease.Retain())
	}
	return retained
}

func (c *apiCore) useShelf(w http.ResponseWriter, r *http.Request, shelfID, notFound string) (*shelf.ShelfData, bool) {
	lease, err := c.shelves.Acquire(shelfID)
	switch {
	case errors.Is(err, shelf.ErrShelfNotFound):
		http.Error(w, notFound, http.StatusNotFound)
		return nil, false
	case err != nil:
		c.writeErr(w, r, err, "failed to open the shelf")
		return nil, false
	}
	leases := shelfLeasesOf(r)
	leases.held = append(leases.held, lease)
	return lease.Shelf, true
}
