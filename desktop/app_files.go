package main

import (
	"errors"
	"io"
	"os"
	"os/exec"
	"path/filepath"
	"runtime"
	"strconv"
	"strings"

	"github.com/voilelab/plainshelf/internal/fsutil"
	"github.com/voilelab/plainshelf/internal/nativetext"
	"github.com/voilelab/plainshelf/internal/util"
	"github.com/voilelab/plainshelf/server"
	"github.com/voilelab/plainshelf/shelf"
)

type DesktopImportBookResult struct {
	Path   string `json:"path"`
	ID     string `json:"id,omitempty"`
	Format string `json:"format,omitempty"`
	Error  string `json:"error,omitempty"`

	Code   string            `json:"code,omitempty"`
	Params map[string]string `json:"params,omitempty"`
}

func (a *DesktopApp) OpenBookFiles() ([]string, error) {
	text := a.text()
	paths, err := a.native.openFiles(text.Label("Select books to import"), bookFileFilters(text))
	if err != nil {
		return nil, util.Errorf("%w", err)
	}
	return normalizeSelectedLocalPaths(paths), nil
}

const bookNotDownloadedCode = "BOOK_NOT_DOWNLOADED"

func isSourceOffline(err error) bool {
	return errors.Is(err, fsutil.ErrSourceUnavailable)
}

func saveError(err error) error {
	if isSourceOffline(err) {
		return errors.New(bookNotDownloadedCode)
	}
	return util.Errorf("%w", err)
}

func (a *DesktopApp) SaveSourceDownload(shelfID, bookID, sourceID string) error {
	if a.app == nil {
		return util.NewError("desktop backend app instance is nil")
	}
	download, err := a.app.OpenSourceDownload(shelfID, bookID, sourceID)
	if err != nil {
		return saveError(err)
	}
	defer download.Close()
	return a.saveDownload(download.Name, download.Write)
}

func (a *DesktopApp) SaveBookPackage(shelfID, bookID string) error {
	if a.app == nil {
		return util.NewError("desktop backend app instance is nil")
	}
	download, err := a.app.OpenBookPackage(shelfID, bookID)
	if err != nil {
		return saveError(err)
	}
	defer download.Close()
	return a.saveDownload(download.Name, download.Write)
}

func (a *DesktopApp) saveDownload(name string, write func(io.Writer) error) error {
	text := a.text()
	savePath, err := a.native.saveFile(text.Label("Save book"), name, saveFileFilters(text, name))
	if err != nil {
		return util.Errorf("%w", err)
	}
	if savePath == "" {
		return nil
	}
	if err := writeDownloadFile(savePath, write); err != nil {
		return saveError(err)
	}
	return nil
}

func writeDownloadFile(savePath string, write func(io.Writer) error) error {
	tmp, err := os.CreateTemp(filepath.Dir(savePath), ".plainshelf-*.part")
	if err != nil {
		return util.Errorf("creating file: %w", err)
	}
	defer os.Remove(tmp.Name())
	defer tmp.Close()

	if err := write(tmp); err != nil {
		return util.Errorf("writing file: %w", err)
	}
	if err := tmp.Close(); err != nil {
		return util.Errorf("writing file: %w", err)
	}
	if err := os.Rename(tmp.Name(), savePath); err != nil {
		return util.Errorf("writing file: %w", err)
	}
	return nil
}

func bookFileFilters(text nativetext.Text) []fileFilter {
	return []fileFilter{{label: text.Label("Books"), pattern: "*" + strings.Join(server.ImportPickerExts(), ";*")}}
}

func saveFileFilters(text nativetext.Text, suggestedName string) []fileFilter {
	ext := strings.ToLower(filepath.Ext(suggestedName))
	pattern := "*" + ext
	label := text.Format("%s Files (%s)", strings.ToUpper(strings.TrimPrefix(ext, ".")), pattern)
	return []fileFilter{{label: label, pattern: pattern}}
}

func normalizeSelectedLocalPaths(paths []string) []string {
	localPaths := make([]string, 0, len(paths))
	for _, currentPath := range paths {
		trimmedPath := strings.TrimSpace(currentPath)
		if trimmedPath == "" {
			continue
		}
		localPaths = append(localPaths, trimmedPath)
	}
	return localPaths
}

func normalizeFolderParts(folderParts []string) shelf.FolderPath {
	normalizedParts := make(shelf.FolderPath, 0, len(folderParts))
	for _, part := range folderParts {
		trimmed := strings.TrimSpace(part)
		if trimmed == "" {
			continue
		}
		normalizedParts = append(normalizedParts, trimmed)
	}
	return normalizedParts
}

func (a *DesktopApp) ImportBookFromLocalPath(shelfID string, localPath string, folderParts []string, strategy string) (DesktopImportBookResult, error) {
	if a.app == nil {
		return DesktopImportBookResult{}, util.NewError("desktop backend app instance is nil")
	}

	result := DesktopImportBookResult{Path: localPath}
	book, err := a.app.ImportFromLocalPath(shelfID, localPath, normalizeFolderParts(folderParts), strategy)
	if err != nil {
		result.Error = err.Error()
		if failure, ok := server.ImportFailureOf(err); ok {
			result.Code, result.Params = failure.Code, failure.Params
		}
		return result, nil
	}
	result.ID = book.ID()
	result.Format = book.GetMeta().Format
	return result, nil
}

func (a *DesktopApp) OpenShelfDirectory() (string, error) {
	dir, err := a.native.openDirectory(a.text().Label("Select shelf directory"))
	if err != nil {
		return "", util.Errorf("%w", err)
	}
	return dir, nil
}

func (a *DesktopApp) shelfLibRoot(shelfID string) (string, error) {
	shelfID = strings.TrimSpace(shelfID)
	if shelfID == "" {
		return "", util.Errorf("shelf ID cannot be empty")
	}

	conf, err := loadDesktopShelves(a.shelvesConfigPath)
	if err != nil {
		return "", util.Errorf("loading shelf config: %w", err)
	}

	entry := conf.find(shelfID)
	switch {
	case entry == nil:
		return "", util.Errorf("shelf with ID %q not found", shelfID)
	case entry.Source != nil:
		return "", util.Errorf("shelf %q is read from %s and has no folder on this computer", shelfID, entry.Source.URL)
	}
	return entry.LibRoot, nil
}

func (a *DesktopApp) OpenShelfInFinder(shelfID string) error {
	libRoot, err := a.shelfLibRoot(shelfID)
	if err != nil {
		return util.Errorf("%w", err)
	}

	normalizedRoot, err := normalizeDesktopShelfDirectory(libRoot)
	if err != nil {
		return util.Errorf("%w", err)
	}

	info, err := os.Stat(normalizedRoot)
	if err != nil {
		return util.Errorf("shelf directory unavailable: %w", err)
	}
	if !info.IsDir() {
		return util.Errorf("shelf path is not a directory")
	}

	if err := openFinder(normalizedRoot); err != nil {
		return util.Errorf("%w", err)
	}

	return nil
}

func resolveDesktopFolderPath(libRoot string, folderParts []string) (string, error) {
	normalizedRoot, err := normalizeDesktopShelfDirectory(libRoot)
	if err != nil {
		return "", util.Errorf("%w", err)
	}

	booksRoot := filepath.Clean(filepath.Join(normalizedRoot, "books"))
	targetPathParts := append([]string{booksRoot}, folderParts...)
	targetDir := filepath.Clean(filepath.Join(targetPathParts...))

	relPath, err := filepath.Rel(booksRoot, targetDir)
	if err != nil {
		return "", util.Errorf("resolving folder directory: %w", err)
	}
	if !filepath.IsLocal(relPath) {
		return "", util.Errorf("invalid folder path")
	}

	return targetDir, nil
}

func (a *DesktopApp) OpenFolderDirectory(shelfID string, folderParts []string) error {
	libRoot, err := a.shelfLibRoot(shelfID)
	if err != nil {
		return util.Errorf("%w", err)
	}

	targetDir, err := resolveDesktopFolderPath(libRoot, normalizeFolderParts(folderParts))
	if err != nil {
		return util.Errorf("%w", err)
	}

	info, err := os.Stat(targetDir)
	if err != nil {
		return util.Errorf("folder directory unavailable: %w", err)
	}
	if !info.IsDir() {
		return util.Errorf("folder path is not a directory")
	}

	if err := openFinder(targetDir); err != nil {
		return util.Errorf("%w", err)
	}

	return nil
}

func (a *DesktopApp) resolveBookPackagePath(shelfID, bookID string) (string, error) {
	if a.app == nil {
		return "", util.NewError("desktop backend app instance is nil")
	}

	libRoot, err := a.shelfLibRoot(shelfID)
	if err != nil {
		return "", util.Errorf("%w", err)
	}

	relativeBookPath, err := a.app.GetBookFolderPath(shelfID, bookID)
	if err != nil {
		return "", util.Errorf("resolving book directory: %w", err)
	}

	normalizedRoot, err := normalizeDesktopShelfDirectory(libRoot)
	if err != nil {
		return "", util.Errorf("%w", err)
	}
	targetDir := filepath.Clean(filepath.Join(normalizedRoot, filepath.FromSlash(relativeBookPath)))

	relPath, err := filepath.Rel(normalizedRoot, targetDir)
	if err != nil {
		return "", util.Errorf("resolving book directory: %w", err)
	}
	if !filepath.IsLocal(relPath) {
		return "", util.Errorf("invalid book path")
	}

	info, err := os.Stat(targetDir)
	if err != nil {
		return "", util.Errorf("book directory unavailable: %w", err)
	}
	if !info.IsDir() {
		return "", util.Errorf("book path is not a directory")
	}

	return targetDir, nil
}

func (a *DesktopApp) OpenBookDirectory(shelfID, bookID string) error {
	targetDir, err := a.resolveBookPackagePath(shelfID, bookID)
	if err != nil {
		return err
	}

	if err := openFinder(targetDir); err != nil {
		return util.Errorf("%w", err)
	}

	return nil
}

func (a *DesktopApp) OpenReader(shelfID, bookID string, section int) error {
	targetDir, err := a.resolveBookPackagePath(shelfID, bookID)
	if err != nil {
		return err
	}

	launch, err := readerLaunchFor(runtime.GOOS, targetDir, shelfID, section)
	if err != nil {
		return err
	}
	return launch.run()
}

const readerExecutableName = "PlainShelfReader"

type readerLaunch struct {
	name   string
	args   []string
	detach bool
}

func (l readerLaunch) run() error {
	cmd := exec.Command(l.name, l.args...)
	if !l.detach {
		if err := cmd.Run(); err != nil {
			return util.Errorf("launching PlainShelfReader: %w", err)
		}
		return nil
	}
	if err := cmd.Start(); err != nil {
		return util.Errorf("launching PlainShelfReader: %w", err)
	}
	go func() { _ = cmd.Wait() }()
	return nil
}

// macOS LaunchServices open(1) needs -n to create a new reader process;
// otherwise it reactivates the existing app without applying new startup args.
func readerLaunchFor(goos, bookPath, shelfID string, section int) (readerLaunch, error) {
	args := readerArgs(bookPath, shelfID, section)
	override := strings.TrimSpace(os.Getenv("PLAINSHELF_READER_APP"))
	if goos == "darwin" {
		app := override
		if app == "" {
			app = readerExecutableName
		}
		return readerLaunch{name: "open", args: append([]string{"-n", "-a", app, "--args"}, args...)}, nil
	}

	exe := override
	if exe == "" {
		found, err := findReaderExecutable()
		if err != nil {
			return readerLaunch{}, err
		}
		exe = found
	}
	return readerLaunch{name: exe, args: args, detach: true}, nil
}

func readerArgs(bookPath, shelfID string, section int) []string {
	args := []string{"-book", bookPath}
	if shelfID = strings.TrimSpace(shelfID); shelfID != "" {
		args = append(args, "-shelf", shelfID)
	}
	if section >= 0 {
		args = append(args, "-section", strconv.Itoa(section))
	}
	return args
}

var desktopExecutable = os.Executable

func findReaderExecutable() (string, error) {
	if self, err := desktopExecutable(); err == nil {
		if sibling, err := exec.LookPath(filepath.Join(filepath.Dir(self), readerExecutableName)); err == nil {
			return sibling, nil
		}
	}
	path, err := exec.LookPath(readerExecutableName)
	if err != nil {
		return "", util.Errorf("PlainShelfReader is neither next to the desktop app nor on PATH: %w", err)
	}
	return path, nil
}
