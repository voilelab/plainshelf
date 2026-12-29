package main

import (
	"log"
	"strings"

	"github.com/voilelab/plainshelf/internal/lanshare"
	"github.com/voilelab/plainshelf/internal/util"
	"github.com/voilelab/plainshelf/shelf"
)

type LANImportResult struct {
	Name   string `json:"name"`
	URL    string `json:"url"`
	Status string `json:"status"`
}

type LANSharePreview struct {
	lanshare.Shelf
	Exists bool `json:"exists"`
}

func (a *DesktopApp) PreviewLANShareQR(text string) ([]LANSharePreview, error) {
	p, err := lanshare.Parse(text)
	if err != nil {
		return nil, err
	}
	conf, err := loadDesktopShelves(a.shelvesConfigPath)
	if err != nil {
		return nil, util.NewError("cannot load shelf configuration")
	}
	previews := make([]LANSharePreview, 0, len(p.Shelves))
	for _, s := range p.Shelves {
		previews = append(previews, LANSharePreview{Shelf: s, Exists: len(conf.sharedAt(s.URL)) > 0})
	}
	return previews, nil
}

func (a *DesktopApp) ImportLANShareQR(text string) ([]LANImportResult, error) {
	p, err := lanshare.Parse(text)
	if err != nil {
		return nil, err
	}
	if a.app == nil {
		return nil, util.NewError("desktop backend app instance is nil")
	}
	results := make([]LANImportResult, 0, len(p.Shelves))
	for _, s := range p.Shelves {
		conf, err := loadDesktopShelves(a.shelvesConfigPath)
		if err != nil {
			return results, util.NewError("cannot load shelf configuration")
		}
		results = append(results, LANImportResult{Name: s.Name, URL: s.URL, Status: a.importShared(conf, s, p.Token)})
	}
	return results, nil
}

func (a *DesktopApp) importShared(conf *desktopShelvesConfig, s lanshare.Shelf, token string) string {
	remote := ShelfSourceParams{Source: shelf.SourcePlainShelf, URL: s.URL, Secret: token}
	check, err := a.CheckShelfSource(remote)
	if err != nil {
		return "failed"
	}
	if check.Code != "" {
		return check.Code
	}

	existing := conf.sharedAt(s.URL)
	if len(existing) == 0 {
		if err := a.AddShelf(AddShelfParams{Name: s.Name, Remote: remote, ReadOnly: true}); err != nil {
			return "failed"
		}
		return "added"
	}

	status := "exists"
	for _, entry := range existing {
		if a.isOpenWith(entry.ID, token) {
			continue
		}
		login := newLogin(entry, entry.Source.URL, "", token)
		if err := a.switchLogin(conf, entry, login); err != nil {
			log.Printf("Failed to update the token of shelf %q: %v", entry.ID, err)
			return "failed"
		}
		status = "updated"
	}
	return status
}

func (a *DesktopApp) isOpenWith(id, token string) bool {
	_, open := a.app.ShelfManager().GetShelf(id)
	saved, err := a.secretStore().Get(id)
	return open && err == nil && saved == strings.TrimSpace(token)
}

func (c *desktopShelvesConfig) sharedAt(rawURL string) []*desktopShelfEntry {
	var entries []*desktopShelfEntry
	for i := range c.VirtualShelves {
		src := c.VirtualShelves[i].Source
		if src != nil && src.Type == shelf.SourcePlainShelf && sameAddress(src.URL, rawURL) {
			entries = append(entries, &c.VirtualShelves[i])
		}
	}
	return entries
}
