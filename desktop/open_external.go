package main

import (
	"errors"
	"io/fs"
	"log"
	"os"
	"path/filepath"
	"strings"
	"time"

	"github.com/voilelab/plainshelf/internal/util"
)

const openedCopyMaxAge = 7 * 24 * time.Hour

const (
	ExternalOpenNoApp           = "NO_APP"
	ExternalOpenLaunchFailed    = "LAUNCH_FAILED"
	ExternalOpenNeedsConnection = "NEEDS_CONNECTION"
)

type ExternalOpenResult struct {
	Code         string `json:"code,omitempty"`
	ReadOnlyCopy bool   `json:"read_only_copy,omitzero"`
}

var errNoDefaultApp = errors.New("no program is set to open this kind of file")

var openWithDefaultApp = launchDefaultApp

func defaultOpenedCopiesDir() string {
	cacheDir, err := os.UserCacheDir()
	if err != nil {
		log.Println("files cannot be opened in other programs:", err)
		return ""
	}
	return filepath.Join(cacheDir, "PlainShelf", "opened")
}

func (a *DesktopApp) OpenSourceExternally(shelfID, bookID, sourceID string) (ExternalOpenResult, error) {
	if a.app == nil {
		return ExternalOpenResult{}, util.NewError("desktop backend app instance is nil")
	}
	relPath, editable, err := a.app.EditableOriginalPath(shelfID, bookID, sourceID)
	if isSourceOffline(err) {
		return ExternalOpenResult{Code: ExternalOpenNeedsConnection}, nil
	}
	if err != nil {
		return ExternalOpenResult{}, util.Errorf("%w", err)
	}
	if editable {
		originalPath, err := a.shelfOriginalPath(shelfID, relPath)
		if err != nil {
			return ExternalOpenResult{}, err
		}
		return ExternalOpenResult{Code: launchResultCode(openWithDefaultApp(originalPath))}, nil
	}

	copyPath, err := a.readOnlyCopy(shelfID, bookID, sourceID)
	if isSourceOffline(err) {
		return ExternalOpenResult{Code: ExternalOpenNeedsConnection}, nil
	}
	if err != nil {
		return ExternalOpenResult{}, err
	}
	code := launchResultCode(openWithDefaultApp(copyPath))
	if code != "" {
		if err := os.RemoveAll(filepath.Dir(copyPath)); err != nil {
			log.Println("Failed to remove an unopened copy:", err)
		}
	}
	return ExternalOpenResult{Code: code, ReadOnlyCopy: true}, nil
}

func launchResultCode(err error) string {
	if err == nil {
		return ""
	}
	log.Println("Failed to open a book file in its default program:", err)
	if errors.Is(err, errNoDefaultApp) {
		return ExternalOpenNoApp
	}
	return ExternalOpenLaunchFailed
}

func checkOpenableExt(name string) error {
	ext := strings.ToLower(filepath.Ext(name))
	if ext != ".epub" && ext != ".pdf" {
		return util.Errorf("%s files are not opened in other programs", strings.TrimPrefix(ext, "."))
	}
	return nil
}

func (a *DesktopApp) shelfOriginalPath(shelfID, relPath string) (string, error) {
	if err := checkOpenableExt(relPath); err != nil {
		return "", err
	}
	libRoot, err := a.shelfLibRoot(shelfID)
	if err != nil {
		return "", err
	}
	root, err := normalizeDesktopShelfDirectory(libRoot)
	if err != nil {
		return "", util.Errorf("%w", err)
	}
	localPath := filepath.FromSlash(relPath)
	if !filepath.IsLocal(localPath) {
		return "", util.NewError("invalid book path")
	}
	originalPath := filepath.Join(root, localPath)
	info, err := os.Lstat(originalPath)
	if err != nil {
		return "", util.Errorf("the original file is unavailable: %w", err)
	}
	if !info.Mode().IsRegular() {
		return "", util.NewError("the original is not a regular file")
	}
	return originalPath, nil
}

func (a *DesktopApp) readOnlyCopy(shelfID, bookID, sourceID string) (string, error) {
	if a.openedCopiesDir == "" {
		return "", util.NewError("no cache directory is available for the copy")
	}
	download, err := a.app.OpenSourceDownload(shelfID, bookID, sourceID)
	if err != nil {
		return "", util.Errorf("%w", err)
	}
	defer download.Close()

	if err := checkOpenableExt(download.Name); err != nil {
		return "", err
	}
	name := download.Name
	if !filepath.IsLocal(name) {
		name = "book" + filepath.Ext(name)
	}

	if err := os.MkdirAll(a.openedCopiesDir, 0o700); err != nil {
		return "", util.Errorf("creating the copy: %w", err)
	}
	dir, err := os.MkdirTemp(a.openedCopiesDir, "")
	if err != nil {
		return "", util.Errorf("creating the copy: %w", err)
	}
	copyPath := filepath.Join(dir, name)
	if err := writeDownloadFile(copyPath, download.Write); err != nil {
		return "", errors.Join(err, os.RemoveAll(dir))
	}
	if err := os.Chmod(copyPath, 0o400); err != nil {
		return "", errors.Join(util.Errorf("creating the copy: %w", err), os.RemoveAll(dir))
	}
	return copyPath, nil
}

func removeStaleCopies(copiesDir string, now time.Time) {
	entries, err := os.ReadDir(copiesDir)
	if err != nil {
		if !errors.Is(err, fs.ErrNotExist) {
			log.Println("Failed to list opened copies:", err)
		}
		return
	}
	for _, entry := range entries {
		dir := filepath.Join(copiesDir, entry.Name())
		modified, err := newestModTime(dir)
		if err == nil && now.Sub(modified) > openedCopyMaxAge {
			err = os.RemoveAll(dir)
		}
		if err != nil {
			log.Println("Failed to clean up an opened copy:", err)
		}
	}
}

func newestModTime(root string) (time.Time, error) {
	var newest time.Time
	err := filepath.WalkDir(root, func(_ string, entry fs.DirEntry, err error) error {
		if err != nil {
			return err
		}
		info, err := entry.Info()
		if err != nil {
			return err
		}
		if info.ModTime().After(newest) {
			newest = info.ModTime()
		}
		return nil
	})
	return newest, err
}
