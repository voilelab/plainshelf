package windowstate

import (
	"path/filepath"
	"testing"

	"github.com/voilelab/plainshelf/internal/preferences"
)

var (
	laptop  = Rect{X: 0, Y: 25, Width: 1440, Height: 875}
	monitor = Rect{X: 1440, Y: 0, Width: 2560, Height: 1400}
)

type fakeWindow struct {
	bounds                           Rect
	maximised, minimised, fullscreen bool
	moves                            int
}

func (f *fakeWindow) Bounds() Rect       { return f.bounds }
func (f *fakeWindow) SetBounds(r Rect)   { f.bounds = r; f.moves++ }
func (f *fakeWindow) IsMaximised() bool  { return f.maximised }
func (f *fakeWindow) Maximise()          { f.maximised = true }
func (f *fakeWindow) IsMinimised() bool  { return f.minimised }
func (f *fakeWindow) IsFullscreen() bool { return f.fullscreen }

func newStore(t *testing.T, app string) *preferences.Store {
	t.Helper()
	return preferences.NewStore(filepath.Join(t.TempDir(), "preferences.json"), app)
}

func newTestTracker(window Window, store *preferences.Store) *Tracker {
	tracker := NewTracker(window, store)
	tracker.hasX11Offset = false
	return tracker
}

func reopen(t *testing.T, store *preferences.Store, areas ...Rect) *fakeWindow {
	t.Helper()
	window := &fakeWindow{bounds: Rect{X: 100, Y: 100, Width: 800, Height: 600}}
	newTestTracker(window, store).Place(areas)
	return window
}

func TestFitSaved(t *testing.T) {
	for _, tc := range []struct {
		name  string
		rect  Rect
		areas []Rect
		want  Rect
	}{
		{"on screen", Rect{50, 60, 1000, 700}, []Rect{laptop}, Rect{50, 60, 1000, 700}},
		{"partly off the edge", Rect{-300, 60, 1000, 700}, []Rect{laptop}, Rect{-300, 60, 1000, 700}},
		{"snapped with borders", Rect{-8, 17, 1456, 891}, []Rect{laptop}, Rect{-8, 17, 1456, 891}},
		{"second screen", Rect{2000, 100, 1000, 700}, []Rect{laptop, monitor}, Rect{2000, 100, 1000, 700}},
		{"across screens", Rect{1000, 100, 2000, 800}, []Rect{laptop, monitor}, Rect{1000, 100, 2000, 800}},
		{"screen unplugged", Rect{2000, 100, 1000, 700}, []Rect{laptop}, Rect{220, 112, 1000, 700}},
		{"title above the screen", Rect{50, -200, 1000, 700}, []Rect{laptop}, Rect{50, 25, 1000, 700}},
		{"larger than the screen", Rect{100, 50, 2000, 1300}, []Rect{laptop}, Rect{0, 25, 1440, 875}},
		{"unknown screens", Rect{9000, 9000, 1000, 700}, nil, Rect{9000, 9000, 1000, 700}},
	} {
		if got := fitSaved(tc.rect, tc.areas); got != tc.want {
			t.Errorf("%s: fitSaved = %+v, want %+v", tc.name, got, tc.want)
		}
	}
}

func TestFitDefault(t *testing.T) {
	stacked := Rect{X: 0, Y: 900, Width: 1440, Height: 875}
	for _, tc := range []struct {
		name  string
		rect  Rect
		areas []Rect
		want  Rect
	}{
		{"fits", Rect{120, 80, 1100, 800}, []Rect{laptop}, Rect{120, 80, 1100, 800}},
		{"too large", Rect{-80, -100, 1600, 1200}, []Rect{laptop}, Rect{0, 25, 1440, 875}},
		{"too large for either of two", Rect{-80, -100, 1600, 1200}, []Rect{laptop, stacked}, Rect{0, 25, 1440, 875}},
	} {
		if got := fitDefault(tc.rect, tc.areas); got != tc.want {
			t.Errorf("%s: fitDefault = %+v, want %+v", tc.name, got, tc.want)
		}
	}
}

func TestLoadRejectsInvalidValues(t *testing.T) {
	store := newStore(t, preferences.AppDesktop)
	for _, value := range []string{
		"", "null", "1000x700", `{"x":1,"y":2}`,
		`{"x":0,"y":0,"width":-1000,"height":700}`,
		`{"x":0,"y":0,"width":1000,"height":10}`,
		`{"x":0,"y":0,"width":1000000,"height":700}`,
		`{"x":-1000000,"y":0,"width":1000,"height":700}`,
		`{"x":"0","y":0,"width":1000,"height":700}`,
	} {
		if err := store.Set(preferences.WindowKey, value); err != nil {
			t.Fatal(err)
		}
		if got, ok := Load(store); ok {
			t.Errorf("Load accepted %q as %+v", value, got)
		}
	}
}

func TestTrackerRestoresBounds(t *testing.T) {
	store := newStore(t, preferences.AppDesktop)
	window := &fakeWindow{bounds: Rect{100, 100, 800, 600}}
	tracker := newTestTracker(window, store)
	tracker.Place([]Rect{laptop})
	window.bounds = Rect{200, 150, 1000, 700}
	tracker.Flush()

	if got := reopen(t, store, laptop).bounds; got != window.bounds {
		t.Fatalf("reopened bounds = %+v, want %+v", got, window.bounds)
	}
}

func TestTrackerKeepsAppsApart(t *testing.T) {
	path := filepath.Join(t.TempDir(), "preferences.json")
	desktop := preferences.NewStore(path, preferences.AppDesktop)
	if err := save(desktop, State{X: 1, Y: 2, Width: 1000, Height: 700}); err != nil {
		t.Fatal(err)
	}
	if got, ok := Load(preferences.NewStore(path, preferences.AppReader)); ok {
		t.Fatalf("reader loaded the desktop window %+v", got)
	}
}

func TestTrackerRestoresMaximised(t *testing.T) {
	store := newStore(t, preferences.AppDesktop)
	normal := Rect{200, 150, 1000, 700}
	window := &fakeWindow{bounds: normal}
	tracker := newTestTracker(window, store)
	tracker.Place([]Rect{laptop})
	window.maximised, window.bounds = true, laptop
	tracker.Flush()

	if got := reopen(t, store, laptop); !got.maximised || got.bounds != normal {
		t.Fatalf("reopened window = %+v, want maximised over %+v", got, normal)
	}
}

func TestTrackerIgnoresTransientStates(t *testing.T) {
	for name, window := range map[string]*fakeWindow{
		"minimised":  {minimised: true},
		"fullscreen": {fullscreen: true},
		"destroyed":  {},
	} {
		store := newStore(t, preferences.AppDesktop)
		want := State{X: 200, Y: 150, Width: 1000, Height: 700}
		if err := save(store, want); err != nil {
			t.Fatal(err)
		}
		tracker := newTestTracker(window, store)
		tracker.Place([]Rect{laptop})
		window.bounds = Rect{}
		tracker.Flush()
		if got, _ := Load(store); got != want {
			t.Errorf("%s: saved state = %+v, want %+v", name, got, want)
		}
	}
}

func TestTrackerPlacesOnce(t *testing.T) {
	store := newStore(t, preferences.AppReader)
	window := &fakeWindow{bounds: Rect{0, 0, 1600, 1200}}
	tracker := newTestTracker(window, store)
	tracker.Flush()
	if got, ok := Load(store); ok {
		t.Fatalf("saved %+v before the window was placed", got)
	}
	tracker.Place([]Rect{laptop})
	window.bounds = Rect{0, 0, 1600, 1200}
	tracker.Place([]Rect{laptop})
	if window.moves != 1 {
		t.Fatalf("window placed %d times, want once", window.moves)
	}
}

type framedWindow struct {
	fakeWindow
}

func (f *framedWindow) SetBounds(r Rect) {
	f.bounds = Rect{X: r.X + 1, Y: r.Y + 20, Width: r.Width, Height: r.Height}
}

func TestFramedWindowDoesNotDrift(t *testing.T) {
	store := newStore(t, preferences.AppDesktop)
	want := State{X: 200, Y: 150, Width: 1000, Height: 700}
	if err := save(store, want); err != nil {
		t.Fatal(err)
	}
	for range 3 {
		tracker := NewTracker(&framedWindow{}, store)
		tracker.hasX11Offset = true
		tracker.settle(tracker.moveIntoPlace([]Rect{laptop}))
		tracker.Flush()
	}
	if got, _ := Load(store); got != want {
		t.Fatalf("saved state after three launches = %+v, want %+v", got, want)
	}
}
