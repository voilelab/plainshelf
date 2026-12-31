package main

import (
	"log"

	"github.com/voilelab/plainshelf/internal/nativetext"
)

type menuRole int

const (
	submenuRole menuRole = iota
	appMenuRole
	editMenuRole
)

type menuItem struct {
	label  string
	accel  string
	action func()
}

type menuSpec struct {
	role  menuRole
	label string
	items []menuItem
}

func applicationMenu(app *ReaderApp, text nativetext.Text) []menuSpec {
	return []menuSpec{
		{role: appMenuRole},
		{role: submenuRole, label: text.Label("File"), items: []menuItem{
			{label: text.Label("Open Book…"), accel: "CmdOrCtrl+O", action: func() {
				if _, err := app.openBookPackageIn(app.native.currentWindow()); err != nil {
					log.Println("failed to open a book package:", err)
				}
			}},
		}},
		{role: editMenuRole},
	}
}
