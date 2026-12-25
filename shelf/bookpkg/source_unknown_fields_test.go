package bookpkg

import (
	"errors"
	"io/fs"
	"path"
	"strings"
	"testing"

	"github.com/voilelab/plainshelf/internal/fsutil"
)

const sourceUnknownFields = `,
  "split_config": {
    "pattern": "^Chapter",
    "limits": [
      1.50,
      null
    ]
  },
  "Comment": "a key of its own"
}
`

func newSourceWithUnknown(t *testing.T, options NewSourceOptions) (*Source, fsutil.FS, string) {
	t.Helper()
	book, root, _ := newTestBook(t, "unknown-source", "Unknown source")
	created, err := book.NewSourceWithOptions(strings.NewReader(""), options)
	if err != nil {
		t.Fatalf("NewSourceWithOptions: %v", err)
	}
	metaPath := path.Join(created.FolderPath(), SourceMetaFile)
	known := strings.TrimSuffix(readSourceMetaJSON(t, root, metaPath), "\n}\n")
	if err := root.WriteFile(metaPath, []byte(known+sourceUnknownFields)); err != nil {
		t.Fatalf("write meta.json: %v", err)
	}
	source, err := openSource(root, created.FolderPath())
	if err != nil {
		t.Fatalf("openSource: %v", err)
	}
	return source, root, metaPath
}

func readSourceMetaJSON(t *testing.T, root fsutil.FS, metaPath string) string {
	t.Helper()
	raw, err := fs.ReadFile(root, metaPath)
	if err != nil {
		t.Fatalf("read meta.json: %v", err)
	}
	return string(raw)
}

func TestSourceWritesKeepUnknownFields(t *testing.T) {
	text := NewSourceOptions{Format: BookFormatText}
	for name, tc := range map[string]struct {
		options NewSourceOptions
		write   func(*Source) error
	}{
		"comment":        {text, func(s *Source) error { return s.UpdateComment("edited") }},
		"content":        {text, func(s *Source) error { return s.UpdateContent(strings.NewReader("edited")) }},
		"hash repair":    {text, func(s *Source) error { _, err := s.RepairContentHash("repaired"); return err }},
		"page direction": {NewSourceOptions{Format: BookFormatImages}, func(s *Source) error { return s.SetPageDirection("rtl") }},
	} {
		t.Run(name, func(t *testing.T) {
			source, root, metaPath := newSourceWithUnknown(t, tc.options)
			before := readSourceMetaJSON(t, root, metaPath)
			if err := tc.write(source); err != nil {
				t.Fatalf("write: %v", err)
			}
			after := readSourceMetaJSON(t, root, metaPath)
			if after == before {
				t.Fatal("the write did not reach meta.json")
			}
			if !strings.HasSuffix(after, sourceUnknownFields) {
				t.Errorf("unknown fields were lost:\n%s", after)
			}
		})
	}
}

func TestSourceStatsRefreshIsByteStable(t *testing.T) {
	source, root, metaPath := newSourceWithUnknown(t, NewSourceOptions{Format: BookFormatText})
	withUnknown := readSourceMetaJSON(t, root, metaPath)
	for name, raw := range map[string]string{
		"with unknown fields":    withUnknown,
		"without unknown fields": strings.TrimSuffix(withUnknown, sourceUnknownFields) + "\n}\n",
	} {
		t.Run(name, func(t *testing.T) {
			if err := root.WriteFile(metaPath, []byte(raw)); err != nil {
				t.Fatalf("write meta.json: %v", err)
			}
			if err := source.RefreshContentMetadata(); err != nil {
				t.Fatalf("RefreshContentMetadata: %v", err)
			}
			if got := readSourceMetaJSON(t, root, metaPath); got != raw {
				t.Errorf("meta.json after a refresh with nothing to change:\n%s\nwant:\n%s", got, raw)
			}
		})
	}
}

func TestSourceRefusesUnsafeOverwrite(t *testing.T) {
	for name, tc := range map[string]struct {
		onDisk    string
		wantNewer bool
	}{
		"newer schema": {`{"schema_version": 2, "id": "x"}`, true},
		"malformed":    {`{"id": `, false},
	} {
		t.Run(name, func(t *testing.T) {
			source, root, metaPath := newSourceWithUnknown(t, NewSourceOptions{Format: BookFormatText})
			if err := root.WriteFile(metaPath, []byte(tc.onDisk)); err != nil {
				t.Fatalf("write meta.json: %v", err)
			}
			err := source.UpdateComment("edited")
			if err == nil {
				t.Fatal("UpdateComment overwrote a meta.json whose fields it could not carry over")
			}
			if got := errors.Is(err, ErrUnsupportedSourceSchemaVersion); got != tc.wantNewer {
				t.Errorf("error = %v, unsupported schema = %v, want %v", err, got, tc.wantNewer)
			}
			if got := readSourceMetaJSON(t, root, metaPath); got != tc.onDisk {
				t.Errorf("refused write changed meta.json:\n%s", got)
			}
		})
	}
}
