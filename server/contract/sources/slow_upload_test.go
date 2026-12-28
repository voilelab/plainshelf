package sources_test

import (
	"io"
	"net/http"
	"strings"
	"testing"

	"github.com/voilelab/plainshelf/server/contract/apitest"
)

type callbackReader func()

func (onRead callbackReader) Read([]byte) (int, error) {
	onRead()
	return 0, io.EOF
}

func TestAPIContentUploadLeavesBookFree(t *testing.T) {
	env := apitest.New(t)
	bookID := apitest.ImportTextBook(t, env, "Slow", "", "slow.txt", "old").Meta.ID
	sourceID := env.CurrentSourceID(t, bookID)

	text := strings.Repeat("line of text\n", 200_000)
	edited := false
	body := io.MultiReader(strings.NewReader(text), callbackReader(func() {
		if !edited {
			edited = true
			apitest.PatchBook(t, env, bookID, `{"title":"Edited meanwhile"}`, http.StatusOK)
		}
	}))
	apitest.AssertStatus(t, env.Patch(apitest.SourceURL(bookID, sourceID, "content"), body), http.StatusNoContent)

	if !edited {
		t.Fatal("the upload finished without reaching the interleaved edit")
	}
	got := env.Get(apitest.SourceURL(bookID, sourceID, "content"))
	if got.Body.String() != text {
		t.Fatalf("stored %d bytes, want the %d uploaded", got.Body.Len(), len(text))
	}
}
