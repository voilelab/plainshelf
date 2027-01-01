package main

import (
	"io"
	"os"
	"path/filepath"
	"runtime"
	"strings"
	"testing"
	"time"

	"github.com/voilelab/plainshelf/internal/nativetext"
	"github.com/voilelab/plainshelf/internal/readhistory"
	"github.com/voilelab/plainshelf/internal/readingprogress"
	"github.com/voilelab/plainshelf/internal/readingstats"
	"github.com/voilelab/plainshelf/server"
	"github.com/voilelab/plainshelf/shelf"
)

func TestStartServerSharesProgressPath(t *testing.T) {
	if runtime.GOOS != "linux" {
		t.Skip("startup isolation uses XDG_CONFIG_HOME")
	}
	t.Setenv("XDG_CONFIG_HOME", t.TempDir())
	a := NewDesktopApp(&fakeNative{})
	t.Cleanup(a.Shutdown)
	if err := a.startServer(); err != nil {
		t.Fatal(err)
	}
	want, err := readingprogress.DefaultProgressPath()
	if err != nil {
		t.Fatal(err)
	}
	if a.readingProgressPath != want {
		t.Fatalf("desktop progress path = %q, shared reader path = %q", a.readingProgressPath, want)
	}
	if want, _ := readhistory.DefaultPath(); a.readHistoryPath != want {
		t.Errorf("desktop history path = %q, shared reader path = %q", a.readHistoryPath, want)
	}
	if want, _ := readingstats.DefaultPath(); a.readingStatsPath != want {
		t.Errorf("desktop stats path = %q, shared reader path = %q", a.readingStatsPath, want)
	}
}

func startDesktopApp(t *testing.T, entries ...desktopShelfEntry) (*DesktopApp, *fakeNative) {
	t.Helper()
	if runtime.GOOS != "linux" {
		t.Skip("startup isolation uses XDG_CONFIG_HOME")
	}
	t.Setenv("XDG_CONFIG_HOME", t.TempDir())
	dataRoot, err := readingprogress.SharedDataDir()
	if err != nil {
		t.Fatal(err)
	}
	if err := saveDesktopShelves(filepath.Join(dataRoot, "shelves.json"), &desktopShelvesConfig{Shelves: entries}); err != nil {
		t.Fatal(err)
	}
	native := &fakeNative{}
	a := NewDesktopApp(native)
	t.Cleanup(a.Shutdown)
	a.Startup(t.Context())
	a.DomReady(t.Context())
	return a, native
}

func unopenableShelf(t *testing.T) (entry desktopShelfEntry, repair func()) {
	t.Helper()
	blocker := filepath.Join(t.TempDir(), "drive")
	if err := os.WriteFile(blocker, nil, 0o600); err != nil {
		t.Fatal(err)
	}
	entry = desktopShelfEntry{ID: "usb", Name: "USB drive", LibRoot: filepath.Join(blocker, "shelf")}
	return entry, func() {
		if err := os.Remove(blocker); err != nil {
			t.Fatal(err)
		}
		if err := os.MkdirAll(filepath.Join(entry.LibRoot, "books"), 0o755); err != nil {
			t.Fatal(err)
		}
	}
}

func emptyShelfFolder(t *testing.T) string {
	t.Helper()
	libRoot := t.TempDir()
	if err := os.Mkdir(filepath.Join(libRoot, "books"), 0o755); err != nil {
		t.Fatal(err)
	}
	return libRoot
}

func assertEmptyDir(t *testing.T, dir string) {
	t.Helper()
	if entries, err := os.ReadDir(dir); err != nil || len(entries) != 0 {
		t.Fatalf("%s holds %v, %v; want an empty folder", dir, entries, err)
	}
}

func assertShelfOpen(t *testing.T, a *DesktopApp, shelfID string, want bool) {
	t.Helper()
	if _, open := a.app.ShelfManager().GetShelf(shelfID); open != want {
		t.Fatalf("shelf %q open = %v, want %v", shelfID, open, want)
	}
	details, err := a.GetShelfDetails(shelfID)
	if err != nil {
		t.Fatal(err)
	}
	if (details.OpenError == "") != want {
		t.Fatalf("shelf %q open error = %q, want open = %v", shelfID, details.OpenError, want)
	}
}

func TestStartupSkipsBadLocalShelf(t *testing.T) {
	bad, repair := unopenableShelf(t)
	a, native := startDesktopApp(t, bad, desktopShelfEntry{ID: "good", Name: "Good", LibRoot: emptyShelfFolder(t)})

	if native.quits != 0 || len(native.messages) != 1 || native.messages[0].kind != warningDialog {
		t.Fatalf("messages = %+v, quits = %d; want one warning and no quit", native.messages, native.quits)
	}
	if msg := native.messages[0].message; !strings.Contains(msg, "USB drive") || !strings.Contains(msg, "not a directory") {
		t.Fatalf("warning %q does not name the shelf and the reason", msg)
	}
	assertShelfOpen(t, a, "good", true)
	assertShelfOpen(t, a, "usb", false)

	if err := a.RetryShelf("usb"); err == nil {
		t.Fatal("RetryShelf succeeded while the path is still broken")
	}
	repair()
	if err := a.RetryShelf("usb"); err != nil {
		t.Fatalf("RetryShelf after the repair: %v", err)
	}
	assertShelfOpen(t, a, "usb", true)
}

func TestStartupMissingShelfFolder(t *testing.T) {
	drive := filepath.Join(t.TempDir(), "drive")
	libRoot := filepath.Join(drive, "shelf")
	source, err := shelf.NewShelf(&shelf.ShelfConf{LibRoot: libRoot})
	if err != nil {
		t.Fatal(err)
	}
	if err := source.WaitReady(t.Context()); err != nil {
		t.Fatal(err)
	}
	book, err := source.NewBook(nil, "Kept")
	if err != nil {
		t.Fatal(err)
	}
	if err := source.Close(); err != nil {
		t.Fatal(err)
	}
	unplugged := drive + "-unplugged"
	if err := os.Rename(drive, unplugged); err != nil {
		t.Fatal(err)
	}

	a, native := startDesktopApp(t, desktopShelfEntry{ID: "usb", Name: "USB drive", LibRoot: libRoot})

	if native.quits != 0 || len(native.messages) != 1 || !strings.Contains(native.messages[0].message, libRoot) {
		t.Fatalf("messages = %+v, quits = %d; want one warning naming %s", native.messages, native.quits, libRoot)
	}
	assertShelfOpen(t, a, "usb", false)
	details, err := a.GetShelfDetails("usb")
	if err != nil || !strings.Contains(details.OpenError, "the folder "+libRoot+" was not found") {
		t.Fatalf("open error = %+v, %v; want the missing folder's path", details, err)
	}
	if err := a.RetryShelf("usb"); err == nil {
		t.Fatal("RetryShelf succeeded without the folder")
	}
	assertNotExist(t, drive)

	if err := os.Rename(unplugged, drive); err != nil {
		t.Fatal(err)
	}
	if err := a.RetryShelf("usb"); err != nil {
		t.Fatalf("RetryShelf after the folder came back: %v", err)
	}
	assertShelfOpen(t, a, "usb", true)
	reopened := mustShelf(t, a, "usb")
	if err := reopened.WaitReady(t.Context()); err != nil {
		t.Fatal(err)
	}
	if _, err := reopened.GetBook(book.ID()); err != nil {
		t.Fatalf("the book is gone after the retry: %v", err)
	}
}

func TestStartupUnmountedDrive(t *testing.T) {
	mountPoint := filepath.Join(t.TempDir(), "mnt")
	source, err := shelf.NewShelf(&shelf.ShelfConf{LibRoot: mountPoint})
	if err != nil {
		t.Fatal(err)
	}
	if err := source.WaitReady(t.Context()); err != nil {
		t.Fatal(err)
	}
	book, err := source.NewBook(nil, "Kept")
	if err != nil {
		t.Fatal(err)
	}
	if err := source.Close(); err != nil {
		t.Fatal(err)
	}
	drive := mountPoint + "-drive"
	if err := os.Rename(mountPoint, drive); err != nil {
		t.Fatal(err)
	}
	if err := os.Mkdir(mountPoint, 0o755); err != nil {
		t.Fatal(err)
	}

	a, native := startDesktopApp(t, desktopShelfEntry{ID: "nas", Name: "NAS", LibRoot: mountPoint})

	if native.quits != 0 || len(native.messages) != 1 || !strings.Contains(native.messages[0].message, mountPoint) {
		t.Fatalf("messages = %+v, quits = %d; want one warning naming %s", native.messages, native.quits, mountPoint)
	}
	assertShelfOpen(t, a, "nas", false)
	details, err := a.GetShelfDetails("nas")
	if err != nil || !strings.Contains(details.OpenError, "the folder "+mountPoint+" has no “books” folder") {
		t.Fatalf("open error = %+v, %v; want the mount point's path", details, err)
	}
	if err := a.RetryShelf("nas"); err == nil {
		t.Fatal("RetryShelf succeeded on an empty mount point")
	}
	assertEmptyDir(t, mountPoint)

	if err := os.Remove(mountPoint); err != nil {
		t.Fatal(err)
	}
	if err := os.Rename(drive, mountPoint); err != nil {
		t.Fatal(err)
	}
	if err := a.RetryShelf("nas"); err != nil {
		t.Fatalf("RetryShelf after the drive came back: %v", err)
	}
	assertShelfOpen(t, a, "nas", true)
	reopened := mustShelf(t, a, "nas")
	if err := reopened.WaitReady(t.Context()); err != nil {
		t.Fatal(err)
	}
	if _, err := reopened.GetBook(book.ID()); err != nil {
		t.Fatalf("the book is gone after the retry: %v", err)
	}
}

func TestReadOnlyShelfWithoutBooks(t *testing.T) {
	libRoot := t.TempDir()
	a, native := startDesktopApp(t, desktopShelfEntry{ID: "archive", Name: "Archive", LibRoot: libRoot, ReadOnly: true})

	if len(native.messages) != 0 {
		t.Fatalf("messages = %+v; want none for a read-only shelf", native.messages)
	}
	assertShelfOpen(t, a, "archive", true)
	assertEmptyDir(t, libRoot)

	if err := a.ModifyShelf(ModifyShelfParams{ShelfID: "archive", Name: "Archive"}); err != nil {
		t.Fatalf("ModifyShelf to writable: %v", err)
	}
	assertShelfReadOnly(t, a, "archive", false)
	if _, err := os.Stat(filepath.Join(libRoot, "books")); err != nil {
		t.Fatalf("switching to writable did not create the shelf structure: %v", err)
	}
}

func TestFirstStartCreatesDefaultShelf(t *testing.T) {
	if runtime.GOOS != "linux" {
		t.Skip("startup isolation uses XDG_CONFIG_HOME")
	}
	t.Setenv("XDG_CONFIG_HOME", t.TempDir())
	native := &fakeNative{}
	a := NewDesktopApp(native)
	t.Cleanup(a.Shutdown)
	a.Startup(t.Context())
	a.DomReady(t.Context())

	if native.quits != 0 || len(native.messages) != 0 {
		t.Fatalf("messages = %+v, quits = %d; want a clean first start", native.messages, native.quits)
	}
	assertShelfOpen(t, a, desktopLegacyDefaultShelfID, true)
}

func TestAddShelfFolderHandling(t *testing.T) {
	a, _ := startDesktopApp(t)
	missing := filepath.Join(t.TempDir(), "typo", "shelf")

	for _, readOnly := range []bool{false, true} {
		err := a.AddShelf(AddShelfParams{Name: "Typo", LibRoot: missing, ReadOnly: readOnly})
		if err == nil || err.Error() != shelfFolderNotFoundCode {
			t.Fatalf("AddShelf(readOnly=%v) = %v, want %s", readOnly, err, shelfFolderNotFoundCode)
		}
	}
	assertNotExist(t, filepath.Dir(missing))
	if details, err := a.ListShelfDetails(); err != nil || len(details) != 0 {
		t.Fatalf("details = %+v, %v; want no shelf added", details, err)
	}

	empty := t.TempDir()
	if err := a.AddShelf(AddShelfParams{Name: "Empty", LibRoot: empty}); err != nil {
		t.Fatalf("AddShelf on an empty folder: %v", err)
	}
	if err := a.AddShelf(AddShelfParams{Name: "New", LibRoot: missing, CreateLibRoot: true}); err != nil {
		t.Fatalf("AddShelf creating its folder: %v", err)
	}
	for _, root := range []string{empty, missing} {
		if _, err := os.Stat(filepath.Join(root, "books")); err != nil {
			t.Errorf("no shelf structure in %s: %v", root, err)
		}
	}
}

func TestAddShelfListedFolder(t *testing.T) {
	root := t.TempDir()
	missing := filepath.Join(t.TempDir(), "unplugged")
	a, _ := startDesktopApp(t,
		desktopShelfEntry{ID: "novels", Name: "Novels", LibRoot: root},
		desktopShelfEntry{ID: "usb", Name: "USB", LibRoot: missing},
	)
	link := filepath.Join(t.TempDir(), "link")
	if err := os.Symlink(root, link); err != nil {
		t.Fatal(err)
	}

	for _, tt := range []struct{ name, dir, listedID string }{
		{"same path", root, "novels"},
		{"trailing slash", root + "/", "novels"},
		{"symlink", link, "novels"},
		{"shelf that is not open", missing + "/", "usb"},
	} {
		t.Run(tt.name, func(t *testing.T) {
			before := readShelvesFile(t, a)
			start := time.Now()
			err := a.AddShelf(AddShelfParams{Name: "Again", LibRoot: tt.dir})
			if want := shelfFolderListedCode + ":" + tt.listedID; err == nil || err.Error() != want {
				t.Fatalf("AddShelf = %v, want %s", err, want)
			}
			if took := time.Since(start); took > time.Second {
				t.Errorf("AddShelf took %v, want under 1s", took)
			}
			assertShelfNotAdded(t, a, "again", before)
		})
	}
	assertNotExist(t, missing)
}

func TestAddShelfLockedFolder(t *testing.T) {
	a, _ := startDesktopApp(t)
	root := t.TempDir()
	holder, err := shelf.NewShelf(&shelf.ShelfConf{LibRoot: root})
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { _ = holder.Close() })

	before := readShelvesFile(t, a)
	err = a.AddShelf(AddShelfParams{Name: "Held", LibRoot: root})
	if err == nil || err.Error() != shelfFolderLockedCode {
		t.Fatalf("AddShelf = %v, want %s", err, shelfFolderLockedCode)
	}
	assertShelfNotAdded(t, a, "held", before)

	if err := a.AddShelf(AddShelfParams{Name: "Held", LibRoot: root, ReadOnly: true}); err != nil {
		t.Fatalf("AddShelf as read-only: %v", err)
	}
}

func readShelvesFile(t *testing.T, a *DesktopApp) string {
	t.Helper()
	data, err := os.ReadFile(a.shelvesConfigPath)
	if err != nil {
		t.Fatal(err)
	}
	return string(data)
}

func assertShelfNotAdded(t *testing.T, a *DesktopApp, shelfID, shelvesFile string) {
	t.Helper()
	if _, open := a.app.ShelfManager().GetShelf(shelfID); open {
		t.Errorf("shelf %q is open after a refused add", shelfID)
	}
	if after := readShelvesFile(t, a); after != shelvesFile {
		t.Errorf("shelves.json changed:\n%s\nwant:\n%s", after, shelvesFile)
	}
}

func TestModifyShelfMissingFolder(t *testing.T) {
	a, _ := startDesktopApp(t)
	libRoot := filepath.Join(t.TempDir(), "shelf")
	if err := a.AddShelf(AddShelfParams{Name: "Gone", LibRoot: libRoot, CreateLibRoot: true}); err != nil {
		t.Fatal(err)
	}
	if err := os.Rename(libRoot, libRoot+"-moved"); err != nil {
		t.Fatal(err)
	}
	if err := a.ModifyShelf(ModifyShelfParams{ShelfID: "gone", Name: "Gone", ReadOnly: true}); err == nil {
		t.Fatal("ModifyShelf reopened a shelf without its folder")
	}
	assertNotExist(t, libRoot)
}

func assertNotExist(t *testing.T, path string) {
	t.Helper()
	if _, err := os.Lstat(path); !os.IsNotExist(err) {
		t.Fatalf("%s exists or cannot be checked: %v", path, err)
	}
}

func TestStartupWithNoOpenShelf(t *testing.T) {
	bad, _ := unopenableShelf(t)
	a, native := startDesktopApp(t, bad)

	if native.quits != 0 {
		t.Fatal("the app quit although only its shelf failed")
	}
	if err := a.AddShelf(AddShelfParams{Name: "New", LibRoot: t.TempDir()}); err != nil {
		t.Fatalf("AddShelf: %v", err)
	}
	if err := a.RemoveShelf("usb"); err != nil {
		t.Fatalf("RemoveShelf: %v", err)
	}
	details, err := a.ListShelfDetails()
	if err != nil || len(details) != 1 || details[0].ID != "new" || details[0].OpenError != "" {
		t.Fatalf("details = %+v, %v; want only the new shelf", details, err)
	}
}

func TestStartupSharesOneLockWait(t *testing.T) {
	var entries []desktopShelfEntry
	var holders []*shelf.Shelf
	for _, id := range []string{"a", "b", "c"} {
		dir := t.TempDir()
		holder, err := shelf.NewShelf(&shelf.ShelfConf{LibRoot: dir})
		if err != nil {
			t.Fatal(err)
		}
		t.Cleanup(func() { holder.Close() })
		holders = append(holders, holder)
		entries = append(entries, desktopShelfEntry{ID: id, Name: id, LibRoot: dir})
	}

	started := time.Now()
	a, _ := startDesktopApp(t, entries...)
	if took := time.Since(started); took > 2*localLockWait {
		t.Fatalf("startup took %v with three locked shelves, want about %v", took, localLockWait)
	}
	assertShelfOpen(t, a, "c", false)
	details, err := a.GetShelfDetails("a")
	if err != nil || !strings.HasPrefix(details.OpenError, "the shelf is already open") {
		t.Fatalf("open error = %+v, %v; want the lock holder first", details, err)
	}

	if err := holders[0].Close(); err != nil {
		t.Fatal(err)
	}
	if err := a.RetryShelf("a"); err != nil {
		t.Fatalf("RetryShelf after the lock was released: %v", err)
	}
	assertShelfOpen(t, a, "a", true)
}

func TestSaveShelvesReplacesFile(t *testing.T) {
	dir := t.TempDir()
	configPath := filepath.Join(dir, "shelves.json")
	if err := saveDesktopShelves(configPath, defaultDesktopShelvesConfig(dir)); err != nil {
		t.Fatal(err)
	}
	reader, err := os.Open(configPath)
	if err != nil {
		t.Fatal(err)
	}
	defer reader.Close()
	if err := saveDesktopShelves(configPath, &desktopShelvesConfig{}); err != nil {
		t.Fatal(err)
	}
	before, err := io.ReadAll(reader)
	if err != nil || !strings.Contains(string(before), desktopLegacyDefaultShelfID) {
		t.Fatalf("the save rewrote the open file in place: %q, %v", before, err)
	}
	if entries, _ := os.ReadDir(dir); len(entries) != 1 {
		t.Fatalf("files beside shelves.json = %v, want none", entries)
	}
}

func TestBookFileFilters(t *testing.T) {
	filters := bookFileFilters(nativetext.Text{})
	if len(filters) != 1 {
		t.Fatalf("expected exactly one file filter, got %d", len(filters))
	}

	filter := filters[0]
	const want = "*.txt;*.md;*.epub;*.cbz;*.pdf;*.fb2;*.zip;*.fbz;*.mobi;*.prc;*.azw;*.azw3;*.azw4;*.kfx;*.kepub;*.cbr;*.cb7;*.cbt;*.djvu;*.docx"
	if filter.pattern != want {
		t.Fatalf("filter pattern = %q, want %q", filter.pattern, want)
	}
}

func TestSaveFileFiltersFollowExtension(t *testing.T) {
	if got := saveFileFilters(nativetext.Text{}, "Paper.PDF"); len(got) != 1 || got[0].pattern != "*.pdf" {
		t.Fatalf("filters for a pdf = %+v, want *.pdf", got)
	}
	if got := saveFileFilters(nativetext.Text{}, "Notes.txt"); len(got) != 1 || got[0].pattern != "*.txt" {
		t.Fatalf("filters for a txt = %+v, want *.txt", got)
	}
}

func TestNormalizeSelectedLocalPaths(t *testing.T) {
	paths := normalizeSelectedLocalPaths([]string{"", "  ", " /tmp/book-1.txt ", "/tmp/book-2.txt"})
	if len(paths) != 2 {
		t.Fatalf("expected two valid paths, got %d", len(paths))
	}
	if paths[0] != "/tmp/book-1.txt" {
		t.Fatalf("unexpected first path: %q", paths[0])
	}
	if paths[1] != "/tmp/book-2.txt" {
		t.Fatalf("unexpected second path: %q", paths[1])
	}
}

func TestNormalizeFolderParts(t *testing.T) {
	parts := normalizeFolderParts([]string{"", "  ", " fiction ", " sci-fi "})
	if len(parts) != 2 {
		t.Fatalf("expected two valid folder parts, got %d", len(parts))
	}
	if parts[0] != "fiction" {
		t.Fatalf("unexpected first part: %q", parts[0])
	}
	if parts[1] != "sci-fi" {
		t.Fatalf("unexpected second part: %q", parts[1])
	}
}

func startedDesktopAppWithShelf(t *testing.T, shelfID string) *DesktopApp {
	t.Helper()
	return startedDesktopAppWithShelves(t, shelfID)
}

func startedDesktopAppWithShelves(t *testing.T, shelfIDs ...string) *DesktopApp {
	t.Helper()

	confs := make([]*shelf.ShelfConfWithID, 0, len(shelfIDs))
	for _, id := range shelfIDs {
		confs = append(confs, &shelf.ShelfConfWithID{ID: id, LibRoot: t.TempDir()})
	}
	return startedDesktopAppWithConfs(t, confs)
}

func startedDesktopAppWithConfs(t *testing.T, confs []*shelf.ShelfConfWithID) *DesktopApp {
	t.Helper()

	serverApp, err := server.NewApp(&server.AppConf{
		Shelves:   confs,
		StorePath: t.TempDir(),
		Security:  &server.SecurityConf{Mode: server.SecurityModeNone},
	})
	if err != nil {
		t.Fatalf("NewApp: %v", err)
	}
	t.Cleanup(func() {
		if err := serverApp.Close(); err != nil {
			t.Fatalf("Close app: %v", err)
		}
	})

	if err := serverApp.Start(); err != nil {
		t.Fatalf("Start app: %v", err)
	}
	for _, shelfData := range serverApp.ShelfManager().GetAllShelves() {
		if err := shelfData.WaitReady(t.Context()); err != nil {
			t.Fatalf("WaitReady for shelf %s: %v", shelfData.ID, err)
		}
	}

	return &DesktopApp{app: serverApp}
}

func TestImportLocalPathReturnsBookID(t *testing.T) {
	const shelfID = "default_shelf"
	desktopApp := startedDesktopAppWithShelf(t, shelfID)

	srcPath := filepath.Join(t.TempDir(), "example-book.txt")
	if err := os.WriteFile(srcPath, []byte("Chapter one\n\nHello world.\n"), 0o600); err != nil {
		t.Fatalf("write source book: %v", err)
	}

	result, err := desktopApp.ImportBookFromLocalPath(shelfID, srcPath, nil, "")
	if err != nil {
		t.Fatalf("ImportBookFromLocalPath returned error: %v", err)
	}
	if result.Path != srcPath {
		t.Fatalf("result path = %q, want %q", result.Path, srcPath)
	}
	if result.ID == "" {
		t.Fatalf("expected a book ID on success, got empty (error=%q)", result.Error)
	}
	if result.Error != "" {
		t.Fatalf("expected no error on success, got %q", result.Error)
	}
}

func TestImportLocalPathReportsFailure(t *testing.T) {
	const shelfID = "default_shelf"
	desktopApp := startedDesktopAppWithShelf(t, shelfID)

	missingPath := filepath.Join(t.TempDir(), "does-not-exist.txt")
	result, err := desktopApp.ImportBookFromLocalPath(shelfID, missingPath, nil, "")
	if err != nil {
		t.Fatalf("ImportBookFromLocalPath returned a Go error for a bad path: %v", err)
	}
	if result.Path != missingPath {
		t.Fatalf("result path = %q, want %q", result.Path, missingPath)
	}
	if result.ID != "" {
		t.Fatalf("expected no book ID on failure, got %q", result.ID)
	}
	if result.Error == "" {
		t.Fatal("expected an error message on failure, got empty")
	}
}

func TestImportLocalPathFailureCodes(t *testing.T) {
	const shelfID = "default_shelf"
	desktopApp := startedDesktopAppWithShelf(t, shelfID)
	for name, code := range map[string]string{
		"broken.epub": "IMPORT_FILE_DAMAGED",
		"book.zip":    "IMPORT_UNSUPPORTED_TYPE",
	} {
		path := filepath.Join(t.TempDir(), name)
		if err := os.WriteFile(path, []byte("not a book"), 0o600); err != nil {
			t.Fatal(err)
		}
		result, err := desktopApp.ImportBookFromLocalPath(shelfID, path, nil, "")
		if err != nil || result.Code != code {
			t.Errorf("%s: result = %+v, err = %v, want code %s", name, result, err, code)
		}
	}
}

func TestSaveAndLoadDesktopShelves(t *testing.T) {
	configPath := filepath.Join(t.TempDir(), "shelves.json")

	conf, err := loadDesktopShelves(configPath)
	if err != nil {
		t.Fatalf("loadDesktopShelves on missing file: %v", err)
	}
	if len(conf.Shelves) != 0 {
		t.Fatalf("expected empty shelves, got %d", len(conf.Shelves))
	}

	conf.Shelves = []desktopShelfEntry{
		{ID: "my-books", Name: "My Books", LibRoot: "/home/user/books", ScanInterval: "10m"},
		{ID: "work", Name: "Work", LibRoot: "/home/user/work"},
	}
	if err := saveDesktopShelves(configPath, conf); err != nil {
		t.Fatalf("saveDesktopShelves: %v", err)
	}

	loaded, err := loadDesktopShelves(configPath)
	if err != nil {
		t.Fatalf("loadDesktopShelves after save: %v", err)
	}
	if len(loaded.Shelves) != 2 {
		t.Fatalf("expected 2 shelves, got %d", len(loaded.Shelves))
	}
	if loaded.Shelves[0].ID != "my-books" || loaded.Shelves[0].Name != "My Books" || loaded.Shelves[0].LibRoot != "/home/user/books" || loaded.Shelves[0].ScanInterval != "10m" {
		t.Fatalf("unexpected first shelf: %+v", loaded.Shelves[0])
	}
	if loaded.Shelves[1].ID != "work" {
		t.Fatalf("unexpected second shelf ID: %q", loaded.Shelves[1].ID)
	}

	info, err := os.Stat(configPath)
	if err != nil {
		t.Fatalf("stat config file: %v", err)
	}
	if perm := info.Mode().Perm(); perm != 0o600 {
		t.Fatalf("config file permissions = %o, want 0600", perm)
	}
}

func TestShelfEntryIncludesScanInterval(t *testing.T) {
	entry := desktopShelfEntry{
		ID:           "network-books",
		Name:         "Network Books",
		LibRoot:      "/mnt/books",
		ScanInterval: "10m",
	}

	conf := toShelfConfWithID(entry)
	if conf.ScanInterval != "10m" {
		t.Fatalf("scan interval = %q, want %q", conf.ScanInterval, "10m")
	}
}

func TestDesktopShelfEntryIncludesReadOnly(t *testing.T) {
	entry := desktopShelfEntry{
		ID:       "archive",
		Name:     "Archive",
		LibRoot:  "/mnt/archive",
		ReadOnly: true,
	}

	conf := toShelfConfWithID(entry)
	if !conf.ReadOnly {
		t.Fatal("read_only was not carried into the shelf configuration")
	}
}

func TestModifyShelfTogglesReadOnlyBothWays(t *testing.T) {
	const shelfID = "archive"
	tempDir := t.TempDir()
	configPath := filepath.Join(tempDir, "shelves.json")
	libRoot := filepath.Join(tempDir, "archive-shelf")
	if err := os.MkdirAll(libRoot, 0o755); err != nil {
		t.Fatalf("MkdirAll(libRoot): %v", err)
	}

	serverApp, err := server.NewApp(&server.AppConf{
		StorePath: filepath.Join(tempDir, "store"),
		Security:  &server.SecurityConf{Mode: server.SecurityModeNone},
	})
	if err != nil {
		t.Fatalf("NewApp: %v", err)
	}
	t.Cleanup(func() { serverApp.Close() })

	desktopApp := &DesktopApp{app: serverApp, shelvesConfigPath: configPath}
	if err := desktopApp.AddShelf(AddShelfParams{Name: "Archive", LibRoot: libRoot}); err != nil {
		t.Fatalf("AddShelf: %v", err)
	}

	if err := desktopApp.ModifyShelf(ModifyShelfParams{ShelfID: shelfID, Name: "Archive", ReadOnly: true}); err != nil {
		t.Fatalf("ModifyShelf to read-only: %v", err)
	}
	assertShelfReadOnly(t, desktopApp, shelfID, true)

	details, err := desktopApp.GetShelfDetails(shelfID)
	if err != nil {
		t.Fatalf("GetShelfDetails: %v", err)
	}
	if !details.ReadOnly {
		t.Fatal("GetShelfDetails reported read_only = false for a read-only shelf")
	}

	if err := desktopApp.ModifyShelf(ModifyShelfParams{ShelfID: shelfID, Name: "Archive"}); err != nil {
		t.Fatalf("ModifyShelf back to writable: %v", err)
	}
	assertShelfReadOnly(t, desktopApp, shelfID, false)

	details, err = desktopApp.GetShelfDetails(shelfID)
	if err != nil {
		t.Fatalf("GetShelfDetails after turning read_only off: %v", err)
	}
	if details.ReadOnly {
		t.Fatal("GetShelfDetails still reported read_only = true after it was turned off")
	}
}

func TestBusyShelfIsLeftUnchanged(t *testing.T) {
	const shelfID = "archive"
	tempDir := t.TempDir()
	serverApp, err := server.NewApp(&server.AppConf{
		StorePath: filepath.Join(tempDir, "store"),
		Security:  &server.SecurityConf{Mode: server.SecurityModeNone},
	})
	if err != nil {
		t.Fatalf("NewApp: %v", err)
	}
	t.Cleanup(func() { serverApp.Close() })
	a := &DesktopApp{app: serverApp, shelvesConfigPath: filepath.Join(tempDir, "shelves.json")}
	if err := a.AddShelf(AddShelfParams{Name: "Archive", LibRoot: t.TempDir()}); err != nil {
		t.Fatalf("AddShelf: %v", err)
	}

	lease, err := serverApp.ShelfManager().Acquire(shelfID)
	if err != nil {
		t.Fatal(err)
	}
	serverApp.ShelfManager().DrainTimeout = time.Millisecond
	if err := a.ModifyShelf(ModifyShelfParams{ShelfID: shelfID, Name: "Changed", ReadOnly: true}); err == nil || err.Error() != shelfBusyCode {
		t.Fatalf("ModifyShelf = %v, want %s", err, shelfBusyCode)
	}
	if err := a.RemoveShelf(shelfID); err == nil || err.Error() != shelfBusyCode {
		t.Fatalf("RemoveShelf = %v, want %s", err, shelfBusyCode)
	}
	details, err := a.GetShelfDetails(shelfID)
	if err != nil {
		t.Fatalf("GetShelfDetails: %v", err)
	}
	if details.Name != "Archive" || details.ReadOnly || details.OpenError != "" {
		t.Fatalf("details after the refusals = %+v, want the shelf unchanged and open", details)
	}

	lease.Release()
	if err := a.RemoveShelf(shelfID); err != nil {
		t.Fatalf("RemoveShelf once the shelf is free: %v", err)
	}
}

func TestAddShelfReadOnlyWritesNothing(t *testing.T) {
	tempDir := t.TempDir()
	configPath := filepath.Join(tempDir, "shelves.json")
	libRoot := filepath.Join(tempDir, "archive-shelf")
	if err := os.MkdirAll(libRoot, 0o755); err != nil {
		t.Fatalf("MkdirAll(libRoot): %v", err)
	}

	serverApp, err := server.NewApp(&server.AppConf{
		StorePath: filepath.Join(tempDir, "store"),
		Security:  &server.SecurityConf{Mode: server.SecurityModeNone},
	})
	if err != nil {
		t.Fatalf("NewApp: %v", err)
	}
	t.Cleanup(func() { serverApp.Close() })

	desktopApp := &DesktopApp{app: serverApp, shelvesConfigPath: configPath}
	if err := desktopApp.AddShelf(AddShelfParams{Name: "Archive", LibRoot: libRoot, ReadOnly: true}); err != nil {
		t.Fatalf("AddShelf read-only: %v", err)
	}
	assertShelfReadOnly(t, desktopApp, "archive", true)

	entries, err := os.ReadDir(libRoot)
	if err != nil {
		t.Fatalf("ReadDir(libRoot): %v", err)
	}
	if len(entries) != 0 {
		names := make([]string, 0, len(entries))
		for _, entry := range entries {
			names = append(names, entry.Name())
		}
		t.Fatalf("a read-only shelf wrote into lib_root: %v", names)
	}

	conf, err := loadDesktopShelves(configPath)
	if err != nil {
		t.Fatalf("loadDesktopShelves: %v", err)
	}
	if len(conf.Shelves) != 1 || !conf.Shelves[0].ReadOnly {
		t.Fatalf("read_only was not persisted: %+v", conf.Shelves)
	}
}

func TestAddAndModifyShelfBookCheckInterval(t *testing.T) {
	const shelfID = "archive"
	tempDir := t.TempDir()
	configPath := filepath.Join(tempDir, "shelves.json")
	libRoot := filepath.Join(tempDir, "archive-shelf")
	if err := os.MkdirAll(libRoot, 0o755); err != nil {
		t.Fatalf("MkdirAll(libRoot): %v", err)
	}

	serverApp, err := server.NewApp(&server.AppConf{
		StorePath: filepath.Join(tempDir, "store"),
		Security:  &server.SecurityConf{Mode: server.SecurityModeNone},
	})
	if err != nil {
		t.Fatalf("NewApp: %v", err)
	}
	t.Cleanup(func() { serverApp.Close() })

	desktopApp := &DesktopApp{app: serverApp, shelvesConfigPath: configPath}
	if err := desktopApp.AddShelf(AddShelfParams{Name: "Archive", LibRoot: libRoot, ScanInterval: "10m", BookCheckInterval: "5m"}); err != nil {
		t.Fatalf("AddShelf: %v", err)
	}

	details, err := desktopApp.GetShelfDetails(shelfID)
	if err != nil {
		t.Fatalf("GetShelfDetails: %v", err)
	}
	if details.BookCheckInterval != "5m" {
		t.Fatalf("GetShelfDetails book_check_interval = %q, want %q", details.BookCheckInterval, "5m")
	}

	conf, err := loadDesktopShelves(configPath)
	if err != nil {
		t.Fatalf("loadDesktopShelves: %v", err)
	}
	if len(conf.Shelves) != 1 || conf.Shelves[0].BookCheckInterval != "5m" {
		t.Fatalf("book_check_interval was not persisted: %+v", conf.Shelves)
	}
	if got := toShelfConfWithID(conf.Shelves[0]).BookCheckInterval; got != "5m" {
		t.Fatalf("toShelfConfWithID book_check_interval = %q, want %q", got, "5m")
	}

	if err := desktopApp.ModifyShelf(ModifyShelfParams{ShelfID: shelfID, Name: "Archive", ScanInterval: "10m"}); err != nil {
		t.Fatalf("ModifyShelf: %v", err)
	}
	details, err = desktopApp.GetShelfDetails(shelfID)
	if err != nil {
		t.Fatalf("GetShelfDetails after modify: %v", err)
	}
	if details.BookCheckInterval != "" {
		t.Fatalf("book_check_interval = %q after clearing, want empty", details.BookCheckInterval)
	}
}

func assertShelfReadOnly(t *testing.T, desktopApp *DesktopApp, shelfID string, want bool) {
	t.Helper()

	shelfData, ok := desktopApp.app.ShelfManager().GetShelf(shelfID)
	if !ok {
		t.Fatalf("GetShelf(%q) did not find the shelf", shelfID)
	}
	if err := shelfData.WaitReady(t.Context()); err != nil {
		t.Fatalf("WaitReady(%q): %v", shelfID, err)
	}
	if got := shelfData.ReadOnly(); got != want {
		t.Fatalf("shelf %q ReadOnly() = %v, want %v", shelfID, got, want)
	}
}

func TestNormalizeDesktopShelfDirectory(t *testing.T) {
	cases := []struct {
		input   string
		want    string
		wantErr bool
	}{
		{input: "  /home/user/books  ", want: "/home/user/books"},
		{input: "/abs/path", want: "/abs/path"},
		{input: "", wantErr: true},
		{input: "  ", wantErr: true},
		{input: "relative/path", wantErr: true},
	}
	for _, tc := range cases {
		got, err := normalizeDesktopShelfDirectory(tc.input)
		if tc.wantErr {
			if err == nil {
				t.Errorf("normalizeDesktopShelfDirectory(%q): want error, got nil", tc.input)
			}
			continue
		}
		if err != nil {
			t.Errorf("normalizeDesktopShelfDirectory(%q): unexpected error: %v", tc.input, err)
			continue
		}
		if got != tc.want {
			t.Errorf("normalizeDesktopShelfDirectory(%q) = %q, want %q", tc.input, got, tc.want)
		}
	}
}

func TestGenerateDesktopShelfID(t *testing.T) {
	cases := []struct {
		name        string
		existingIDs map[string]bool
		want        string
	}{
		{name: "My Books", existingIDs: map[string]bool{}, want: "my-books"},
		{name: "  Hello World  ", existingIDs: map[string]bool{}, want: "hello-world"},
		{name: "My Books", existingIDs: map[string]bool{"my-books": true}, want: "my-books-2"},
		{name: "My Books", existingIDs: map[string]bool{"my-books": true, "my-books-2": true}, want: "my-books-3"},
		{name: "!!!###", existingIDs: map[string]bool{}, want: "shelf"},
		{name: "shelf", existingIDs: map[string]bool{"shelf": true}, want: "shelf-2"},
	}
	for _, tc := range cases {
		got := generateDesktopShelfID(tc.name, tc.existingIDs)
		if got != tc.want {
			t.Errorf("generateDesktopShelfID(%q, %v) = %q, want %q", tc.name, tc.existingIDs, got, tc.want)
		}
	}
}

func TestAddShelfFailedRegistration(t *testing.T) {
	tempDir := t.TempDir()
	configPath := filepath.Join(tempDir, "shelves.json")
	badShelfPath := filepath.Join(tempDir, "not-a-directory")
	if err := os.WriteFile(badShelfPath, []byte("not a shelf directory"), 0o600); err != nil {
		t.Fatalf("write bad shelf path: %v", err)
	}

	serverApp, err := server.NewApp(&server.AppConf{
		StorePath: filepath.Join(tempDir, "store"),
		Security:  &server.SecurityConf{Mode: server.SecurityModeNone},
	})
	if err != nil {
		t.Fatalf("NewApp: %v", err)
	}
	defer serverApp.Close()

	desktopApp := &DesktopApp{app: serverApp, shelvesConfigPath: configPath}
	if err := desktopApp.AddShelf(AddShelfParams{Name: "Broken Shelf", LibRoot: badShelfPath, ScanInterval: "10m"}); err == nil {
		t.Fatal("AddShelf with regular file path: want error, got nil")
	}

	conf, err := loadDesktopShelves(configPath)
	if err != nil {
		t.Fatalf("loadDesktopShelves: %v", err)
	}
	if len(conf.Shelves) != 0 {
		t.Fatalf("expected failed shelf registration not to be persisted, got %+v", conf.Shelves)
	}
}

func TestDesktopShelvesLegacyMigration(t *testing.T) {
	dataRoot := t.TempDir()
	configPath := filepath.Join(dataRoot, "shelves.json")

	conf, err := loadOrMigrateDesktopShelves(configPath, dataRoot)
	if err != nil {
		t.Fatalf("loadOrMigrateDesktopShelves: %v", err)
	}
	if len(conf.Shelves) != 1 {
		t.Fatalf("expected one migrated legacy shelf, got %d", len(conf.Shelves))
	}

	entry := conf.Shelves[0]
	if entry.ID != desktopLegacyDefaultShelfID {
		t.Fatalf("legacy shelf ID = %q, want %q", entry.ID, desktopLegacyDefaultShelfID)
	}
	if entry.Name != desktopLegacyDefaultShelfName {
		t.Fatalf("legacy shelf name = %q, want %q", entry.Name, desktopLegacyDefaultShelfName)
	}
	wantLibRoot := filepath.Join(dataRoot, desktopLegacyShelfDirName)
	if entry.LibRoot != wantLibRoot {
		t.Fatalf("legacy shelf lib root = %q, want %q", entry.LibRoot, wantLibRoot)
	}

	loaded, err := loadDesktopShelves(configPath)
	if err != nil {
		t.Fatalf("load migrated shelves config: %v", err)
	}
	if len(loaded.Shelves) != 1 || loaded.Shelves[0] != entry {
		t.Fatalf("persisted migrated config = %+v, want %+v", loaded.Shelves, conf.Shelves)
	}
}

func TestResolveDesktopFolderPath(t *testing.T) {
	libRoot := filepath.Join(t.TempDir(), "shelf")

	path, err := resolveDesktopFolderPath(libRoot, []string{"fiction", "sci-fi"})
	if err != nil {
		t.Fatalf("resolveDesktopFolderPath returned error: %v", err)
	}
	wantPath := filepath.Join(libRoot, "books", "fiction", "sci-fi")
	if path != wantPath {
		t.Fatalf("resolved path = %q, want %q", path, wantPath)
	}

	rootPath, err := resolveDesktopFolderPath(libRoot, nil)
	if err != nil {
		t.Fatalf("resolve root folder directory returned error: %v", err)
	}
	wantRootPath := filepath.Join(libRoot, "books")
	if rootPath != wantRootPath {
		t.Fatalf("resolved root path = %q, want %q", rootPath, wantRootPath)
	}
}

func TestFolderPathRejectsTraversal(t *testing.T) {
	libRoot := filepath.Join(t.TempDir(), "shelf")

	for _, parts := range [][]string{
		{"..", "outside"},
		{"fiction", "..", "..", "outside"},
	} {
		if _, err := resolveDesktopFolderPath(libRoot, parts); err == nil {
			t.Fatalf("expected traversal folder path %v to fail, got nil", parts)
		}
	}
}

func TestOpenFolderDirectoryOpensFinder(t *testing.T) {
	tempDir := t.TempDir()
	libRoot := filepath.Join(tempDir, "library")
	folderDir := filepath.Join(libRoot, "books", "fiction", "sci-fi")
	if err := os.MkdirAll(folderDir, 0o755); err != nil {
		t.Fatalf("create folder dir: %v", err)
	}

	configPath := filepath.Join(tempDir, "shelves.json")
	conf := &desktopShelvesConfig{
		Shelves: []desktopShelfEntry{
			{ID: "shelf-1", Name: "Shelf", LibRoot: libRoot},
		},
	}
	if err := saveDesktopShelves(configPath, conf); err != nil {
		t.Fatalf("saveDesktopShelves: %v", err)
	}

	app := &DesktopApp{shelvesConfigPath: configPath}
	var openedPath string
	originalOpenFinder := openFinder
	openFinder = func(path string) error {
		openedPath = path
		return nil
	}
	t.Cleanup(func() {
		openFinder = originalOpenFinder
	})

	if err := app.OpenFolderDirectory(" shelf-1 ", []string{" fiction ", "sci-fi "}); err != nil {
		t.Fatalf("OpenFolderDirectory returned error: %v", err)
	}
	if openedPath != folderDir {
		t.Fatalf("openFinder path = %q, want %q", openedPath, folderDir)
	}
}

func TestOpenShelfInFinderOpensLibRoot(t *testing.T) {
	tempDir := t.TempDir()
	libRoot := filepath.Join(tempDir, "library")
	if err := os.MkdirAll(libRoot, 0o755); err != nil {
		t.Fatalf("create lib root: %v", err)
	}

	configPath := filepath.Join(tempDir, "shelves.json")
	conf := &desktopShelvesConfig{
		Shelves: []desktopShelfEntry{{ID: "shelf-1", Name: "Shelf", LibRoot: libRoot}},
	}
	if err := saveDesktopShelves(configPath, conf); err != nil {
		t.Fatalf("saveDesktopShelves: %v", err)
	}

	app := &DesktopApp{shelvesConfigPath: configPath}
	var openedPath string
	originalOpenFinder := openFinder
	openFinder = func(path string) error {
		openedPath = path
		return nil
	}
	t.Cleanup(func() {
		openFinder = originalOpenFinder
	})

	if err := app.OpenShelfInFinder(" shelf-1 "); err != nil {
		t.Fatalf("OpenShelfInFinder returned error: %v", err)
	}
	if openedPath != libRoot {
		t.Fatalf("openFinder path = %q, want %q", openedPath, libRoot)
	}
}

func TestOpenShelfInFinderRejectsUnknownShelf(t *testing.T) {
	configPath := filepath.Join(t.TempDir(), "shelves.json")
	if err := saveDesktopShelves(configPath, &desktopShelvesConfig{}); err != nil {
		t.Fatalf("saveDesktopShelves: %v", err)
	}

	app := &DesktopApp{shelvesConfigPath: configPath}
	if err := app.OpenShelfInFinder("missing"); err == nil {
		t.Fatal("OpenShelfInFinder for unknown shelf: want error, got nil")
	}
}

func TestPreviewShelfID(t *testing.T) {
	configPath := filepath.Join(t.TempDir(), "shelves.json")
	conf := &desktopShelvesConfig{
		Shelves: []desktopShelfEntry{{ID: "shelf", Name: "小說", LibRoot: filepath.Join(t.TempDir(), "novels")}},
	}
	if err := saveDesktopShelves(configPath, conf); err != nil {
		t.Fatalf("saveDesktopShelves: %v", err)
	}

	shelvesDir := filepath.Join(filepath.Dir(configPath), "shelves")

	app := &DesktopApp{shelvesConfigPath: configPath}
	cases := []struct {
		name string
		want ShelfIDPreview
	}{
		{name: "", want: ShelfIDPreview{}},
		{name: "   ", want: ShelfIDPreview{}},
		{name: "My Books", want: ShelfIDPreview{ID: "my-books", DefaultPath: filepath.Join(shelvesDir, "my-books")}},

		{name: "漫畫", want: ShelfIDPreview{ID: "shelf-2", DefaultPath: filepath.Join(shelvesDir, "shelf-2")}},
	}
	for _, tc := range cases {
		got, err := app.PreviewShelfID(tc.name)
		if err != nil {
			t.Fatalf("PreviewShelfID(%q) returned error: %v", tc.name, err)
		}
		if got != tc.want {
			t.Errorf("PreviewShelfID(%q) = %+v, want %+v", tc.name, got, tc.want)
		}
	}
}

func TestDefaultShelfDirAvoidsLegacyDir(t *testing.T) {
	dataRoot := t.TempDir()
	configPath := filepath.Join(dataRoot, "shelves.json")

	legacy := filepath.Join(dataRoot, desktopLegacyShelfDirName)
	if got := defaultDesktopShelfDir(configPath, "shelf"); got == legacy {
		t.Errorf("defaultDesktopShelfDir(%q) = %q, which is the legacy default shelf directory", "shelf", got)
	}
}

type deviceDocument struct {
	name     string
	fileName string
	newApp   func(path string) *DesktopApp
	read     func(*DesktopApp) (string, error)
	write    func(*DesktopApp) error
	want     string
}

func deviceDocuments() []deviceDocument {
	yesterday := time.Now().AddDate(0, 0, -1).Format(time.DateOnly)
	return []deviceDocument{
		{
			name:     "read history",
			fileName: "read_history.json",
			newApp:   func(path string) *DesktopApp { return &DesktopApp{readHistoryPath: path} },
			read:     (*DesktopApp).ReadReadHistory,
			write:    func(a *DesktopApp) error { return a.RecordReadHistory("main", "book-1") },
			want:     `{"version":1,"limit":100,"shelves":{"main":["book-1"]}}`,
		},
		{
			name:     "reading progress",
			fileName: "reading_progress.json",
			newApp:   func(path string) *DesktopApp { return &DesktopApp{readingProgressPath: path} },
			read:     (*DesktopApp).ReadReadingProgress,
			write: func(a *DesktopApp) error {
				return a.WriteReadingProgress(`{"version":1,"shelves":{"main":{"book-1":42}}}`)
			},
			want: `{"version":1,"shelves":{"main":{"book-1":42}}}`,
		},
		{
			name:     "reading stats",
			fileName: "reading_stats.json",
			newApp:   func(path string) *DesktopApp { return &DesktopApp{readingStatsPath: path} },
			read:     (*DesktopApp).ReadReadingStats,
			write:    func(a *DesktopApp) error { return a.AddReadingSeconds("main", yesterday, 45) },
			want:     `{"version":1,"shelves":{"main":{"` + yesterday + `":45}}}`,
		},
	}
}

func TestDeviceDocumentEmptyWhenUnwritten(t *testing.T) {
	for _, doc := range deviceDocuments() {
		t.Run(doc.name, func(t *testing.T) {
			app := doc.newApp(filepath.Join(t.TempDir(), doc.fileName))

			got, err := doc.read(app)
			if err != nil {
				t.Fatalf("read: %v", err)
			}
			if got != "" {
				t.Fatalf("read on a fresh profile = %q, want empty", got)
			}
		})
	}
}

func TestDeviceDocumentWriteAndReadRoundTrip(t *testing.T) {
	for _, doc := range deviceDocuments() {
		t.Run(doc.name, func(t *testing.T) {
			path := filepath.Join(t.TempDir(), doc.fileName)
			app := doc.newApp(path)

			if err := doc.write(app); err != nil {
				t.Fatalf("write: %v", err)
			}

			got, err := doc.read(app)
			if err != nil {
				t.Fatalf("read: %v", err)
			}
			if got != doc.want {
				t.Fatalf("read = %q, want %q", got, doc.want)
			}

			entries, err := os.ReadDir(filepath.Dir(path))
			if err != nil {
				t.Fatalf("ReadDir: %v", err)
			}
			for _, entry := range entries {
				if name := entry.Name(); name != filepath.Base(path) && name != filepath.Base(path)+".lock" {
					t.Fatalf("unexpected file left in the data directory: %s", name)
				}
			}
		})
	}
}

func TestReadingProgressRejectsInvalidWrite(t *testing.T) {
	app := &DesktopApp{readingProgressPath: filepath.Join(t.TempDir(), "reading_progress.json")}
	valid := `{"version":1,"shelves":{}}`
	if err := app.WriteReadingProgress(valid); err != nil {
		t.Fatalf("write: %v", err)
	}

	if err := app.WriteReadingProgress("not json"); err == nil {
		t.Fatal("write accepted a non-JSON document")
	}
	if err := app.WriteReadingProgress(`{"pad":"` + strings.Repeat("x", maxDeviceDocumentBytes) + `"}`); err == nil {
		t.Fatal("write accepted an oversized document")
	}

	got, err := app.ReadReadingProgress()
	if err != nil {
		t.Fatalf("read: %v", err)
	}
	if got != valid {
		t.Fatalf("stored document after rejected writes = %q, want %q", got, valid)
	}
}

func TestDeviceDocumentNeedsStoragePath(t *testing.T) {
	for _, doc := range deviceDocuments() {
		t.Run(doc.name, func(t *testing.T) {
			app := &DesktopApp{}

			if _, err := doc.read(app); err == nil {
				t.Fatal("read succeeded before startup configured a path")
			}
			if err := doc.write(app); err == nil {
				t.Fatal("write succeeded before startup configured a path")
			}
		})
	}
}

func TestDeviceDocumentsAreIndependent(t *testing.T) {
	dir := t.TempDir()
	app := &DesktopApp{
		readHistoryPath:     filepath.Join(dir, "read_history.json"),
		readingProgressPath: filepath.Join(dir, "reading_progress.json"),
		readingStatsPath:    filepath.Join(dir, "reading_stats.json"),
	}
	docs := deviceDocuments()
	for _, doc := range docs {
		if err := doc.write(app); err != nil {
			t.Fatalf("%s write: %v", doc.name, err)
		}
	}
	for _, doc := range docs {
		got, err := doc.read(app)
		if err != nil {
			t.Fatalf("%s read: %v", doc.name, err)
		}
		if got != doc.want {
			t.Fatalf("%s read = %q, want %q", doc.name, got, doc.want)
		}
	}
}
