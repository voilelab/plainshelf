package main

import (
	"maps"
	"slices"
	"sync"

	"github.com/voilelab/plainshelf/internal/nativetext"
	"github.com/voilelab/plainshelf/internal/preferences"
	"github.com/voilelab/plainshelf/internal/util"
	"github.com/voilelab/plainshelf/internal/windowstate"
	"github.com/wailsapp/wails/v3/pkg/application"
	"github.com/wailsapp/wails/v3/pkg/events"
)

var errNativeNotReady = util.NewError("reader window not ready")

type wailsNative struct {
	app     *application.App
	onReady func(win uint)
	onClose func(win uint)

	preferences *preferences.Store
	trackersMu  sync.Mutex
	trackers    map[uint]*windowstate.Tracker

	createMu sync.Mutex
	prepare  func(win application.Window)
}

func (w *wailsNative) attach(app *application.App, store *preferences.Store, onReady, onClose func(win uint)) {
	w.app = app
	w.preferences = store
	w.trackers = map[uint]*windowstate.Tracker{}
	w.onReady = onReady
	w.onClose = onClose
	app.Window.OnCreate(func(win application.Window) {
		if w.prepare != nil {
			w.prepare(win)
		}
	})
}

// Wails v3.1.0 starts the webview inside NewWithOptions, after OnCreate
// callbacks, so prepare runs before the window's first asset request.
func (w *wailsNative) newWindow(title string, prepare func(win uint)) uint {
	w.createMu.Lock()
	defer w.createMu.Unlock()

	w.prepare = func(win application.Window) {
		id := win.ID()
		prepare(id)
		tracker := w.trackWindow(id, win)
		win.RegisterHook(events.Common.WindowClosing, func(*application.WindowEvent) {
			tracker.Flush()
			w.untrackWindow(id)
			w.onClose(id)
		})
		win.OnWindowEvent(events.Common.WindowRuntimeReady, func(*application.WindowEvent) {
			tracker.Place(primaryFirstAreas(w.app.Screen))
			w.onReady(id)
		})
	}
	defer func() { w.prepare = nil }()

	return w.app.Window.NewWithOptions(windowOptions(title, w.preferences)).ID()
}

func windowOptions(title string, store *preferences.Store) application.WebviewWindowOptions {
	options := application.WebviewWindowOptions{Title: title, Width: 1100, Height: 900, URL: "/"}
	if saved, ok := windowstate.Load(store); ok {
		options.InitialPosition = application.WindowXY
		options.X, options.Y = saved.X, saved.Y
		options.Width, options.Height = saved.Width, saved.Height
	}
	return options
}

func (w *wailsNative) trackWindow(id uint, win application.Window) *windowstate.Tracker {
	tracker := windowstate.NewTracker(trackedWindow{win}, w.preferences)
	changed := func(*application.WindowEvent) { tracker.Changed() }
	win.OnWindowEvent(events.Common.WindowDidMove, changed)
	win.OnWindowEvent(events.Common.WindowDidResize, changed)

	w.trackersMu.Lock()
	defer w.trackersMu.Unlock()
	w.trackers[id] = tracker
	return tracker
}

func (w *wailsNative) untrackWindow(id uint) {
	w.trackersMu.Lock()
	defer w.trackersMu.Unlock()
	delete(w.trackers, id)
}

func (w *wailsNative) saveWindowStates() {
	w.trackersMu.Lock()
	trackers := slices.Collect(maps.Values(w.trackers))
	w.trackersMu.Unlock()
	for _, tracker := range trackers {
		tracker.Flush()
	}
}

func (w *wailsNative) window(win uint) application.Window {
	if w.app == nil {
		return nil
	}
	if found, ok := w.app.Window.GetByID(win); ok {
		return found
	}
	return w.app.Window.Current()
}

func (w *wailsNative) currentWindow() uint {
	if w.app == nil {
		return 0
	}
	if current := w.app.Window.Current(); current != nil {
		return current.ID()
	}
	return 0
}

func (w *wailsNative) openDirectory(win uint, title string) (string, error) {
	window := w.window(win)
	if window == nil {
		return "", nil
	}
	return w.app.Dialog.OpenFile().
		SetTitle(title).
		CanChooseDirectories(true).
		CanChooseFiles(false).
		AttachToWindow(window).
		PromptForSingleSelection()
}

func (w *wailsNative) showError(win uint, title, message string) error {
	window := w.window(win)
	if window == nil {
		return errNativeNotReady
	}
	dialog := w.app.Dialog.Error().SetTitle(title).SetMessage(message).AttachToWindow(window)
	dialog.AddButton(nativetext.Read(w.preferences).Label("OK")).SetAsDefault()
	dialog.Show()
	return nil
}

func (w *wailsNative) setTitle(win uint, title string) {
	if window := w.window(win); window != nil {
		window.SetTitle(title)
	}
}

func (w *wailsNative) reload(win uint) {
	if window := w.window(win); window != nil {
		window.SetURL("/")
	}
}

func (w *wailsNative) focus(win uint) {
	if window := w.window(win); window != nil {
		window.Show()
		window.Focus()
	}
}

func toWailsMenu(specs []menuSpec, text nativetext.Text) (*application.Menu, error) {
	root := application.NewMenu()
	for _, spec := range specs {
		switch spec.role {
		case appMenuRole:
			addRoleMenu(root, application.AppMenu, text)
		case editMenuRole:
			addRoleMenu(root, application.EditMenu, text)
		default:
			sub := root.AddSubmenu(spec.label)
			for _, item := range spec.items {
				entry := sub.Add(item.label).SetAccelerator(item.accel)
				if entry.GetAccelerator() == "" {
					return nil, util.Errorf("menu item %q: invalid accelerator %q", item.label, item.accel)
				}
				action := item.action
				entry.OnClick(func(*application.Context) { action() })
			}
		}
	}
	return root, nil
}

func addRoleMenu(root *application.Menu, role application.Role, text nativetext.Text) {
	menu := application.NewMenu()
	menu.AddRole(role)
	translateRoleMenu(menu, text)
	root.Append(menu)
}

func translateRoleMenu(menu *application.Menu, text nativetext.Text) {
	for i := 0; menu.ItemAt(i) != nil; i++ {
		item := menu.ItemAt(i)
		item.SetLabel(text.Label(item.Label()))
		if submenu := item.GetSubmenu(); submenu != nil {
			submenu.SetLabel(item.Label())
			translateRoleMenu(submenu, text)
		}
	}
}
