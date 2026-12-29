package main

import (
	"github.com/voilelab/plainshelf/internal/windowstate"
	"github.com/wailsapp/wails/v3/pkg/application"
)

type trackedWindow struct {
	application.Window
}

func (w trackedWindow) Bounds() windowstate.Rect {
	return windowstate.Rect(w.Window.Bounds())
}

// On macOS, Wails SetBounds positions the window before resizing it from
// the bottom left, which can move the top edge.
func (w trackedWindow) SetBounds(rect windowstate.Rect) {
	w.Window.SetBounds(application.Rect(rect))
	w.SetPosition(rect.X, rect.Y)
}

func (w trackedWindow) Maximise() {
	w.Window.Maximise()
}

func primaryFirstAreas(screens *application.ScreenManager) []windowstate.Rect {
	var areas []windowstate.Rect
	for _, screen := range screens.GetAll() {
		area := windowstate.Rect(screen.WorkArea)
		if screen.IsPrimary {
			areas = append([]windowstate.Rect{area}, areas...)
		} else {
			areas = append(areas, area)
		}
	}
	return areas
}
