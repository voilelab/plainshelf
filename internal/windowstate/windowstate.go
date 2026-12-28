package windowstate

import (
	"encoding/json/v2"
	"log"

	"github.com/voilelab/plainshelf/internal/preferences"
	"github.com/voilelab/plainshelf/internal/util"
)

const (
	minWidth  = 200
	minHeight = 150
	maxExtent = 32767

	titleBarHeight  = 30
	minTitleVisible = 100
	// Windows counts invisible resize borders in a window's bounds, so a
	// maximised or snapped window measures slightly more than the work area.
	borderAllowance = 16
)

type Rect struct {
	X      int
	Y      int
	Width  int
	Height int
}

type State struct {
	X         int  `json:"x"`
	Y         int  `json:"y"`
	Width     int  `json:"width"`
	Height    int  `json:"height"`
	Maximised bool `json:"maximised,omitzero"`
}

func (s State) rect() Rect {
	return Rect{X: s.X, Y: s.Y, Width: s.Width, Height: s.Height}
}

func (s State) valid() bool {
	return s.Width >= minWidth && s.Width <= maxExtent &&
		s.Height >= minHeight && s.Height <= maxExtent &&
		max(s.X, -s.X) <= maxExtent && max(s.Y, -s.Y) <= maxExtent
}

func Load(store *preferences.Store) (State, bool) {
	values, err := store.Read()
	if err != nil {
		log.Println("failed to read the saved window size and position:", err)
		return State{}, false
	}
	var state State
	if json.Unmarshal([]byte(values[preferences.WindowKey]), &state) != nil || !state.valid() {
		return State{}, false
	}
	return state, true
}

func save(store *preferences.Store, state State) error {
	text, err := json.Marshal(state)
	if err != nil {
		return util.Errorf("%w", err)
	}
	return store.Set(preferences.WindowKey, string(text))
}

func intersect(a, b Rect) Rect {
	x, y := max(a.X, b.X), max(a.Y, b.Y)
	width := min(a.X+a.Width, b.X+b.Width) - x
	height := min(a.Y+a.Height, b.Y+b.Height) - y
	if width <= 0 || height <= 0 {
		return Rect{}
	}
	return Rect{X: x, Y: y, Width: width, Height: height}
}

func union(areas []Rect) Rect {
	out := areas[0]
	for _, area := range areas[1:] {
		right := max(out.X+out.Width, area.X+area.Width)
		bottom := max(out.Y+out.Height, area.Y+area.Height)
		out.X, out.Y = min(out.X, area.X), min(out.Y, area.Y)
		out.Width, out.Height = right-out.X, bottom-out.Y
	}
	return out
}

func overlapping(rect Rect, areas []Rect) (Rect, bool) {
	best, bestSize := areas[0], 0
	for _, area := range areas {
		shared := intersect(rect, area)
		if size := shared.Width * shared.Height; size > bestSize {
			best, bestSize = area, size
		}
	}
	return best, bestSize > 0
}

func exceeds(rect, area Rect) bool {
	return rect.Width > area.Width+borderAllowance || rect.Height > area.Height+borderAllowance
}

func titleReachable(rect Rect, areas []Rect) bool {
	title := Rect{X: rect.X, Y: rect.Y, Width: rect.Width, Height: titleBarHeight}
	visible := 0
	for _, area := range areas {
		visible += intersect(title, area).Width
	}
	return visible >= minTitleVisible
}

func centred(rect, area Rect) Rect {
	width, height := min(rect.Width, area.Width), min(rect.Height, area.Height)
	return Rect{
		X:      area.X + (area.Width-width)/2,
		Y:      area.Y + (area.Height-height)/2,
		Width:  width,
		Height: height,
	}
}

func fitSaved(rect Rect, areas []Rect) Rect {
	if len(areas) == 0 || titleReachable(rect, areas) && !exceeds(rect, union(areas)) {
		return rect
	}
	area, overlaps := overlapping(rect, areas)
	fitted := centred(rect, area)
	if overlaps {
		fitted.X = min(max(rect.X, area.X), area.X+area.Width-fitted.Width)
		fitted.Y = min(max(rect.Y, area.Y), area.Y+area.Height-fitted.Height)
	}
	return fitted
}

func fitDefault(rect Rect, areas []Rect) Rect {
	if len(areas) == 0 {
		return rect
	}
	area, _ := overlapping(rect, areas)
	if rect.Width <= area.Width && rect.Height <= area.Height {
		return rect
	}
	return centred(rect, area)
}
