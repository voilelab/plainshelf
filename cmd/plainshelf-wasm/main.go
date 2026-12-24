//go:build js && wasm

package main

import (
	"bytes"
	"fmt"
	"io"
	"net/http/httptest"
	"os"
	"syscall/js"

	"github.com/voilelab/plainshelf/internal/logutil"
	"github.com/voilelab/plainshelf/internal/shelfzip"
	"github.com/voilelab/plainshelf/server"
	"github.com/voilelab/plainshelf/shelf"
)

func main() {
	root := os.Getenv("PLAINSHELF_ROOT")
	if root == "" {
		root = "/plainshelf"
	}
	libRoot := root + "/shelf"
	stderrLog := logutil.LogConf{Level: "info", Format: "text", LogFile: logutil.LogFileConf{Type: logutil.LogFileTypeStderr}}
	app, err := server.NewApp(&server.AppConf{
		Logger: stderrLog,
		Shelves: []*shelf.ShelfConfWithID{{
			ID:   "demo",
			Name: "Demo Shelf",
			ShelfConf: shelf.ShelfConf{
				LibRoot:  libRoot,
				LockMode: "none",
				Logger:   stderrLog,
			},
		}},
		StorePath:  root + "/store",
		CoverToJPG: true,
		Security:   &server.SecurityConf{Mode: server.SecurityModeNone},
	})
	if err != nil {
		panic(err)
	}
	if err := app.Start(); err != nil {
		panic(err)
	}
	handler := shelfzip.Handler(libRoot, app.Handler())
	exposeShelves(app, stderrLog)

	js.Global().Set("plainshelfFetch", js.FuncOf(func(_ js.Value, args []js.Value) any {
		method, url, hdrs := args[0].String(), args[1].String(), args[2]
		var body []byte
		if len(args) > 3 && !args[3].IsUndefined() && !args[3].IsNull() {
			body = make([]byte, args[3].Get("length").Int())
			js.CopyBytesToGo(body, args[3])
		}
		return newPromise(func() (any, error) {
			req := httptest.NewRequest(method, url, bytes.NewReader(body))
			keys := js.Global().Get("Object").Call("keys", hdrs)
			for i := range keys.Length() {
				k := keys.Index(i).String()
				req.Header.Set(k, hdrs.Get(k).String())
			}
			rec := httptest.NewRecorder()
			handler.ServeHTTP(rec, req)
			res := rec.Result()
			data, _ := io.ReadAll(res.Body)
			outHdrs := js.Global().Get("Object").New()
			for k := range res.Header {
				outHdrs.Set(k, res.Header.Get(k))
			}
			arr := js.Global().Get("Uint8Array").New(len(data))
			js.CopyBytesToJS(arr, data)
			out := js.Global().Get("Object").New()
			out.Set("status", res.StatusCode)
			out.Set("headers", outHdrs)
			out.Set("body", arr)
			return out, nil
		})
	}))
	js.Global().Call("plainshelfReady")
	select {}
}

func exposeShelves(app *server.App, logger logutil.LogConf) {
	conf := func(args []js.Value) shelf.ShelfConfWithID {
		return shelf.ShelfConfWithID{
			ID:   args[0].String(),
			Name: args[1].String(),
			ShelfConf: shelf.ShelfConf{
				LibRoot:  args[2].String(),
				ReadOnly: args[3].Bool(),
				LockMode: "none",
				Logger:   logger,
			},
		}
	}
	shelves := js.Global().Get("Object").New()
	shelves.Set("add", js.FuncOf(func(_ js.Value, args []js.Value) any {
		c := conf(args)
		return newPromise(func() (any, error) {
			if err := os.MkdirAll(c.LibRoot, 0o755); err != nil {
				return nil, err
			}
			return nil, app.AddShelf(c)
		})
	}))
	shelves.Set("update", js.FuncOf(func(_ js.Value, args []js.Value) any {
		c := conf(args)
		return newPromise(func() (any, error) { return nil, app.UpdateShelf(c) })
	}))
	shelves.Set("remove", js.FuncOf(func(_ js.Value, args []js.Value) any {
		id := args[0].String()
		return newPromise(func() (any, error) { return nil, app.RemoveShelf(id) })
	}))
	js.Global().Set("plainshelfShelves", shelves)
}

// syscall/js.FuncOf callbacks must return to the JS event loop before an async
// operation can complete; newPromise runs fn in a goroutine.
func newPromise(fn func() (any, error)) js.Value {
	executor := js.FuncOf(func(_ js.Value, args []js.Value) any {
		resolve, reject := args[0], args[1]
		go func() {
			defer func() {
				if r := recover(); r != nil {
					reject.Invoke(js.Global().Get("Error").New(fmt.Sprint(r)))
				}
			}()
			v, err := fn()
			if err != nil {
				reject.Invoke(js.Global().Get("Error").New(err.Error()))
				return
			}
			resolve.Invoke(v)
		}()
		return nil
	})
	// ECMAScript's Promise constructor calls the executor synchronously, so the
	// syscall/js.Func can be released when the constructor returns.
	defer executor.Release()
	return js.Global().Get("Promise").New(executor)
}
