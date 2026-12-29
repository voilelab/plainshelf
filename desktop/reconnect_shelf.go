package main

import (
	"errors"
	"log"
	"net/url"
	"path"
	"slices"
	"strings"

	"github.com/voilelab/plainshelf/internal/lanshare"
	"github.com/voilelab/plainshelf/internal/util"
	"github.com/voilelab/plainshelf/server"
	"github.com/voilelab/plainshelf/shelf"
)

type ReconnectShelfParams struct {
	ShelfID   string `json:"shelfID"`
	ShareText string `json:"shareText"`
	URL       string `json:"url"`
	Username  string `json:"username"`
	Secret    string `json:"secret"`
	Confirmed bool   `json:"confirmed"`
}

type ReconnectShelfResult struct {
	Status string `json:"status"`
	Reason string `json:"reason"`
	URL    string `json:"url"`
	Saved  int    `json:"saved"`
	Shared int    `json:"shared"`
}

const (
	reconnectUpdated = "updated"
	reconnectConfirm = "confirm"
	reconnectRefused = "refused"
)

const (
	reasonShareInvalid     = "SHARE_INVALID"
	reasonShareUnsupported = "SHARE_UNSUPPORTED"
	reasonNotShared        = "NOT_SHARED"
	reasonAddressListed    = "ADDRESS_LISTED"
	reasonAddressInvalid   = "ADDRESS_INVALID"

	reasonOverlap      = "overlap"
	reasonDifferent    = "different"
	reasonNoSavedBooks = "noSavedBooks"
	reasonEmptyShelf   = "emptyShelf"
)

const sameShelfRatio = 0.5

type sourceLogin struct {
	src    shelf.SourceConf
	secret string
}

func (a *DesktopApp) ReconnectShelf(params ReconnectShelfParams) (ReconnectShelfResult, error) {
	if a.app == nil {
		return ReconnectShelfResult{}, util.NewError("desktop backend app instance is nil")
	}
	conf, err := loadDesktopShelves(a.shelvesConfigPath)
	if err != nil {
		return ReconnectShelfResult{}, util.Errorf("loading shelf config: %w", err)
	}
	entry := conf.find(strings.TrimSpace(params.ShelfID))
	if entry == nil || entry.Source == nil {
		return ReconnectShelfResult{}, util.Errorf("remote shelf with ID %q not found in config", params.ShelfID)
	}

	next, reason := requestedLogin(entry, params)
	if reason != "" {
		return ReconnectShelfResult{Status: reconnectRefused, Reason: reason}, nil
	}
	if err := next.src.Validate(); err != nil {
		return ReconnectShelfResult{Status: reconnectRefused, Reason: reasonAddressInvalid}, nil
	}
	result := ReconnectShelfResult{Status: reconnectRefused, URL: next.src.URL}
	if next.src.Scope() != entry.Source.Scope() && conf.hasScope(next.src.Scope()) {
		result.Reason = reasonAddressListed
		return result, nil
	}

	comparison, err := a.compareLogin(entry, next)
	if err != nil {
		return ReconnectShelfResult{}, util.Errorf("%w", err)
	}
	result.Saved, result.Shared = comparison.Saved, comparison.Shared
	result.Reason = comparison.reason
	switch comparison.reason {
	case "":
	case reasonOverlap, reasonNoSavedBooks, reasonEmptyShelf:
		if !params.Confirmed {
			result.Status = reconnectConfirm
			return result, nil
		}
	default:
		return result, nil
	}

	if err := a.switchLogin(conf, entry, next); err != nil {
		return ReconnectShelfResult{}, err
	}
	result.Status = reconnectUpdated
	return result, nil
}

func requestedLogin(entry *desktopShelfEntry, params ReconnectShelfParams) (sourceLogin, string) {
	if text := strings.TrimSpace(params.ShareText); text != "" {
		p, err := lanshare.Parse(text)
		switch {
		case errors.Is(err, lanshare.ErrUnsupportedVersion):
			return sourceLogin{}, reasonShareUnsupported
		case err != nil:
			return sourceLogin{}, reasonShareInvalid
		}
		shared, ok := findSharedShelf(entry.Source, p.Shelves)
		if !ok {
			return sourceLogin{}, reasonNotShared
		}
		return newLogin(entry, shared.URL, "", p.Token), ""
	}
	return newLogin(entry, params.URL, params.Username, params.Secret), ""
}

func newLogin(entry *desktopShelfEntry, rawURL, username, secret string) sourceLogin {
	login := sourceLogin{
		src: shelf.SourceConf{
			Type:     entry.Source.Type,
			URL:      strings.TrimSpace(rawURL),
			Username: strings.TrimSpace(username),
		},
		secret: strings.TrimSpace(secret),
	}
	if login.secret != "" {
		login.src.Credential = hostCredentialPrefix + entry.ID
	}
	return login
}

func findSharedShelf(saved *shelf.SourceConf, shelves []lanshare.Shelf) (lanshare.Shelf, bool) {
	if saved.Type != shelf.SourcePlainShelf {
		return lanshare.Shelf{}, false
	}
	i := slices.IndexFunc(shelves, func(s lanshare.Shelf) bool { return sameAddress(saved.URL, s.URL) })
	if i < 0 {
		id := sharedShelfID(saved.URL)
		i = slices.IndexFunc(shelves, func(s lanshare.Shelf) bool { return s.ID == id })
	}
	if i < 0 {
		return lanshare.Shelf{}, false
	}
	return shelves[i], true
}

func sameAddress(a, b string) bool {
	return strings.TrimRight(a, "/") == strings.TrimRight(b, "/")
}

func sharedShelfID(rawURL string) string {
	u, err := url.Parse(rawURL)
	if err != nil {
		return ""
	}
	return path.Base(u.Path)
}

func (c *desktopShelvesConfig) hasScope(scope string) bool {
	return slices.ContainsFunc(c.VirtualShelves, func(e desktopShelfEntry) bool {
		return e.Source != nil && e.Source.Scope() == scope
	})
}

type loginComparison struct {
	server.SourceComparison
	reason string
}

func (a *DesktopApp) compareLogin(entry *desktopShelfEntry, next sourceLogin) (loginComparison, error) {
	if sameAddress(entry.Source.URL, next.src.URL) || a.isSameShare(entry, next) {
		check, err := server.CheckSource(next.src.Type, next.src.URL, next.src.Username, next.secret)
		return loginComparison{reason: check.Code}, err
	}
	saved := a.app.OfflineBookIDs(entry.Source.Scope())
	comparison, err := server.CompareSource(saved, next.src.Type, next.src.URL, next.src.Username, next.secret)
	if err != nil {
		return loginComparison{}, err
	}
	return loginComparison{SourceComparison: comparison, reason: judgeMove(comparison)}, nil
}

func (a *DesktopApp) isSameShare(entry *desktopShelfEntry, next sourceLogin) bool {
	if next.src.Type != shelf.SourcePlainShelf || sharedShelfID(entry.Source.URL) != sharedShelfID(next.src.URL) {
		return false
	}
	saved, err := a.secretStore().Get(entry.ID)
	return err == nil && saved == next.secret
}

func judgeMove(c server.SourceComparison) string {
	switch {
	case c.Code != "":
		return c.Code
	case c.Saved == 0:
		return reasonNoSavedBooks
	case c.Books == 0:
		return reasonEmptyShelf
	case float64(c.Shared)/float64(c.Saved) >= sameShelfRatio:
		return reasonOverlap
	}
	return reasonDifferent
}

func (a *DesktopApp) switchLogin(conf *desktopShelvesConfig, entry *desktopShelfEntry, next sourceLogin) (err error) {
	previous := *entry
	from, to := previous.Source.Scope(), next.src.Scope()

	var undo []func() error
	defer func() {
		if err == nil {
			return
		}
		for _, step := range slices.Backward(undo) {
			if undoErr := step(); undoErr != nil {
				log.Printf("Failed to undo reconnecting shelf %q: %v", previous.ID, undoErr)
			}
		}
	}()

	_, wasOpen := a.app.ShelfManager().GetShelf(previous.ID)
	undo = append(undo, func() error { return a.reopenShelf(previous, wasOpen) })

	restoreSecret, err := a.replaceSecret(previous.ID, next.secret)
	if err != nil {
		return err
	}
	undo = append(undo, restoreSecret)

	if wasOpen {
		if err := a.app.RemoveShelf(previous.ID); err != nil {
			return util.Errorf("closing the shelf: %w", err)
		}
	}

	entry.Source = &next.src
	if from != to && !conf.hasScope(from) {
		switch err := a.app.MoveOfflineScope(from, to, []string{previous.ID}); {
		case errors.Is(err, shelf.ErrOfflineOccupied):
			log.Printf("Shelf %q uses the offline copies already kept for its new address", previous.ID)
		case err != nil:
			return util.Errorf("moving the offline copies: %w", err)
		default:
			undo = append(undo, func() error { return a.app.MoveOfflineScope(to, from, []string{previous.ID}) })
		}
	}

	if err := saveDesktopShelves(a.shelvesConfigPath, conf); err != nil {
		return util.Errorf("saving shelf config: %w", err)
	}
	undo = append(undo, func() error {
		*entry = previous
		return saveDesktopShelves(a.shelvesConfigPath, conf)
	})

	if err := openVirtualShelf(a.app, *entry); err != nil {
		return util.Errorf("opening the shelf: %w", err)
	}
	return nil
}

func (a *DesktopApp) reopenShelf(entry desktopShelfEntry, wasOpen bool) error {
	if _, open := a.app.ShelfManager().GetShelf(entry.ID); open || !wasOpen {
		return nil
	}
	return openVirtualShelf(a.app, entry)
}

var errKeychain = util.NewError("the keychain could not store the shelf's token")

func (a *DesktopApp) replaceSecret(id, secret string) (restore func() error, err error) {
	secrets := a.secretStore()
	put := func(value string) error {
		if value == "" {
			return secrets.Delete(id)
		}
		return secrets.Set(id, value)
	}
	previous, err := secrets.Get(id)
	if err != nil && !errors.Is(err, errSecretNotFound) {
		return nil, errKeychain
	}
	if err := put(secret); err != nil {
		return nil, errKeychain
	}
	return func() error {
		if err := put(previous); err != nil {
			return errKeychain
		}
		return nil
	}, nil
}
