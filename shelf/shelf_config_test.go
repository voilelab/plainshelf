package shelf

import (
	"encoding/json/v2"
	"errors"
	"os"
	"path"
	"slices"
	"strings"
	"testing"

	"github.com/voilelab/plainshelf/internal/fsutil"
	"github.com/voilelab/plainshelf/shelf/internal/shelfutil"
)

const snapshotDir = "@Snapshot"

func writeShelfConfig(t *testing.T, libRoot, body string) {
	t.Helper()

	if err := os.WriteFile(path.Join(libRoot, shelfConfigFile), []byte(body), 0644); err != nil {
		t.Fatalf("Failed to write %s: %v", shelfConfigFile, err)
	}
}

func plantExtraDirs(t *testing.T, libRoot string) {
	t.Helper()

	parents := append([]string{"."}, userFolderDirs...)
	for i, parent := range parents {
		dir := path.Join(parent, snapshotDir)
		if err := os.MkdirAll(path.Join(libRoot, booksFolder, dir, "nested"), 0755); err != nil {
			t.Fatalf("Failed to create %s: %v", dir, err)
		}
		writeFixtureBook(t, libRoot, dir, "snapshot-000"+string(rune('1'+i)))
	}
}

func scannedBookIDs(t *testing.T, s *Shelf) []string {
	t.Helper()

	var found []string
	if err := s.iterateShelfTree(t.Context(), s.scanCache.NewWalk(), nil, nil, func(b *Book) bool {
		found = append(found, b.ID())
		return true
	}); err != nil {
		t.Fatalf("iterateShelfTree: %v", err)
	}
	slices.Sort(found)
	return found
}

func openConfiguredShelf(t *testing.T, body string) *Shelf {
	t.Helper()

	s, _ := openConfiguredLibRoot(t, body)
	return s
}

func openConfiguredLibRoot(t *testing.T, body string) (*Shelf, string) {
	t.Helper()

	libRoot := t.TempDir()
	makeUserFolderTree(t, libRoot)
	plantExtraDirs(t, libRoot)
	if err := os.MkdirAll(path.Join(libRoot, booksFolder, "@eaDir", "nested"), 0755); err != nil {
		t.Fatalf("Failed to create @eaDir: %v", err)
	}
	writeFixtureBook(t, libRoot, "Fiction/Classics", "keep-0001")
	if body != "" {
		writeShelfConfig(t, libRoot, body)
	}

	return newTestShelf(t, &ShelfConf{LibRoot: libRoot, LockMode: "none"}), libRoot
}

func listedFolders(t *testing.T, s *Shelf) []string {
	t.Helper()

	folders, err := s.GetAllFolders()
	if err != nil {
		t.Fatalf("GetAllFolders: %v", err)
	}
	return folderStrings(folders)
}

var userFolders = []string{"", "Empty", "Fiction", "Fiction/Classics"}

func assertFolders(t *testing.T, got, want []string) {
	t.Helper()

	if strings.Join(got, "|") != strings.Join(want, "|") {
		t.Errorf("Expected layers %v, got %v", want, got)
	}
}

func TestShelfConfigIgnoredDirsReplace(t *testing.T) {
	s := openConfiguredShelf(t, `{
  "schema_version": 1,
  "scan": { "ignored_dirs": [{ "name": "@Snapshot" }] }
}`)

	folders := listedFolders(t, s)
	for _, folder := range folders {
		if strings.Contains(folder, snapshotDir) {
			t.Errorf("Listed %q, want every %q layer skipped (all: %v)", folder, snapshotDir, folders)
		}
	}
	if !slices.Contains(folders, "@eaDir") {
		t.Errorf("Expected @eaDir to be listed once the shelf replaced the defaults, got %v", folders)
	}

	if got := scannedBookIDs(t, s); !slices.Equal(got, []string{"keep-0001"}) {
		t.Errorf("Expected only keep-0001 to be scanned, got %v", got)
	}
}

func TestShelfConfigWithoutKeyUsesDefaults(t *testing.T) {
	for name, body := range map[string]string{
		"no file":          "",
		"no scan section":  `{"schema_version": 1}`,
		"empty scan":       `{"schema_version": 1, "scan": {}}`,
		"unrelated fields": `{"schema_version": 1, "reader": {"theme": "dark"}}`,
	} {
		t.Run(name, func(t *testing.T) {
			folders := listedFolders(t, openConfiguredShelf(t, body))

			if slices.Contains(folders, "@eaDir") {
				t.Errorf("Expected @eaDir to stay skipped, got %v", folders)
			}
			if !slices.Contains(folders, snapshotDir) {
				t.Errorf("Expected %q to be listed without a rule for it, got %v", snapshotDir, folders)
			}
		})
	}
}

func TestShelfConfigEmptyListSkipsHidden(t *testing.T) {
	libRoot := t.TempDir()
	makeUserFolderTree(t, libRoot)
	plantIgnoredDirs(t, libRoot)
	writeShelfConfig(t, libRoot, `{"scan": {"ignored_dirs": []}}`)

	s := newTestShelf(t, &ShelfConf{LibRoot: libRoot, LockMode: "none"})

	folders := listedFolders(t, s)
	for _, name := range []string{"@eaDir", "#recycle", "lost+found"} {
		if !slices.Contains(folders, name) {
			t.Errorf("Expected %q to be listed on a shelf that skips nothing, got %v", name, folders)
		}
	}
	for _, folder := range folders {
		for segment := range strings.SplitSeq(folder, "/") {
			if strings.HasPrefix(segment, ".") {
				t.Errorf("Listed hidden directory %q; the leading-dot rule is not configurable", folder)
			}
		}
	}
}

func TestShelfConfigIgnoredDirsIgnoreCase(t *testing.T) {
	s := openConfiguredShelf(t, `{"scan": {"ignored_dirs": [{"name": "@snapshot"}]}}`)

	for _, folder := range listedFolders(t, s) {
		if strings.Contains(strings.ToLower(folder), strings.ToLower(snapshotDir)) {
			t.Errorf("Expected %q to be skipped whatever its case, got layer %q", snapshotDir, folder)
		}
	}
}

func TestShelfConfigEntryCarriesItsReason(t *testing.T) {
	const reason = "Synology snapshot directory"
	s := openConfiguredShelf(t, `{"scan": {"ignored_dirs": [{"name": "@Snapshot", "reason": "`+reason+`"}]}}`)

	if slices.Contains(listedFolders(t, s), snapshotDir) {
		t.Fatalf("Expected %q to be skipped", snapshotDir)
	}

	err := s.ValidateFolderPath(FolderPath{snapshotDir})
	var ignored *IgnoredFolderNameError
	if !errors.As(err, &ignored) {
		t.Fatalf("ValidateFolderPath(%q) = %v, want an IgnoredFolderNameError", snapshotDir, err)
	}
	if ignored.Reason != reason {
		t.Errorf("Reason = %q, want the shelf's own words %q", ignored.Reason, reason)
	}
}

func TestShelfConfigSkipsUnusableEntries(t *testing.T) {
	s := openConfiguredShelf(t, `{"scan": {"ignored_dirs": [{"name": ""}, {"name": "with/separator"}, {"name": ".."}, 17, "@Snapshot", {"reason": "no name"}, {"name": "@Snapshot"}]}}`)

	want := append([]string{"", "@eaDir", "@eaDir/nested"}, userFolders[1:]...)
	assertFolders(t, listedFolders(t, s), want)
}

func TestShelfConfigMalformedUsesDefaults(t *testing.T) {
	for name, body := range map[string]string{
		"not json":            "this is not json",
		"wrong field type":    `{"scan": "everything"}`,
		"wrong list type":     `{"scan": {"ignored_dirs": "@Snapshot"}}`,
		"truncated mid-value": `{"scan": {"ignored_dirs": [{"name": "@Snapshot"}`,
		"trailing object":     `{"scan": {"ignored_dirs": [{"name": "@Snapshot"}]}} {"scan": {}}`,
		"trailing debris":     `{"scan": {"ignored_dirs": [{"name": "@Snapshot"}]}} half an edit`,
		"duplicate member":    `{"scan": {}, "scan": {"ignored_dirs": [{"name": "@Snapshot"}]}}`,
		"invalid utf-8":       "{\"scan\": {\"ignored_dirs\": [{\"name\": \"@Snapshot\", \"reason\": \"\xff\xfe\"}]}}",
	} {
		t.Run(name, func(t *testing.T) {
			folders := listedFolders(t, openConfiguredShelf(t, body))

			if !slices.Contains(folders, snapshotDir) || slices.Contains(folders, "@eaDir") {
				t.Errorf("Expected an unreadable %s to leave the defaults in place, got %v", shelfConfigFile, folders)
			}
		})
	}
}

func TestShelfConfigTooLargeIsSkipped(t *testing.T) {
	padding := strings.Repeat(" ", maxShelfConfigBytes)
	s := openConfiguredShelf(t, `{"scan": {"ignored_dirs": [{"name": "@Snapshot"}]}}`+padding)

	folders := listedFolders(t, s)
	if !slices.Contains(folders, snapshotDir) || slices.Contains(folders, "@eaDir") {
		t.Errorf("Expected an oversized %s to leave the defaults in place, got %v", shelfConfigFile, folders)
	}
}

func TestShelfConfigNewerSchemaApplies(t *testing.T) {
	s := openConfiguredShelf(t, `{
  "schema_version": 99,
  "scan": { "ignored_dirs": [{"name": "@Snapshot"}], "something_later": true },
  "reader": { "theme": "dark" }
}`)

	if slices.Contains(listedFolders(t, s), snapshotDir) {
		t.Errorf("Expected %q to be skipped, got the layer listed", snapshotDir)
	}
}

func TestFolderPathRejectsConfiguredNames(t *testing.T) {
	s := openConfiguredShelf(t, `{"scan": {"ignored_dirs": [{"name": "@Snapshot"}]}}`)

	for _, folder := range []FolderPath{{snapshotDir}, {"Fiction", snapshotDir}, {"@snapshot"}} {
		err := s.ValidateFolderPath(folder)
		if !errors.Is(err, ErrIgnoredFolderName) {
			t.Errorf("ValidateFolderPath(%v) = %v, want ErrIgnoredFolderName", folder, err)
		}
		if !errors.Is(err, ErrInvalidFolder) {
			t.Errorf("ValidateFolderPath(%v) = %v, want ErrInvalidFolder too", folder, err)
		}
	}

	if err := s.ValidateFolderPath(FolderPath{"Fiction", "Classics"}); err != nil {
		t.Errorf("Expected an ordinary layer to stay valid, got %v", err)
	}

	if err := s.ValidateFolderPath(FolderPath{"@eaDir"}); err != nil {
		t.Errorf("Expected @eaDir to be creatable on a shelf that dropped it, got %v", err)
	}
}

func TestNewFolderRejectsConfiguredNames(t *testing.T) {
	libRoot := t.TempDir()
	writeShelfConfig(t, libRoot, `{"scan": {"ignored_dirs": [{"name": "@Snapshot", "reason": "kept by the NAS"}]}}`)
	s := newTestShelf(t, &ShelfConf{LibRoot: libRoot, LockMode: "none"})

	err := s.NewFolder(FolderPath{}, snapshotDir)
	if err == nil {
		t.Fatal("Expected NewFolder to reject a configured name, got nil")
	}
	if !strings.Contains(err.Error(), "kept by the NAS") {
		t.Errorf("Expected the error to carry the shelf's reason, got %v", err)
	}

	if _, statErr := os.Stat(path.Join(libRoot, booksFolder, snapshotDir)); !os.IsNotExist(statErr) {
		t.Errorf("Expected no directory to be created, got %v", statErr)
	}
}

func TestIgnoreRulesZeroValue(t *testing.T) {
	var rules shelfutil.IgnoreRules

	if rules.IsIgnoredDir("@eaDir") {
		t.Error("Expected no names to be skipped by the zero rules")
	}
	if !rules.IsIgnoredDir(".git") {
		t.Error("Expected hidden directories to be skipped whatever the names are")
	}
	if got := rules.Names(); len(got) != 0 {
		t.Errorf("Names() = %v, want none", got)
	}
}

func readShelfConfigFile(t *testing.T, libRoot string) string {
	t.Helper()

	data, err := os.ReadFile(path.Join(libRoot, shelfConfigFile))
	if err != nil {
		t.Fatalf("read %s: %v", shelfConfigFile, err)
	}
	return string(data)
}

func currentIgnoredDirs(t *testing.T, s *Shelf) IgnoredDirs {
	t.Helper()

	dirs, err := s.IgnoredDirs()
	if err != nil {
		t.Fatalf("IgnoredDirs: %v", err)
	}
	return dirs
}

func TestIgnoredDirsReportsDefaults(t *testing.T) {
	s := openConfiguredShelf(t, "")

	got := currentIgnoredDirs(t, s)
	if got.FromShelfConfig || got.Version != "" {
		t.Errorf("IgnoredDirs() = %+v, want the defaults with no file version", got)
	}
	if !slices.Equal(got.Dirs, shelfutil.DefaultIgnoredDirs()) {
		t.Errorf("Dirs = %v, want %v", got.Dirs, shelfutil.DefaultIgnoredDirs())
	}
}

func TestIgnoredDirsReportsShelfConfig(t *testing.T) {
	s := openConfiguredShelf(t, `{"scan": {"ignored_dirs": [{"name": "@Snapshot", "reason": "snapshots"}, {"name": "a/b"}]}}`)

	got := currentIgnoredDirs(t, s)
	want := []IgnoredDir{{Name: snapshotDir, Reason: "snapshots"}}
	if !got.FromShelfConfig || got.Version == "" || !slices.Equal(got.Dirs, want) {
		t.Errorf("IgnoredDirs() = %+v, want %v from %s with a version", got, want, shelfConfigFile)
	}
}

func TestSetIgnoredDirsAppliesWithoutReopen(t *testing.T) {
	s := openConfiguredShelf(t, "")
	if !slices.Contains(listedFolders(t, s), snapshotDir) {
		t.Fatalf("Expected %q to be listed before the write", snapshotDir)
	}

	got, err := s.SetIgnoredDirs([]IgnoredDir{{Name: snapshotDir, Reason: "snapshots"}}, "")
	if err != nil {
		t.Fatalf("SetIgnoredDirs: %v", err)
	}
	if !got.FromShelfConfig || got.Version == "" {
		t.Errorf("SetIgnoredDirs() = %+v, want the written list with its version", got)
	}

	folders := listedFolders(t, s)
	if slices.Contains(folders, snapshotDir) || !slices.Contains(folders, "@eaDir") {
		t.Errorf("Expected the written list to replace the defaults at once, got %v", folders)
	}
	if !slices.Equal(scannedBookIDs(t, s), []string{"keep-0001"}) {
		t.Errorf("Expected the snapshot books to drop out of the scan")
	}
	var reasonErr *IgnoredFolderNameError
	if err := s.ValidateFolderPath(FolderPath{snapshotDir}); !errors.As(err, &reasonErr) || reasonErr.Reason != "snapshots" {
		t.Errorf("ValidateFolderPath(%q) = %v, want the new rule's reason", snapshotDir, err)
	}

	if _, err := s.ResetIgnoredDirs(got.Version); err != nil {
		t.Fatalf("ResetIgnoredDirs: %v", err)
	}
	folders = listedFolders(t, s)
	if !slices.Contains(folders, snapshotDir) || slices.Contains(folders, "@eaDir") {
		t.Errorf("Expected the reset to bring the defaults back at once, got %v", folders)
	}
}

func TestSetIgnoredDirsKeepsUnknownFields(t *testing.T) {
	s, libRoot := openConfiguredLibRoot(t, `{
  "schema_version": 99,
  "scan": { "ignored_dirs": [{"name": "@eaDir"}], "something_later": [1, 2] },
  "content": { "nsfw_folders": [{"path": "Fiction"}] },
  "reader": { "theme": "dark" }
}`)

	if _, err := s.SetIgnoredDirs([]IgnoredDir{{Name: snapshotDir}}, currentIgnoredDirs(t, s).Version); err != nil {
		t.Fatalf("SetIgnoredDirs: %v", err)
	}

	var written struct {
		SchemaVersion int `json:"schema_version"`
		Scan          struct {
			IgnoredDirs    []map[string]string `json:"ignored_dirs"`
			SomethingLater []int               `json:"something_later"`
		} `json:"scan"`
		Content struct {
			NSFWFolders []map[string]string `json:"nsfw_folders"`
		} `json:"content"`
		Reader map[string]string `json:"reader"`
	}
	raw := readShelfConfigFile(t, libRoot)
	if err := json.Unmarshal([]byte(raw), &written); err != nil {
		t.Fatalf("decoding the written %s: %v\n%s", shelfConfigFile, err, raw)
	}
	if written.SchemaVersion != 99 {
		t.Errorf("schema_version = %d, want the file's own 99 kept", written.SchemaVersion)
	}
	if len(written.Scan.IgnoredDirs) != 1 || written.Scan.IgnoredDirs[0]["name"] != snapshotDir {
		t.Errorf("ignored_dirs = %v, want only %q", written.Scan.IgnoredDirs, snapshotDir)
	}
	if _, hasReason := written.Scan.IgnoredDirs[0]["reason"]; hasReason {
		t.Errorf("ignored_dirs entry = %v, want no empty reason written", written.Scan.IgnoredDirs[0])
	}
	if !slices.Equal(written.Scan.SomethingLater, []int{1, 2}) || len(written.Content.NSFWFolders) != 1 || written.Reader["theme"] != "dark" {
		t.Errorf("unknown and unrelated members were not kept:\n%s", raw)
	}
}

func TestSetIgnoredDirsCreatesFile(t *testing.T) {
	s, libRoot := openConfiguredLibRoot(t, "")

	if _, err := s.SetIgnoredDirs([]IgnoredDir{}, ""); err != nil {
		t.Fatalf("SetIgnoredDirs: %v", err)
	}
	raw := readShelfConfigFile(t, libRoot)
	if !strings.Contains(raw, `"schema_version": 1`) || !strings.Contains(raw, `"ignored_dirs": []`) {
		t.Errorf("written %s = %s, want schema_version 1 and an empty list", shelfConfigFile, raw)
	}
	if !slices.Contains(listedFolders(t, s), "@eaDir") {
		t.Errorf("Expected an empty list to stop skipping @eaDir")
	}
}

func TestResetIgnoredDirsWithoutFile(t *testing.T) {
	s, libRoot := openConfiguredLibRoot(t, "")

	if _, err := s.ResetIgnoredDirs(""); err != nil {
		t.Fatalf("ResetIgnoredDirs: %v", err)
	}
	if _, err := os.Stat(path.Join(libRoot, shelfConfigFile)); !errors.Is(err, os.ErrNotExist) {
		t.Errorf("Stat(%s) = %v, want no file created for the defaults", shelfConfigFile, err)
	}
}

func TestSetIgnoredDirsRejectsStaleVersion(t *testing.T) {
	const body = `{"scan": {"ignored_dirs": [{"name": "@Snapshot"}]}}`
	s, libRoot := openConfiguredLibRoot(t, body)

	for name, version := range map[string]string{"absent": "", "other": "0123"} {
		if _, err := s.SetIgnoredDirs(nil, version); !errors.Is(err, ErrShelfConfigConflict) {
			t.Errorf("%s version: error = %v, want %v", name, err, ErrShelfConfigConflict)
		}
	}
	if readShelfConfigFile(t, libRoot) != body {
		t.Errorf("Expected a refused write to leave %s unchanged", shelfConfigFile)
	}
}

func TestSetIgnoredDirsRejectsBadNames(t *testing.T) {
	s, libRoot := openConfiguredLibRoot(t, "")

	for _, name := range []string{"", "a/b", "..", ".hidden"} {
		if _, err := s.SetIgnoredDirs([]IgnoredDir{{Name: name}}, ""); !errors.Is(err, ErrInvalidIgnoredDir) {
			t.Errorf("SetIgnoredDirs(%q) error = %v, want %v", name, err, ErrInvalidIgnoredDir)
		}
	}
	if _, err := os.Stat(path.Join(libRoot, shelfConfigFile)); !errors.Is(err, os.ErrNotExist) {
		t.Errorf("Stat(%s) = %v, want nothing written", shelfConfigFile, err)
	}
}

func TestSetIgnoredDirsRefusesUnreadableFile(t *testing.T) {
	for name, body := range map[string]string{
		"not json":         "this is not json",
		"scan not object":  `{"scan": "everything"}`,
		"duplicate member": `{"scan": {}, "scan": {}}`,
		"bad known member": `{"schema_version": "bad", "scan": {}}`,
		"bad content":      `{"content": "bad"}`,
		"too large":        `{}` + strings.Repeat(" ", maxShelfConfigBytes),
	} {
		t.Run(name, func(t *testing.T) {
			s, libRoot := openConfiguredLibRoot(t, body)

			if _, err := s.SetIgnoredDirs(nil, currentIgnoredDirs(t, s).Version); !errors.Is(err, ErrShelfConfigNotWritable) {
				t.Errorf("error = %v, want %v", err, ErrShelfConfigNotWritable)
			}
			if readShelfConfigFile(t, libRoot) != body {
				t.Errorf("Expected %s to be left unchanged", shelfConfigFile)
			}
		})
	}
}

func TestSetIgnoredDirsReadOnlyShelf(t *testing.T) {
	libRoot := t.TempDir()
	makeUserFolderTree(t, libRoot)
	s := newTestShelf(t, &ShelfConf{LibRoot: libRoot, ReadOnly: true})

	if _, err := s.SetIgnoredDirs([]IgnoredDir{{Name: snapshotDir}}, ""); !errors.Is(err, fsutil.ErrReadOnly) {
		t.Errorf("SetIgnoredDirs error = %v, want %v", err, fsutil.ErrReadOnly)
	}
	if _, err := os.Stat(path.Join(libRoot, shelfConfigFile)); !errors.Is(err, os.ErrNotExist) {
		t.Errorf("Stat(%s) = %v, want nothing written", shelfConfigFile, err)
	}
}

func TestSetIgnoredDirsRejectsTooLarge(t *testing.T) {
	s, libRoot := openConfiguredLibRoot(t, "")

	huge := []IgnoredDir{{Name: snapshotDir, Reason: strings.Repeat("x", maxShelfConfigBytes)}}
	if _, err := s.SetIgnoredDirs(huge, ""); !errors.Is(err, ErrShelfConfigTooLarge) {
		t.Errorf("SetIgnoredDirs error = %v, want %v", err, ErrShelfConfigTooLarge)
	}
	if _, err := os.Stat(path.Join(libRoot, shelfConfigFile)); !errors.Is(err, os.ErrNotExist) {
		t.Errorf("Stat(%s) = %v, want nothing written", shelfConfigFile, err)
	}
	if !slices.Contains(listedFolders(t, s), snapshotDir) {
		t.Errorf("Expected the refused list not to apply")
	}
}
