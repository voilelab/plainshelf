package main

import (
	"context"
	"log"
	"runtime"

	"github.com/voilelab/plainshelf/frontend"
	"github.com/wailsapp/wails/v3/pkg/application"
	"github.com/wailsapp/wails/v3/pkg/events"
)

func main() {
	native := &wailsNative{}
	app := NewDesktopApp(native)
	app.Startup(context.Background())

	shouldQuit := func() bool {
		native.saveWindowState()
		return app.shouldQuit()
	}
	wailsApp := application.New(application.Options{
		Name:     "PlainShelf",
		Services: []application.Service{application.NewService(app)},
		Assets: application.AssetOptions{
			Handler:    application.AssetFileServerFS(frontend.WebFS),
			Middleware: assetMiddleware(frontend.WebFS, app.GetAPIHandler),
		},
		Mac: application.MacOptions{
			ApplicationShouldTerminateAfterLastWindowClosed: true,
		},
		ShouldQuit: shouldQuit,
		OnShutdown: app.Shutdown,
	})
	text := app.text()
	appMenu, err := toWailsMenu(applicationMenu(app, text, runtime.GOOS), text)
	if err != nil {
		log.Fatal(err)
	}
	wailsApp.Menu.SetApplicationMenu(appMenu)

	window := wailsApp.Window.NewWithOptions(windowOptions(app.preferences))
	native.attach(wailsApp, window, app.preferences)
	app.watchLANShare()
	window.RegisterHook(events.Common.WindowClosing, func(event *application.WindowEvent) {
		if !shouldQuit() {
			event.Cancel()
		}
	})
	window.OnWindowEvent(events.Common.WindowRuntimeReady, func(*application.WindowEvent) {
		native.placeWindow()
		app.DomReady(context.Background())
	})

	if err := wailsApp.Run(); err != nil {
		log.Fatal(err)
	}
}
