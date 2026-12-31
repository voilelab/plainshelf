package main

import "github.com/voilelab/plainshelf/internal/nativetext"

type menuRole int

const (
	submenuRole menuRole = iota
	appMenuRole
	editMenuRole
)

type menuItem struct {
	label     string
	accel     string
	action    func()
	disabled  bool
	separator bool
}

type menuSpec struct {
	role  menuRole
	label string
	items []menuItem
}

func applicationMenu(app *DesktopApp, text nativetext.Text, goos string) []menuSpec {
	var specs []menuSpec
	if goos == "darwin" {
		specs = append(specs, menuSpec{role: appMenuRole})
	}
	return append(specs,
		menuSpec{role: editMenuRole},
		menuSpec{role: submenuRole, label: text.Label("View"), items: []menuItem{
			{label: text.Label("Previous Page"), accel: historyAccelerator(goos, "Left"), action: app.PreviousPage},
			{label: text.Label("Next Page"), accel: historyAccelerator(goos, "Right"), action: app.NextPage},
			{label: text.Label("Zoom In"), accel: "CmdOrCtrl+=", action: app.ZoomIn},
			{label: text.Label("Zoom Out"), accel: "CmdOrCtrl+-", action: app.ZoomOut},
			{label: text.Label("Reset Zoom"), accel: "CmdOrCtrl+0", action: app.ResetZoom},
		}},
	)
}

func historyNavigationScript(step int) string {
	switch step {
	case -1:
		return "window.history.back();"
	case 1:
		return "window.history.forward();"
	default:
		return ""
	}
}

func zoomScript(action string) string {
	switch action {
	case "in":
		return "window.__plainshelfZoom && window.__plainshelfZoom('in');"
	case "out":
		return "window.__plainshelfZoom && window.__plainshelfZoom('out');"
	case "reset":
		return "window.__plainshelfZoom && window.__plainshelfZoom('reset');"
	default:
		return ""
	}
}

func historyAccelerator(goos string, key string) string {
	if goos == "darwin" {
		return "CmdOrCtrl+" + key
	}
	return "OptionOrAlt+" + key
}
