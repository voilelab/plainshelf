package main

import (
	"context"
	"flag"
	"io"
	"log"
	"net/http"
	"os"
	"strings"

	"github.com/voilelab/plainshelf/frontend"
	"github.com/voilelab/plainshelf/internal/logutil"
	"github.com/voilelab/plainshelf/internal/version"
	"github.com/voilelab/plainshelf/reader/readerapi"
	"github.com/wailsapp/wails/v3/pkg/application"
	"github.com/wailsapp/wails/v3/pkg/events"
)

func main() {
	launch, err := parseLaunchArgs(os.Args[1:])
	if err != nil {
		log.Fatal("invalid reader launch arguments: ", err)
	}
	logger, err := logutil.NewLogger(&logutil.LogConf{
		Level:   "info",
		Format:  "text",
		LogFile: logutil.LogFileConf{Type: logutil.LogFileTypeStderr},
	})
	if err != nil {
		log.Fatal(err)
	}

	native := &wailsNative{}
	app := NewReaderApp(native, logger)

	api := readerapi.NewHandler(app.Library(), version.Version)
	spa := readerapi.NewSPAHandler(frontend.WebFS, app.BootFor)
	wailsApp := application.New(application.Options{
		Name:     appTitle,
		Services: []application.Service{application.NewService(app)},
		Assets: application.AssetOptions{
			Handler: http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
				if strings.HasPrefix(r.URL.Path, "/api/") || r.URL.Path == "/api" {
					api.ServeHTTP(w, r)
					return
				}
				spa.ServeHTTP(w, r)
			}),
		},
		Mac: application.MacOptions{
			ApplicationShouldTerminateAfterLastWindowClosed: true,
		},
		SingleInstance: &application.SingleInstanceOptions{
			UniqueID: singleInstanceID,
			OnSecondInstanceLaunch: func(data application.SecondInstanceData) {
				logForwardError(app.OpenForwardedLaunch(data.Args, data.WorkingDir))
			},
		},
		OnShutdown: func() {
			native.saveWindowStates()
			app.Shutdown(context.Background())
		},
	})
	text := app.text()
	appMenu, err := toWailsMenu(applicationMenu(app, text), text)
	if err != nil {
		log.Fatal(err)
	}
	wailsApp.Menu.SetApplicationMenu(appMenu)
	wailsApp.Event.OnApplicationEvent(events.Common.ApplicationOpenedWithFile, func(event *application.ApplicationEvent) {
		logForwardError(app.OpenFinderFile(event.Context().Filename()))
	})

	native.attach(wailsApp, app.preferences, app.windowReady, app.windowClosed)
	app.Launch(launch)

	if err := wailsApp.Run(); err != nil {
		log.Fatal(err)
	}
}

const noLaunchSection = -1

type launchArgs struct {
	bookPath string
	shelfID  string

	section int
}

func parseLaunchArgs(args []string) (launchArgs, error) {
	flags := flag.NewFlagSet("plainshelf-reader", flag.ContinueOnError)
	flags.SetOutput(io.Discard)
	book := flags.String("book", "", "path to the .bookpkg folder to open")
	shelf := flags.String("shelf", "", "real shelf id the book belongs to; empty uses the synthetic reader shelf")
	section := flags.Int("section", noLaunchSection, "reader section index to open at; negative opens at the restored progress")

	if err := flags.Parse(args); err != nil {
		return launchArgs{}, err
	}
	return launchArgs{bookPath: *book, shelfID: *shelf, section: *section}, nil
}
