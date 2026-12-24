package main

import (
	"errors"
	"io/fs"
	"log"
	"os"
	"path/filepath"
	"slices"
	"strings"
	"time"

	"github.com/voilelab/plainshelf/internal/util"
)

const openedCopyMaxAge = 7 * 24 * time.Hour

const (
	ExternalOpenNoApp        = "NO_APP"
	ExternalOpenLaunchFailed = "LAUNCH_FAILED"
)

type ExternalOpenResult struct {
	Code string `json:"code,omitempty"`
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
	copyPath, err := a.copySourceForOpening(shelfID, bookID, sourceID)
	if err != nil {
		return ExternalOpenResult{}, err
	}
	err = openWithDefaultApp(copyPath)
	if err == nil {
		return ExternalOpenResult{}, nil
	}

	log.Println("Failed to open a book file in its default program:", err)
	if removeErr := os.RemoveAll(filepath.Dir(copyPath)); removeErr != nil {
		log.Println("Failed to remove an unopened copy:", removeErr)
	}
	if errors.Is(err, errNoDefaultApp) {
		return ExternalOpenResult{Code: ExternalOpenNoApp}, nil
	}
	return ExternalOpenResult{Code: ExternalOpenLaunchFailed}, nil
}

func (a *DesktopApp) copySourceForOpening(shelfID, bookID, sourceID string) (string, error) {
	if a.app == nil {
		return "", util.NewError("desktop backend app instance is nil")
	}
	if a.openedCopiesDir == "" {
		return "", util.NewError("no cache directory is available for the copy")
	}
	download, err := a.app.OpenSourceDownload(shelfID, bookID, sourceID)
	if err != nil {
		return "", util.Errorf("%w", err)
	}
	defer download.Close()

	ext := filepath.Ext(download.Name)
	if !slices.Contains([]string{".epub", ".pdf"}, ext) {
		return "", util.Errorf("%s files are not opened in other programs", strings.TrimPrefix(ext, "."))
	}
	name := download.Name
	if !filepath.IsLocal(name) {
		name = "book" + ext
	}

	if err := os.MkdirAll(a.openedCopiesDir, 0o700); err != nil {
		return "", util.Errorf("creating the copy: %w", err)
	}
	dir, err := os.MkdirTemp(a.openedCopiesDir, "")
	if err != nil {
		return "", util.Errorf("creating the copy: %w", err)
	}
	copyPath := filepath.Join(dir, name)
	if err := writeDownloadFile(copyPath, download); err != nil {
		return "", errors.Join(err, os.RemoveAll(dir))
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
