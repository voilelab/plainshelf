package mobile

import (
	"context"
	"encoding/json/v2"
	"strings"
	"sync"

	"github.com/voilelab/plainshelf/internal/jsonopt"
	"github.com/voilelab/plainshelf/internal/util"
	"github.com/voilelab/plainshelf/server"
	"github.com/voilelab/plainshelf/shelf"
)

// SecretStore is the app's secret storage (Android Keystore through the
// SecureStorage plugin), implemented natively. Secret returns what is stored
// for a shelf entry ID, or "" when nothing is.
type SecretStore interface {
	Secret(entryID string) (string, error)
}

var (
	secretsMu sync.Mutex
	secrets   SecretStore
)

// SetSecretStore installs the native secret store that answers host:
// credentials. Called once, before Start.
func SetSecretStore(store SecretStore) {
	secretsMu.Lock()
	defer secretsMu.Unlock()
	secrets = store
}

func storedSecret(entryID string) (string, error) {
	secretsMu.Lock()
	store := secrets
	secretsMu.Unlock()
	if store == nil {
		return "", util.NewError("no secret store is installed")
	}
	secret, err := store.Secret(entryID)
	if err != nil {
		return "", util.Errorf("%w", err)
	}
	return strings.TrimSpace(secret), nil
}

type credentialResolver struct{}

func (credentialResolver) Resolve(ctx context.Context, ref string) (string, error) {
	id, ok := strings.CutPrefix(ref, "host:")
	if !ok {
		return server.DefaultCredentialResolver{}.Resolve(ctx, ref)
	}
	secret, err := storedSecret(id)
	if err != nil {
		return "", util.Errorf("credential %q: %w", ref, err)
	}
	if secret == "" {
		return "", util.Errorf("credential %q: no secret is stored for this shelf", ref)
	}
	return secret, nil
}

// OpenSourceShelf opens a plainshelf or webdav source as a read-only virtual
// shelf under id, replacing one already open under that id. Its credential is
// host:<entryID> when the native store holds a secret for the entry, so the
// secret never crosses the bridge; offline copies are filed under the
// source's own scope.
func OpenSourceShelf(id, name, sourceType, rawURL, username, entryID string, showNSFW bool) (err error) {
	defer recoverInto(&err)
	rt, err := running()
	if err != nil {
		return err
	}
	if strings.TrimSpace(id) == "" {
		return util.Errorf("shelf ID cannot be empty")
	}
	if sourceType != shelf.SourcePlainShelf && sourceType != shelf.SourceWebDAV {
		return util.Errorf("source type %q is not available here", sourceType)
	}
	src := &shelf.SourceConf{Type: sourceType, URL: rawURL, Username: username}
	secret, err := storedSecret(entryID)
	if err != nil {
		return err
	}
	if secret != "" {
		src.Credential = "host:" + entryID
	}
	conf := shelf.ShelfConfWithID{ID: id, Name: name, Source: src}
	next := virtualShelf{
		scope: src.Scope(),
		conf:  conf,
		open: func(app *server.App) error {
			if err := app.SettleOfflineMove(src.Scope(), entryID); err != nil {
				app.Warn("could not return moved offline copies", "error", err)
			}
			return app.AddShelf(conf)
		},
	}
	return rt.openVirtual(next, showNSFW)
}

// CompareShareBooks probes the share at newURL with its own token and counts
// the books it has in common with the last listing entryID saved from
// savedURL, as JSON {"code", "books", "saved", "shared"}; code is CheckSource's.
// The entry's stored token is never read.
func CompareShareBooks(entryID, savedURL, newURL, token string) (out string, err error) {
	defer recoverInto(&err)
	saved, err := savedBookIDs(entryID, savedURL)
	if err != nil {
		return "", err
	}
	comparison, err := server.CompareSource(saved, shelf.SourcePlainShelf, newURL, "", token)
	if err != nil {
		return "", util.Errorf("%w", err)
	}
	bs, err := json.Marshal(comparison, jsonopt.API())
	if err != nil {
		return "", util.Errorf("%w", err)
	}
	return string(bs), nil
}

func savedBookIDs(entryID, savedURL string) ([]string, error) {
	scope, err := SourceShelfOfflineScope(shelf.SourcePlainShelf, savedURL, "")
	if err != nil {
		return nil, err
	}
	rt, err := running()
	if err != nil {
		return nil, err
	}
	if err := rt.lockRunning(); err != nil {
		return nil, err
	}
	defer rt.mu.Unlock()
	if err := rt.app.SettleOfflineMove(scope, entryID); err != nil {
		return nil, util.Errorf("%w", err)
	}
	return rt.app.OfflineBookIDs(scope), nil
}

// MoveShareOffline files the offline copies kept for fromURL under toURL, for
// the entries in entryIDs, a JSON array holding every entry at fromURL. Shelves
// open at either address are closed. It fails, changing nothing, when toURL
// already has downloaded books. The caller then saves the entries' new address;
// an entry opened again at fromURL takes its copies back.
func MoveShareOffline(fromURL, toURL, entryIDs string) (err error) {
	defer recoverInto(&err)
	from, err := SourceShelfOfflineScope(shelf.SourcePlainShelf, fromURL, "")
	if err != nil {
		return err
	}
	to, err := SourceShelfOfflineScope(shelf.SourcePlainShelf, toURL, "")
	if err != nil {
		return err
	}
	var owners []string
	if err := json.Unmarshal([]byte(entryIDs), &owners); err != nil {
		return util.Errorf("entry IDs: %w", err)
	}
	rt, err := running()
	if err != nil {
		return err
	}
	if err := rt.lockRunning(); err != nil {
		return err
	}
	defer rt.mu.Unlock()
	closed, err := rt.closeScopes(from, to)
	if err == nil {
		err = rt.moveOffline(from, to, owners)
	}
	if err != nil {
		for _, previous := range closed {
			rt.restoreVirtual(previous)
		}
	}
	return err
}

func (rt *instance) moveOffline(from, to string, owners []string) error {
	for _, owner := range owners {
		if err := rt.app.SettleOfflineMove(from, owner); err != nil {
			return util.Errorf("%w", err)
		}
	}
	if err := rt.app.MoveOfflineScope(from, to, owners); err != nil {
		return util.Errorf("%w", err)
	}
	return nil
}

// CheckSource probes a source with the secret the setup form holds, before an
// entry stores it, as JSON {"code", "books"}; see server.CheckSource. It needs
// no running server.
func CheckSource(sourceType, rawURL, username, secret string) (out string, err error) {
	defer recoverInto(&err)
	check, err := server.CheckSource(sourceType, rawURL, username, secret)
	if err != nil {
		return "", util.Errorf("%w", err)
	}
	bs, err := json.Marshal(check, jsonopt.API())
	if err != nil {
		return "", util.Errorf("%w", err)
	}
	return string(bs), nil
}

// RemoveSourceShelfOffline derives the same scope used by OpenSourceShelf,
// without resolving credentials or connecting to the source being removed.
func RemoveSourceShelfOffline(sourceType, rawURL, username string) error {
	scope, err := SourceShelfOfflineScope(sourceType, rawURL, username)
	if err != nil {
		return err
	}
	return RemoveVirtualShelfOffline(scope)
}

// SourceShelfOfflineScope returns the engine's canonical scope without opening
// the source or resolving credentials. Hosts use it to retain shared downloads.
func SourceShelfOfflineScope(sourceType, rawURL, username string) (string, error) {
	if sourceType != shelf.SourcePlainShelf && sourceType != shelf.SourceWebDAV {
		return "", util.Errorf("source type %q is not available here", sourceType)
	}
	src := &shelf.SourceConf{Type: sourceType, URL: rawURL, Username: username}
	scope := src.Scope()
	if scope == "" {
		return "", util.NewError("virtual shelf scope cannot be empty")
	}
	return scope, nil
}
