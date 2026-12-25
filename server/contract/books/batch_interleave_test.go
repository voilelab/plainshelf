package books_test

import (
	"fmt"
	"slices"
	"sync/atomic"
	"testing"

	"github.com/voilelab/plainshelf/server/contract/apitest"
)

func TestAPISetSeriesKeepsConcurrentEdit(t *testing.T) {
	env := apitest.New(t)
	bookID := apitest.ImportTextBook(t, env, "Saga", "", "saga.txt", "body").Meta.ID

	var stop atomic.Bool
	batchesDone := make(chan struct{})
	go func() {
		defer close(batchesDone)
		for index := 0; !stop.Load() && !t.Failed(); index++ {
			waitBookBatch(t, env, map[string]any{
				"operation": "set_series", "book_ids": []string{bookID},
				"series_name": "Saga", "start_index": index,
			}, "completed")
		}
	}()
	defer func() {
		stop.Store(true)
		<-batchesDone
	}()

	for edit := range 2000 {
		want := []string{fmt.Sprintf("Author %d", edit)}
		patchBookOK(t, env, bookID, fmt.Sprintf(`{"authors":[%q]}`, want[0]))
		if got := getBook(t, env, bookID).Meta.Authors; !slices.Equal(got, want) {
			t.Fatalf("authors = %v after saving %v, want the edit kept by the series batch", got, want)
		}
	}
}
