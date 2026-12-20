package shelf

import (
	"errors"
	"maps"
	"os"
	"path"
	"slices"
	"strings"
	"testing"

	"github.com/voilelab/plainshelf/shelf/internal/shelfutil"
)

var ignoredDirFixtures = []string{
	"@eaDir",
	"#recycle",
	"$RECYCLE.BIN",
	"lost+found",
	".git",
	".stfolder",
	".dropbox.cache",
	".Spotlight-V100",
	".fseventsd",
	".TemporaryItems",
}

var userFolderDirs = []string{
	"Fiction",
	"Fiction/Classics",
	"Empty",
}

func makeUserFolderTree(t *testing.T, libRoot string) {
	t.Helper()

	for _, dir := range userFolderDirs {
		if err := os.MkdirAll(path.Join(libRoot, booksFolder, dir), 0755); err != nil {
			t.Fatalf("Failed to create layer %s: %v", dir, err)
		}
	}
}

func plantIgnoredDirs(t *testing.T, libRoot string) {
	t.Helper()

	parents := append([]string{"."}, userFolderDirs...)
	for _, parent := range parents {
		for _, name := range ignoredDirFixtures {
			noisePath := path.Join(libRoot, booksFolder, parent, name, "nested")
			if err := os.MkdirAll(noisePath, 0755); err != nil {
				t.Fatalf("Failed to create ignored dir %s: %v", noisePath, err)
			}
		}
	}
}

func writeFixtureBook(t *testing.T, libRoot, folderDir, bookID string) {
	t.Helper()

	bookPath := path.Join(libRoot, booksFolder, folderDir, bookID+bookExtension)
	if err := os.MkdirAll(bookPath, 0755); err != nil {
		t.Fatalf("Failed to create book dir %s: %v", bookPath, err)
	}
	meta := `{"id":"` + bookID + `","title":"` + bookID + `"}`
	if err := os.WriteFile(path.Join(bookPath, "book.json"), []byte(meta), 0644); err != nil {
		t.Fatalf("Failed to write book.json in %s: %v", bookPath, err)
	}
}

func folderStrings(folders []FolderPath) []string {
	out := make([]string, 0, len(folders))
	for _, folder := range folders {
		out = append(out, folder.String())
	}
	return out
}

func TestGetAllFoldersIgnoresSystemDirs(t *testing.T) {
	cleanRoot := t.TempDir()
	noisyRoot := t.TempDir()

	makeUserFolderTree(t, cleanRoot)
	makeUserFolderTree(t, noisyRoot)
	plantIgnoredDirs(t, noisyRoot)

	cleanShelf := newTestShelf(t, &ShelfConf{LibRoot: cleanRoot, LockMode: "none"})
	noisyShelf := newTestShelf(t, &ShelfConf{LibRoot: noisyRoot, LockMode: "none"})

	cleanFolders, err := cleanShelf.GetAllFolders()
	if err != nil {
		t.Fatalf("GetAllFolders on clean shelf: %v", err)
	}
	noisyFolders, err := noisyShelf.GetAllFolders()
	if err != nil {
		t.Fatalf("GetAllFolders on noisy shelf: %v", err)
	}

	clean := folderStrings(cleanFolders)
	noisy := folderStrings(noisyFolders)

	found := slices.Contains(clean, "Fiction/Classics")
	if !found {
		t.Fatalf("Expected the clean shelf to report Fiction/Classics, got %v", clean)
	}

	if strings.Join(noisy, "|") != strings.Join(clean, "|") {
		t.Errorf("Expected the same layers with and without system directories.\n clean: %v\n noisy: %v", clean, noisy)
	}
}

func TestIterateBooksSkipsIgnoredDirectories(t *testing.T) {
	libRoot := t.TempDir()
	makeUserFolderTree(t, libRoot)

	writeFixtureBook(t, libRoot, "Fiction/Classics", "keep-0001")
	writeFixtureBook(t, libRoot, "#recycle", "recycled-0002")
	writeFixtureBook(t, libRoot, "Fiction/@eaDir", "sidecar-0003")
	writeFixtureBook(t, libRoot, ".stfolder", "synced-0004")

	shelf := newTestShelf(t, &ShelfConf{LibRoot: libRoot, LockMode: "none"})

	var found []string
	if err := shelf.iterateShelfTree(t.Context(), shelf.scanCache.NewWalk(), nil, nil, func(b *Book) bool {
		found = append(found, b.ID())
		return true
	}); err != nil {
		t.Fatalf("iterateShelfTree: %v", err)
	}
	slices.Sort(found)

	if len(found) != 1 || found[0] != "keep-0001" {
		t.Errorf("Expected only keep-0001 to be scanned, got %v", found)
	}
}

func TestBookCacheExportOmitsIgnoredDirs(t *testing.T) {
	libRoot := t.TempDir()
	makeUserFolderTree(t, libRoot)
	plantIgnoredDirs(t, libRoot)

	shelf := newTestShelf(t, &ShelfConf{
		LibRoot:           libRoot,
		LockMode:          "none",
		BookCacheWriterID: testWriterID,
	})

	if _, err := shelf.ExportBookCache(); err != nil {
		t.Fatalf("ExportBookCache: %v", err)
	}

	cache := waitForBookCacheExport(t, libRoot, testWriterID)

	for _, folder := range cache.Folders {
		for segment := range strings.SplitSeq(folder, "/") {
			if segment != "" && shelf.ignoreRules().IsIgnoredDir(segment) {
				t.Errorf("Exported cache layer %q contains ignored directory %q", folder, segment)
			}
		}
	}

	expected := []string{"/", "Empty", "Fiction", "Fiction/Classics"}
	if strings.Join(cache.Folders, "|") != strings.Join(expected, "|") {
		t.Errorf("Expected exported layers %v, got %v", expected, cache.Folders)
	}
}

func TestDefaultIgnoreRulesAndReasons(t *testing.T) {
	rules := shelfutil.NewIgnoreRules(shelfutil.DefaultIgnoredDirs())

	tests := []struct {
		name    string
		ignored bool
	}{
		{"@eaDir", true},
		{"@eadir", true},
		{"#recycle", true},
		{"$RECYCLE.BIN", true},
		{"$Recycle.Bin", true},
		{"lost+found", true},
		{".git", true},
		{".stfolder", true},
		{".dropbox.cache", true},
		{".Spotlight-V100", true},
		{".fseventsd", true},
		{".TemporaryItems", true},
		{"Fiction", false},
		{"recycle", false},
		{"eaDir", false},
		{"lost found", false},
		{"my.folder", false},
	}

	for _, tt := range tests {
		reason, ignored := rules.MatchIgnoredDir(tt.name)
		if ignored != tt.ignored {
			t.Errorf("MatchIgnoredDir(%q) ignored = %v, want %v", tt.name, ignored, tt.ignored)
			continue
		}
		if ignored && reason == "" {
			t.Errorf("MatchIgnoredDir(%q) reported no reason; every default has one", tt.name)
		}
	}

	if reason, _ := rules.MatchIgnoredDir(".git"); reason != shelfutil.DirIgnoreReasonHidden {
		t.Errorf("MatchIgnoredDir(.git) reason = %q, want the hidden-directory rule", reason)
	}
	if got := rules.Names(); !slices.Equal(got, []string{"#recycle", "$RECYCLE.BIN", "@eaDir", "lost+found"}) {
		t.Errorf("Names() = %v, want the four built-in names", got)
	}
}

func TestFolderPathRejectsIgnoredNames(t *testing.T) {
	s := newTestShelf(t, &ShelfConf{LibRoot: t.TempDir(), LockMode: "none"})

	for _, name := range ignoredDirFixtures {
		if err := s.ValidateFolderPath(FolderPath{name}); err == nil {
			t.Errorf("Expected ValidateFolderPath to reject %q, got nil", name)
		}
		if err := s.ValidateFolderPath(FolderPath{"Fiction", name}); err == nil {
			t.Errorf("Expected ValidateFolderPath to reject nested %q, got nil", name)
		}
	}

	if err := s.ValidateFolderPath(FolderPath{"Fiction", "Classics"}); err != nil {
		t.Errorf("Expected an ordinary layer to stay valid, got %v", err)
	}
}

func TestIgnoredFolderErrorType(t *testing.T) {
	s := newTestShelf(t, &ShelfConf{LibRoot: t.TempDir(), LockMode: "none"})

	for _, name := range ignoredDirFixtures {
		err := s.ValidateFolderPath(FolderPath{name})
		if !errors.Is(err, ErrIgnoredFolderName) {
			t.Errorf("ValidateFolderPath(%q) = %v, want ErrIgnoredFolderName", name, err)
		}
		if !errors.Is(err, ErrInvalidFolder) {
			t.Errorf("ValidateFolderPath(%q) = %v, want ErrInvalidFolder too", name, err)
		}

		var ignored *IgnoredFolderNameError
		if !errors.As(err, &ignored) {
			t.Errorf("ValidateFolderPath(%q) = %v, want an IgnoredFolderNameError", name, err)
			continue
		}
		if ignored.Folder != name || ignored.Reason == "" {
			t.Errorf("ValidateFolderPath(%q) reported %+v, want the name and a reason", name, ignored)
		}
	}

	for _, name := range []string{"", "..", "with/separator", "Book.bookpkg"} {
		err := s.ValidateFolderPath(FolderPath{name})
		if !errors.Is(err, ErrInvalidFolder) {
			t.Errorf("ValidateFolderPath(%q) = %v, want ErrInvalidFolder", name, err)
		}
		if errors.Is(err, ErrIgnoredFolderName) {
			t.Errorf("ValidateFolderPath(%q) matched ErrIgnoredFolderName, want the general sentinel only", name)
		}
	}
}

func TestNewFolderRejectsIgnoredNames(t *testing.T) {
	shelf := newTestShelf(t, &ShelfConf{LibRoot: t.TempDir(), LockMode: "none"})

	err := shelf.NewFolder(FolderPath{}, "@eaDir")
	if err == nil {
		t.Fatal("Expected NewFolder to reject @eaDir, got nil")
	}
	if !strings.Contains(err.Error(), "Synology index and thumbnail sidecar") {
		t.Errorf("Expected the error to carry the reason the name is skipped, got %v", err)
	}
}

func skippedReport(t *testing.T, s *Shelf) map[string]SkippedDirBooks {
	t.Helper()

	report, err := s.SkippedDirs(t.Context())
	if err != nil {
		t.Fatalf("SkippedDirs: %v", err)
	}
	if !report.Available {
		t.Fatalf("SkippedDirs() = %+v, want a report after a full scan", report)
	}
	byFolder := map[string]SkippedDirBooks{}
	for _, dir := range report.Dirs {
		byFolder[dir.Folder.String()] = dir
	}
	return byFolder
}

func TestSkippedDirsReportsRuleAndBooks(t *testing.T) {
	libRoot := t.TempDir()
	makeUserFolderTree(t, libRoot)
	writeFixtureBook(t, libRoot, "Fiction/Classics", "keep-0001")
	writeFixtureBook(t, libRoot, "#recycle", "recycled-0002")
	writeFixtureBook(t, libRoot, "Fiction/@eaDir", "sidecar-0003")
	writeFixtureBook(t, libRoot, "Fiction/@eaDir/deeper/still", "sidecar-0004")
	writeFixtureBook(t, libRoot, ".stfolder", "synced-0005")
	if err := os.MkdirAll(path.Join(libRoot, booksFolder, "Empty", "@eaDir", "thumbs"), 0755); err != nil {
		t.Fatal(err)
	}

	s := newTestShelf(t, &ShelfConf{LibRoot: libRoot, LockMode: "none"})
	got := skippedReport(t, s)

	want := map[string]SkippedDirBooks{
		"#recycle":       {SkippedDir: SkippedDir{Rule: SkipRuleDefault, Reason: "Synology network recycle bin"}, Books: 1},
		"Fiction/@eaDir": {SkippedDir: SkippedDir{Rule: SkipRuleDefault, Reason: "Synology index and thumbnail sidecar"}, Books: 2},
		".stfolder":      {SkippedDir: SkippedDir{Rule: SkipRuleHidden, Reason: shelfutil.DirIgnoreReasonHidden}, Books: 1},
		"Empty/@eaDir":   {SkippedDir: SkippedDir{Rule: SkipRuleDefault, Reason: "Synology index and thumbnail sidecar"}, Books: 0},
	}
	if len(got) != len(want) {
		t.Errorf("skipped folders = %v, want %v", slices.Sorted(maps.Keys(got)), slices.Sorted(maps.Keys(want)))
	}
	for folder, w := range want {
		g, ok := got[folder]
		if !ok {
			t.Errorf("%s not reported as skipped", folder)
			continue
		}
		if g.Rule != w.Rule || g.Reason != w.Reason || g.Books != w.Books {
			t.Errorf("%s = rule %q reason %q books %d, want rule %q reason %q books %d",
				folder, g.Rule, g.Reason, g.Books, w.Rule, w.Reason, w.Books)
		}
	}

	books, err := s.ListBooks()
	if err != nil {
		t.Fatalf("ListBooks: %v", err)
	}
	if len(books) != 1 || books[0].ID() != "keep-0001" {
		t.Errorf("ListBooks() = %d books, want only keep-0001 still listed", len(books))
	}
	if folders := listedFolders(t, s); slices.ContainsFunc(folders, func(f string) bool { return strings.Contains(f, "@eaDir") || strings.Contains(f, "#recycle") }) {
		t.Errorf("folders = %v, want skipped directories still left out", folders)
	}
}

func TestSkippedDirsShelfConfigRule(t *testing.T) {
	s := openConfiguredShelf(t, `{"scan": {"ignored_dirs": [{"name": "@Snapshot", "reason": "snapshots"}]}}`)

	got := skippedReport(t, s)
	snapshot, ok := got[snapshotDir]
	if !ok || snapshot.Rule != SkipRuleShelfConfig || snapshot.Reason != "snapshots" || snapshot.Books != 1 {
		t.Errorf("%s = %+v (found %v), want the shelf.json rule with one book", snapshotDir, snapshot, ok)
	}
	if nested, ok := got["Fiction/Classics/"+snapshotDir]; !ok || nested.Books != 1 {
		t.Errorf("nested %s = %+v (found %v), want one book", snapshotDir, nested, ok)
	}
}

func TestSkippedDirsEmptyOnCleanShelf(t *testing.T) {
	libRoot := t.TempDir()
	makeUserFolderTree(t, libRoot)
	writeFixtureBook(t, libRoot, "Fiction", "keep-0001")

	s := newTestShelf(t, &ShelfConf{LibRoot: libRoot, LockMode: "none"})

	if got := skippedReport(t, s); len(got) != 0 {
		t.Errorf("skipped = %v, want none on a clean shelf", got)
	}
}

func TestSkippedDirsCountsOncePerScan(t *testing.T) {
	libRoot := t.TempDir()
	makeUserFolderTree(t, libRoot)
	writeFixtureBook(t, libRoot, "#recycle", "recycled-0001")

	s := newTestShelf(t, &ShelfConf{LibRoot: libRoot, LockMode: "none"})
	if got := skippedReport(t, s)["#recycle"].Books; got != 1 {
		t.Fatalf("books = %d, want 1", got)
	}

	writeFixtureBook(t, libRoot, "#recycle", "recycled-0002")
	if got := skippedReport(t, s)["#recycle"].Books; got != 1 {
		t.Errorf("books = %d, want the count kept until the next scan", got)
	}

	if _, err := s.RescanUnthrottled(); err != nil {
		t.Fatalf("Rescan: %v", err)
	}
	if got := skippedReport(t, s)["#recycle"].Books; got != 2 {
		t.Errorf("books after rescan = %d, want 2", got)
	}
}

func TestSkippedDirsFollowsDirSymlinks(t *testing.T) {
	requireSymlinks(t)

	libRoot := t.TempDir()
	makeUserFolderTree(t, libRoot)
	writeFixtureBook(t, libRoot, "../stash", "linked-0001")
	recycle := path.Join(libRoot, booksFolder, "#recycle")
	if err := os.MkdirAll(recycle, 0755); err != nil {
		t.Fatal(err)
	}
	if err := os.Symlink(path.Join("..", "..", "stash"), path.Join(recycle, "Stash")); err != nil {
		t.Fatal(err)
	}

	s := newTestShelf(t, &ShelfConf{LibRoot: libRoot, LockMode: "none"})

	if got := skippedReport(t, s)["#recycle"].Books; got != 1 {
		t.Errorf("books = %d, want the book behind a directory symlink counted as the scan would find it", got)
	}
}
