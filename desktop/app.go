package main

import (
	"context"
	"log"
	"net/http"
	"net/url"
	"os"
	"path/filepath"
	"slices"
	"strings"
	"sync"
	"time"

	"github.com/voilelab/plainshelf/internal/logutil"
	"github.com/voilelab/plainshelf/internal/nativetext"
	"github.com/voilelab/plainshelf/internal/preferences"
	"github.com/voilelab/plainshelf/internal/readhistory"
	"github.com/voilelab/plainshelf/internal/readingclose"
	"github.com/voilelab/plainshelf/internal/readingprogress"
	"github.com/voilelab/plainshelf/internal/readingstats"
	"github.com/voilelab/plainshelf/internal/util"
	"github.com/voilelab/plainshelf/internal/version"
	"github.com/voilelab/plainshelf/server"
)

type DesktopApp struct {
	app                 *server.App
	apiHandler          http.Handler
	native              nativeUI
	shelvesConfigPath   string
	readHistoryPath     string
	readingProgressPath string
	readingStatsPath    string
	openedCopiesDir     string
	readingProgressSync *readingprogress.Store
	preferences         *preferences.Store
	startupErr          error
	progressStager      *readingclose.Stager
	lanShare            *lanShare
	closeOnce           sync.Once
	closeGuard          closeGuard

	secrets secretStore

	shelfOpenFailures []shelfOpenFailure
	openFailures      openFailures
}

func (a *DesktopApp) secretStore() secretStore {
	if a.secrets == nil {
		return osKeychain{}
	}
	return a.secrets
}

var openFinder = util.OpenFinder

func NewDesktopApp(native nativeUI) *DesktopApp {
	return &DesktopApp{
		native:          native,
		preferences:     newPreferencesStore(preferences.AppDesktop),
		openedCopiesDir: defaultOpenedCopiesDir(),
		closeGuard:      closeGuard{ackTimeout: defaultCloseAckTimeout},
	}
}

func newPreferencesStore(app string) *preferences.Store {
	path, err := preferences.DefaultPath()
	if err != nil {
		log.Println("preferences will not be persisted:", err)
	}
	return preferences.NewStore(path, app)
}

func (a *DesktopApp) text() nativetext.Text {
	return nativetext.Read(a.preferences)
}

func (a *DesktopApp) GetPreferences() (map[string]string, error) {
	return a.preferences.Read()
}

func (a *DesktopApp) SetPreference(key, value string) error {
	return a.preferences.Set(key, value)
}

func (a *DesktopApp) Startup(context.Context) {
	err := a.startServer()
	if err != nil {
		log.Println("Failed to start PlainShelf backend:", err)
		a.startupErr = err
		return
	}
	a.apiHandler = a.app.Handler()
	removeStaleCopies(a.openedCopiesDir, time.Now())
}

func (a *DesktopApp) DomReady(context.Context) {
	if a.startupErr == nil {
		a.warnShelfFailures()
		return
	}

	text := a.text()
	err := a.native.showMessage(errorDialog, text.Label("PlainShelf failed to start"),
		startupFailureMessage(text, a.startupErr))
	if err != nil {
		log.Println("Failed to show startup error dialog:", err)
	}

	a.native.quit()
}

func (a *DesktopApp) warnShelfFailures() {
	if len(a.shelfOpenFailures) == 0 {
		return
	}
	text := a.text()
	err := a.native.showMessage(warningDialog, text.Label("Some shelves could not be opened"),
		shelfWarningMessage(text, a.shelfOpenFailures))
	if err != nil {
		log.Println("Failed to show shelf warning dialog:", err)
	}
}

func (a *DesktopApp) Shutdown() {
	a.closeOnce.Do(a.closeInOrder)
}

func (a *DesktopApp) closeInOrder() {
	a.progressStager.PersistOnClose()
	if a.lanShare != nil {
		a.lanShare.stop()
	}
	if a.app != nil {
		if err := a.app.Close(); err != nil {
			log.Println("Failed to close app:", err)
		}
	}
}

func (a *DesktopApp) GetAPIHandler() http.Handler {
	if a.apiHandler == nil {
		return http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
			http.Error(w, "server starting", http.StatusServiceUnavailable)
		})
	}
	return a.apiHandler
}

func (a *DesktopApp) OpenExternalURL(rawURL string) error {
	rawURL = strings.TrimSpace(rawURL)
	parsed, err := url.Parse(rawURL)
	if err != nil || parsed == nil || (parsed.Scheme != "http" && parsed.Scheme != "https") || parsed.Host == "" {
		return util.Errorf("invalid external URL: %q", rawURL)
	}

	a.native.openURL(parsed.String())
	return nil
}

func (a *DesktopApp) PreviousPage() {
	a.navigateHistory(-1)
}

func (a *DesktopApp) NextPage() {
	a.navigateHistory(1)
}

func (a *DesktopApp) ZoomIn() {
	a.runZoomScript("in")
}

func (a *DesktopApp) ZoomOut() {
	a.runZoomScript("out")
}

func (a *DesktopApp) ResetZoom() {
	a.runZoomScript("reset")
}

func (a *DesktopApp) navigateHistory(step int) {
	script := historyNavigationScript(step)
	if script == "" {
		return
	}

	a.native.execJS(script)
}

func (a *DesktopApp) runZoomScript(action string) {
	script := zoomScript(action)
	if script == "" {
		return
	}

	a.native.execJS(script)
}

func (a *DesktopApp) startServer() error {
	log.Println("PlainShelf version:", version.Version)

	dataRoot, err := readingprogress.SharedDataDir()
	if err != nil {
		return err
	}
	progressPath, err := readingprogress.DefaultProgressPath()
	if err != nil {
		return err
	}
	historyPath, err := readhistory.DefaultPath()
	if err != nil {
		return err
	}
	statsPath, err := readingstats.DefaultPath()
	if err != nil {
		return err
	}
	if err := os.MkdirAll(dataRoot, 0o755); err != nil {
		return util.Errorf("%w", err)
	}

	shelvesConfigPath := filepath.Join(dataRoot, "shelves.json")
	storedConf, err := loadOrMigrateDesktopShelves(shelvesConfigPath, dataRoot)
	if err != nil {
		return util.Errorf("%w", &shelfConfigError{path: shelvesConfigPath, err: err})
	}

	appConf := &server.AppConf{
		Logger: logutil.LogConf{
			Level:  "info",
			Format: "json",
			LogFile: logutil.LogFileConf{
				Type:   logutil.LogFileTypeNameRotate,
				Dir:    filepath.Join(dataRoot, "logs"),
				Prefix: "app",
			},
		},
		StorePath:  filepath.Join(dataRoot, "store"),
		CoverToJPG: true,
		Security: &server.SecurityConf{
			Mode: server.SecurityModeNone,
		},
		Credentials: desktopCredentialResolver{store: a.secretStore()},
	}

	app, err := server.NewApp(appConf)
	if err != nil {
		return util.Errorf("%w", err)
	}

	err = app.Start()
	if err != nil {
		return util.Errorf("%w", err)
	}
	a.shelfOpenFailures = slices.Concat(
		a.openLocalShelves(app, storedConf.Shelves),
		openVirtualShelves(app, storedConf.VirtualShelves),
	)

	a.shelvesConfigPath = shelvesConfigPath
	a.readHistoryPath = historyPath
	a.readingProgressPath = progressPath
	a.readingStatsPath = statsPath
	a.readingProgressSync = readingprogress.NewStore(a.readingProgressPath)
	a.progressStager = readingclose.NewStager(a.readingProgressSync, readingclose.DefaultTimeout)
	a.app = app
	a.lanShare = newLANShare(app, dataRoot, shelvesConfigPath)
	a.lanShare.startSaved()
	return nil
}

func openVirtualShelf(app *server.App, entry desktopShelfEntry) error {
	if err := app.SettleOfflineMove(entry.Source.Scope(), entry.ID); err != nil {
		log.Printf("Failed to settle the offline copies of shelf %q: %v", entry.ID, err)
	}
	return app.AddShelf(toShelfConfWithID(entry))
}

func openVirtualShelves(app *server.App, entries []desktopShelfEntry) []shelfOpenFailure {
	var failures []shelfOpenFailure
	for _, entry := range entries {
		if err := openVirtualShelf(app, entry); err != nil {
			log.Printf("Failed to open virtual shelf %q: %v", entry.ID, err)
			failures = append(failures, shelfOpenFailure{name: entry.Name, remote: true, err: err})
		}
	}
	return failures
}
