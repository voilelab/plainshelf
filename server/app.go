package server

import (
	"crypto/sha256"
	"encoding/hex"
	"errors"
	"net/http"
	"os"
	"path/filepath"
	"sync"
	"time"

	"github.com/voilelab/plainshelf/frontend"
	"github.com/voilelab/plainshelf/internal/fsutil"
	"github.com/voilelab/plainshelf/internal/logutil"
	"github.com/voilelab/plainshelf/internal/taskutil"
	"github.com/voilelab/plainshelf/internal/util"
	"github.com/voilelab/plainshelf/server/store"
	"github.com/voilelab/plainshelf/shelf"
)

type App struct {
	logutil.Logger

	handlers *apiHandlers

	shelfManager *shelf.ShelfManager
	taskChains   *taskutil.Pool
	storeDB      *store.DB

	bookCacheWriterID string

	virtualScopesMu sync.Mutex
	virtualScopes   map[string]string

	conf     *AppConf
	security *Security

	requests     inflightRequests
	requestDrain time.Duration
}

var ErrOfflineScopeInUse = util.NewError("an open virtual shelf still uses this offline scope")

func NewApp(conf *AppConf) (*App, error) {
	if conf == nil {
		return nil, util.Errorf("config cannot be nil")
	}

	security, err := NewSecurity(conf.Security)
	if err != nil {
		return nil, util.Errorf("%w", err)
	}

	failure := true

	shareLogRetention(conf, logutil.NewRetention())

	logger, err := logutil.NewLogger(&conf.Logger)
	if err != nil {
		return nil, util.Errorf("%w", err)
	}
	defer func() {
		if failure {
			logger.Close()
		}
	}()

	storeDB, err := store.New(conf.StorePath)
	if err != nil {
		return nil, util.Errorf("%w", err)
	}
	defer func() {
		if failure {
			if closeErr := storeDB.Close(); closeErr != nil {
				logger.Error("failed to close store after failed startup", "error", closeErr)
			}
		}
	}()

	if storeDB.HasUnimportedBadger() {
		logger.Warn("legacy Badger settings were not imported; reapply them in Settings, see docs/backup-and-restore.md", "store_path", conf.StorePath)
	}

	settingsSvc := &settings{Logger: logger, db: storeDB, conf: conf}
	settingsSvc.applyLogRetention()

	writerID, err := resolveBookCacheWriterID(storeDB)
	if err != nil {
		return nil, util.Errorf("%w", err)
	}

	shelfManager := shelf.NewShelfManager()
	defer func() {
		if failure {
			shelfManager.Close()
		}
	}()

	for _, shelfEntry := range conf.Shelves {
		shelfConf := applyBookCacheWriterID(applyAppReadOnly(*shelfEntry, conf.ReadOnly), writerID)
		if err := addShelfEntry(shelfManager, shelfConf, conf.StorePath, conf.Credentials); err != nil {
			return nil, util.Errorf("%w", err)
		}
	}

	workerConf := conf.Worker
	if workerConf == nil {
		workerConf = &WorkerConf{}
	}

	workLogger, err := logutil.NewLogger(&workerConf.Logger)
	if err != nil {
		return nil, util.Errorf("%w", err)
	}
	defer func() {
		if failure {
			workLogger.Close()
		}
	}()

	taskChains := taskutil.NewPool(taskutil.NewWorker(workerConf.MaxLen, workLogger), workerConf.MaxKeep)

	failure = false
	app := &App{
		Logger:       *logger,
		shelfManager: shelfManager,
		taskChains:   taskChains,
		storeDB:      storeDB,
		conf:         conf,
		security:     security,

		bookCacheWriterID: writerID,
		virtualScopes:     map[string]string{},
		requestDrain:      requestDrainTimeout,
	}

	security.logger = &app.Logger
	app.handlers = newAPIHandlers(&app.Logger, shelfManager, security, storeDB, taskChains, frontend.WebFS, conf, settingsSvc)

	return app, nil
}

func (app *App) Start() error {
	app.taskChains.Start()
	return nil
}

func (app *App) Conf() *AppConf {
	return app.conf
}

func (app *App) AllowListenHost(listenAddr string) {
	app.security.AllowListenHost(listenAddr)
}

func (app *App) SetServerAccess(confPath, listenAddr string) {
	if abs, err := filepath.Abs(confPath); err == nil && confPath != "" {
		confPath = abs
	}
	app.handlers.access.confPath = confPath
	app.handlers.access.listenAddr = listenAddr
}

func (app *App) SetInsecureNetworkWarning(v bool) {
	if app == nil || app.handlers == nil || app.handlers.spa == nil {
		return
	}
	app.handlers.spa.warnInsecurePublic = v
}

func (app *App) ShelfManager() *shelf.ShelfManager {
	return app.shelfManager
}

func (app *App) TaskChains() *taskutil.Pool {
	return app.taskChains
}

func (app *App) AddShelf(conf shelf.ShelfConfWithID) error {
	return addShelfEntry(app.shelfManager, app.resolveShelfConf(conf), app.conf.StorePath, app.conf.Credentials)
}

func (app *App) AddVirtualShelf(conf shelf.ShelfConfWithID, root fsutil.ReadFS, scope string) error {
	if scope == "" {
		return util.NewError("virtual shelf scope cannot be empty")
	}

	conf.ReadOnly = true
	if err := app.shelfManager.AddVirtualShelf(app.resolveShelfConf(conf), root, offlineDir(app.conf.StorePath, scope)); err != nil {
		return err
	}
	app.virtualScopesMu.Lock()
	app.virtualScopes[conf.ID] = scope
	app.virtualScopesMu.Unlock()
	return nil
}

func (app *App) SetShelfShowNSFW(shelfID string, show bool) {
	app.handlers.core.showNSFWByShelf.Store(shelfID, show)
}

func (app *App) ClearShelfShowNSFW(shelfID string) {
	app.handlers.core.showNSFWByShelf.Delete(shelfID)
}

func offlineDir(storePath, scope string) string {
	sum := sha256.Sum256([]byte(scope))
	return filepath.Join(storePath, "offline", hex.EncodeToString(sum[:16]))
}

func (app *App) RemoveOfflineScope(scope string) error {
	if scope == "" {
		return util.NewError("virtual shelf scope cannot be empty")
	}
	app.virtualScopesMu.Lock()
	defer app.virtualScopesMu.Unlock()
	for _, open := range app.virtualScopes {
		if open == scope {
			return util.Errorf("%w", ErrOfflineScopeInUse)
		}
	}
	return os.RemoveAll(offlineDir(app.conf.StorePath, scope))
}

func (app *App) MoveOfflineScope(from, to string, owners []string) error {
	if from == "" || to == "" {
		return util.NewError("virtual shelf scope cannot be empty")
	}
	app.virtualScopesMu.Lock()
	defer app.virtualScopesMu.Unlock()
	for _, open := range app.virtualScopes {
		if open == from || open == to {
			return util.Errorf("%w", ErrOfflineScopeInUse)
		}
	}
	return shelf.MoveOffline(offlineDir(app.conf.StorePath, from), offlineDir(app.conf.StorePath, to), owners)
}

func (app *App) SettleOfflineMove(scope, owner string) error {
	return shelf.SettleOfflineMove(offlineDir(app.conf.StorePath, scope), owner)
}

func (app *App) OfflineBookIDs(scope string) []string {
	return shelf.OfflineBookIDs(offlineDir(app.conf.StorePath, scope))
}

func (app *App) resolveShelfConf(conf shelf.ShelfConfWithID) shelf.ShelfConfWithID {
	shelfConf := applyBookCacheWriterID(applyAppReadOnly(conf, app.conf.ReadOnly), app.bookCacheWriterID)

	shelfConf.Logger.LogFile.Retention = app.conf.Logger.LogFile.Retention
	return shelfConf
}

func applyAppReadOnly(conf shelf.ShelfConfWithID, appReadOnly bool) shelf.ShelfConfWithID {
	if appReadOnly {
		conf.ReadOnly = true
	}
	return conf
}

func (app *App) UpdateShelf(conf shelf.ShelfConfWithID) error {
	return app.shelfManager.UpdateShelf(app.resolveShelfConf(conf))
}

func (app *App) RemoveShelf(id string) error {
	if err := app.shelfManager.RemoveShelf(id); err != nil {
		return err
	}
	app.virtualScopesMu.Lock()
	delete(app.virtualScopes, id)
	app.virtualScopesMu.Unlock()
	return nil
}

func (app *App) Close() error {
	if running := app.requests.closeAndWait(app.requestDrain); len(running) > 0 {
		app.Warn("closing while requests are still running", "requests", running)
	}
	err1 := app.taskChains.Close()
	err2 := app.shelfManager.Close()
	err3 := app.storeDB.Close()
	err4 := app.Logger.Close()

	err := errors.Join(err1, err2, err3, err4)
	if err != nil {
		return util.Errorf("%w", err)
	}
	return nil
}

func (app *App) Handler() http.Handler {
	mux := http.NewServeMux()
	app.handlers.serve(mux)

	loggerHandler := http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {

		requestID := logutil.NewRequestID()
		w.Header().Set(RequestIDHeader, requestID)
		r = r.WithContext(logutil.WithRequestID(r.Context(), requestID))

		app.Info("app handler", "request_id", requestID, "method", r.Method, "path", r.URL.Path, "remote_addr", r.RemoteAddr)
		if app.rejectReadOnlyWrite(w, r) {
			return
		}
		mux.ServeHTTP(w, r)
	})

	return app.requests.wrap(compressResponses(app.security.Middleware(loggerHandler)))
}

func (app *App) ImportFromLocalPath(shelfID string, localPath string, folderParts shelf.FolderPath, strategy string) (*shelf.Book, error) {
	book, err := app.handlers.imports.fromLocalPath(shelfID, localPath, folderParts, strategy)
	if err != nil {
		app.Error("failed to import a local file", "path", localPath, "error", err)
	}
	return book, err
}

func (app *App) GetBookFolderPath(shelfID, bookID string) (string, error) {
	return app.handlers.books.folderPath(shelfID, bookID)
}

func (app *App) OpenSourceDownload(shelfID, bookID, sourceID string) (*SourceDownload, error) {
	return app.handlers.sources.openDownload(shelfID, bookID, sourceID)
}

func (app *App) OpenBookPackage(shelfID, bookID string) (*BookPackageDownload, error) {
	return app.handlers.books.openPackage(shelfID, bookID)
}

func (app *App) EditableOriginalPath(shelfID, bookID, sourceID string) (relPath string, editable bool, err error) {
	return app.handlers.sources.editableOriginalPath(shelfID, bookID, sourceID)
}

func (app *App) SecurityToken() string {
	return app.security.Token()
}

func (app *App) SecurityTokenHeader() string {
	return app.security.TokenHeader()
}

func (app *App) rejectReadOnlyWrite(w http.ResponseWriter, r *http.Request) bool {
	if app == nil || app.conf == nil || !app.conf.ReadOnly {
		return false
	}

	if !IsMutatingMethod(r.Method) {
		return false
	}

	if isReadOnlySafeRequest(r) {
		return false
	}

	http.Error(w, "server is in read-only mode", http.StatusForbidden)
	return true
}

func applyBookCacheWriterID(conf shelf.ShelfConfWithID, writerID string) shelf.ShelfConfWithID {
	if conf.BookCacheWriterID == "" && !conf.ReadOnly {
		conf.BookCacheWriterID = writerID
	}
	return conf
}
