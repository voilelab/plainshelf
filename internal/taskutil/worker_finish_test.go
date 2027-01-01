package taskutil

import (
	"testing"
	"time"
)

func TestWorkerReportsEveryFinish(t *testing.T) {
	w := newTestWorker(t, 4)
	w.Start()
	for name, task := range map[string]Task{
		"completed": &fakeTask{name: "ok"},
		"panicked":  &panickingTask{},
	} {
		finished := make(chan struct{})
		chain := &TaskChain{Tasks: []Task{task}, OnFinish: func() { close(finished) }}
		if err := w.TryEnqueue(chain); err != nil {
			t.Fatal(err)
		}
		select {
		case <-finished:
		case <-time.After(5 * time.Second):
			t.Fatalf("OnFinish was not called for a %s chain", name)
		}
	}
}
