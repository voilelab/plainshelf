package windowstate

import (
	"log"
	"runtime"
	"sync"
	"time"

	"github.com/voilelab/plainshelf/internal/preferences"
)

const (
	settleDelay    = 300 * time.Millisecond
	maxFrameExtent = 64
)

type Window interface {
	Bounds() Rect
	SetBounds(rect Rect)
	IsMaximised() bool
	Maximise()
	IsMinimised() bool
	IsFullscreen() bool
}

type Tracker struct {
	window Window
	store  *preferences.Store

	placeOnce sync.Once

	mu           sync.Mutex
	placed       bool
	last         State
	frameX       int
	frameY       int
	timer        *time.Timer
	hasX11Offset bool
}

// Wails v3.2.0 on X11 positions a window by its frame but reports the position
// of the content inside that frame.
func NewTracker(window Window, store *preferences.Store) *Tracker {
	return &Tracker{window: window, store: store, hasX11Offset: runtime.GOOS == "linux"}
}

func (t *Tracker) isPlaced() bool {
	t.mu.Lock()
	defer t.mu.Unlock()
	return t.placed
}

func (t *Tracker) Place(primaryFirst []Rect) {
	t.placeOnce.Do(func() {
		target := t.moveIntoPlace(primaryFirst)
		if t.hasX11Offset {
			time.AfterFunc(settleDelay, func() { t.settle(target) })
			return
		}
		t.settle(target)
	})
}

func (t *Tracker) moveIntoPlace(areas []Rect) State {
	saved, ok := Load(t.store)
	current := t.window.Bounds()
	target := fitDefault(current, areas)
	if ok {
		target = fitSaved(saved.rect(), areas)
	}
	if target != current || t.hasX11Offset {
		t.window.SetBounds(target)
	}
	return State{
		X: target.X, Y: target.Y, Width: target.Width, Height: target.Height,
		Maximised: saved.Maximised,
	}
}

func (t *Tracker) settle(target State) {
	frameX, frameY := 0, 0
	if t.hasX11Offset {
		bounds := t.window.Bounds()
		frameX, frameY = frameOffset(bounds.X-target.X), frameOffset(bounds.Y-target.Y)
	}
	if target.Maximised {
		t.window.Maximise()
	}

	t.mu.Lock()
	defer t.mu.Unlock()
	t.last = target
	t.frameX, t.frameY = frameX, frameY
	t.placed = true
}

func frameOffset(distance int) int {
	if distance < 0 || distance > maxFrameExtent {
		return 0
	}
	return distance
}

func (t *Tracker) Changed() {
	t.mu.Lock()
	defer t.mu.Unlock()
	if !t.placed {
		return
	}
	if t.timer == nil {
		t.timer = time.AfterFunc(settleDelay, t.Flush)
		return
	}
	t.timer.Reset(settleDelay)
}

func (t *Tracker) Flush() {
	if !t.isPlaced() || t.window.IsMinimised() || t.window.IsFullscreen() {
		return
	}
	maximised := t.window.IsMaximised()
	bounds := t.window.Bounds()

	t.mu.Lock()
	defer t.mu.Unlock()
	next := t.last
	next.Maximised = maximised
	if !maximised {
		next.X, next.Y = bounds.X-t.frameX, bounds.Y-t.frameY
		next.Width, next.Height = bounds.Width, bounds.Height
	}
	if !next.valid() || next == t.last {
		return
	}
	if err := save(t.store, next); err != nil {
		log.Println("failed to save the window size and position:", err)
		return
	}
	t.last = next
}
