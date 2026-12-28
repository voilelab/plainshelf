package sources_test

import (
	"net/http"
	"os"
	"path/filepath"
	"strings"
	"testing"

	"github.com/voilelab/plainshelf/server/contract/apitest"
	"github.com/voilelab/plainshelf/shelf"
)

func TestAPISourceUnknownFieldsStayInFile(t *testing.T) {
	env := apitest.New(t)
	bookID := apitest.ImportTextBook(t, env, "Extended", "", "extended.txt", "body").Meta.ID
	sourceID := env.CurrentSourceID(t, bookID)
	metaPath := filepath.Join(filepath.Dir(env.BookMetaPath(t, bookID)), shelf.SourcesFolder, sourceID, shelf.SourceMetaFile)
	raw, err := os.ReadFile(metaPath)
	if err != nil {
		t.Fatalf("read meta.json: %v", err)
	}
	const unknown = `"translator": "Ada"`
	extended := strings.TrimSuffix(string(raw), "\n}\n") + ",\n  " + unknown + "\n}\n"
	if err := os.WriteFile(metaPath, []byte(extended), 0o644); err != nil {
		t.Fatalf("write meta.json: %v", err)
	}

	rec := env.Post(apitest.SourceURL(bookID, sourceID, "refresh"), nil)
	apitest.AssertStatus(t, rec, http.StatusOK)
	list := env.Get(apitest.BookURL(bookID, "sources"))
	apitest.AssertStatus(t, list, http.StatusOK)
	for name, body := range map[string]string{"refresh": rec.Body.String(), "list": list.Body.String()} {
		if strings.Contains(body, "translator") {
			t.Errorf("%s answered a meta.json field the API does not define: %s", name, body)
		}
	}

	after, err := os.ReadFile(metaPath)
	if err != nil {
		t.Fatalf("read meta.json: %v", err)
	}
	if string(after) != extended {
		t.Errorf("meta.json after a refresh with nothing to change:\n%s\nwant:\n%s", after, extended)
	}
}
