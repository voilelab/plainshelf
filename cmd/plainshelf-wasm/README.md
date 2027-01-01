# plainshelf-wasm

The unmodified server compiled to `GOOS=js GOARCH=wasm` and run inside the
browser, so the real frontend can be served as a static site with no backend.
It is the public demo at <https://plainshelf.org/demo/>; its user guide is
[Try the Demo](../../docs/try-the-demo.md). The shelf persists in the browser's
Origin Private File System (OPFS), per origin; clearing site data resets it.
The **Demo** bar in the corner exports the shelf as a zip and imports one back.
The zip's layout is a lib_root (`books/`, `trash/`, `shelf.json`), so it unzips
into a native shelf, and a native shelf zipped with or without its folder
imports.

## Run it

```sh
just run-wasm-demo        # builds the frontend and wasm, serves on http://127.0.0.1:5180/
just build-wasm-demo      # build only, into workspace/wasm-demo
```

Without `just`, run the recipe's commands from the `justfile` directly.
Any static host can serve `workspace/wasm-demo`; it needs no rewrites beyond
an SPA fallback to `index.html`.

The demo can also live under a path of a larger site, as it does on
plainshelf.org, where `docs.yml` deploys it at `/demo/` beside the docs on
every release:

```sh
cmd/plainshelf-wasm/build.sh site /demo/   # into site/demo, after `npm --prefix frontend ci`
```

A base other than `/` rebuilds the frontend for that path rather than copying
`frontend/dist`. A host such as GitHub Pages has no per-path fallback, only the
site's `404.html`, so `build.sh` adds `web/deep-link.js` to that page (creating
it if the site has none): a link or reload into a demo route lands there and is
sent to `/demo/?demo-route=<route>`, which `boot.js` turns back into the route
before the app reads the URL. `serve.mjs` behaves the same way for a site with
a `404.html`.

To check it in chromium, the same check CI's `Wasm demo smoke` job gates on:

```sh
just test-wasm-demo
# or, after a build and `npm --prefix e2e ci`, with an optional screenshot:
node cmd/plainshelf-wasm/web/smoke.mjs workspace/wasm-demo /tmp/app.png
# a site built with base /demo/:
SMOKE_BASE=/demo/ node cmd/plainshelf-wasm/web/smoke.mjs site
```

CI runs it both ways.

Set `CHROMIUM` to a preinstalled browser when Playwright's own revision is not
installed, as in the cloud container: `CHROMIUM=/opt/pw-browsers/chromium`.

`smoke.mjs` opens the app on a fresh browser profile, seeds one book with a
cover, and checks that the cover renders on that first visit. A reload must
restore the book from OPFS: the same book ID, no second seed, the cover still
rendered, one book cache. It then saves a setting, moves and trashes books
through the API page, and checks that all three survive another reload with no
stale directories left. Last,
two tabs write at once: only one runs the server, both see both writes, a write
resent while the serving tab's page is frozen applies once, the other takes over when
it closes, a forwarding tab still shows covers, and
nothing is lost across the handover or a reload. Then the forwarding tab
exports through the Demo bar, adds a book, imports the export, and every tab
reloads onto the exported shelf; a file that is not a shelf zip is refused.
A CBZ then imports, and its temporary files never reach OPFS.
Before that, the Demo bar offers to keep the storage and shows the browser's
answer, and the **Browser storage** settings tab reports the same state.
Switching the interface language changes the bar at once and after a reload, and
an unknown language falls back to English.
A link straight to a route opens it. Last, a download held halfway shows its
progress until the server runs. A download that fails offers a retry, and a tab
that was waiting takes over from the one that failed.

## How it fits together

| Piece | Role |
|---|---|
| `main.go` | Builds `server.App` (security `none`, lock mode `none`) and exposes `App.Handler()` as `plainshelfFetch(method, url, headers, body)`, and `AddShelf`, `UpdateShelf` and `RemoveShelf` as `plainshelfShelves` |
| `web/memfs.js` | *Worker.* In-memory stand-in for the Node `fs` API that Go's `syscall/fs_js.go` calls. It provides `/tmp` for `os.TempDir()`, which CBZ import unpacks into, and leaves it out of OPFS |
| `web/server-worker.js` | Dedicated worker that runs the server: loads the files marked *Worker.* here, restores the shelf, starts the wasm, and answers the serving tab's requests and flushes over `postMessage` |
| `web/opfs.js` | *Worker.* Restores the memfs tree from OPFS before Go starts, then writes changed paths back within 200 ms of a change with `createSyncAccessHandle`, and once more when the page is hidden or closed. A folder shelf (below) is mounted at its own path, restored from and written to that folder instead |
| `web/shelves-server.js` | *Worker.* Shelves added in **Settings → Shelves**: opens them through `plainshelfShelves` and answers `/_demo/shelves` |
| `web/shelves.js` | In every tab, defines `window.plainshelfDemoPlatform`, the shared app's `shelves` capability and folder picker, which call that route. The picker and the permission prompt need a click, so they stay on the page |
| `web/shelves-db.js` | The list of added shelves in IndexedDB, loaded by both |
| `web/sw.js` | Service worker, served as `plainshelf-sw.js` at the base. It relays `/api` requests that bypass `fetch` (`<img src>` covers, asset links) to the page's server over a `MessageChannel` |
| `web/loading.js` | The download progress card, on the app page only. `server-worker.js` counts the wasm's bytes as they arrive against the size `build.sh` writes into it, because `Content-Length` is the compressed size on a host that compresses. The card waits a moment before it appears, so a cached visit does not flash it, and goes away when the server runs. If the server cannot start, it offers to reload the page instead. Only the serving tab shows it |
| `web/toolbar.js` | The Demo bar, on the app page only: **Export shelf** downloads `GET /_demo/shelf.zip`, **Import shelf…** sends a zip to `PUT /_demo/shelf.zip` and reloads every tab. A note says the shelf lives only in this browser, or that it is not saved when `/_demo/storage` reports no persistence; until the browser keeps the storage, a prompt offers to ask, and **Not now** or a decline hides it for that browser. It carries its own strings and follows `<html lang>`, which the app sets to the interface language; any language it has no strings for gets English |
| `../../internal/shelfzip/` | Zip export and import of `books/`, `trash/` and `shelf.json`, and the handler `main.go` puts in front of the app at `/_demo/shelf.zip`. Import checks every entry first (no paths outside the shelf, a `books/` directory present, at most 512 MiB zipped or unpacked) and unpacks beside the shelf before swapping it in. It waits for requests in flight and holds new ones off while it swaps, then answers 503 to everything until the reload. Tested natively; shared with the Android local shelf (`mobile/`) |
| `web/serve.mjs` | Local static server with the SPA fallback, or the site's `404.html` like GitHub Pages, used by `run-wasm-demo` and `smoke.mjs` |
| `web/deep-link.js` | Added to a host's `404.html` for a demo under a path; sends a demo route back to the demo as `?demo-route=` |
| `web/boot.js` | Elects one serving tab per origin with a Web Lock; that tab starts `server-worker.js`, the others forward to it over a `BroadcastChannel`. Answers same-origin `/api/*` and `/health` fetches and relayed requests; `window.plainshelfRequest(r)` does the same without `fetch`, and an optional `window.plainshelfSeed(serve)` runs before the serving tab answers. `window.plainshelfDemo` asks the browser to keep the storage (`navigator.storage.persist()`); its presence is how the app shows the demo-only **Browser storage** settings tab |
| `server/store/db_json.go` | The shared settings store as one JSON file, persisting through OPFS like the shelf. The browser uses its single serving tab instead of the native file lock |
| `frontend/web_noembed.go` | Empty `WebFS`: the static host serves the frontend, so it is not embedded twice (the Android library shares it) |

## Findings

- The server runs in a worker because Go never yields to the browser while it
  handles a request: on the page's thread, a large import froze the app until it
  finished. Go is still single-threaded, so other API requests wait for a
  running import; only the page stays responsive.
- A closing tab's worker can outlive its page, so `server-worker.js` holds its
  own Web Lock, `plainshelf-demo-storage`, and the next one waits for it before
  it reads OPFS.
- Covers load through `<img src>`, which the `fetch` patch never sees, so
  `sw.js` relays them to the page, which passes them on; the service worker cannot run
  the wasm itself, since it would hold a second, separate shelf. On a first
  visit the app's requests wait up to 3 s for the worker to take control, so
  the first covers are relayed too. A service worker needs a secure context
  (HTTPS or localhost). Its scope is the demo's base path, which is enough:
  a page it controls routes every request through it, `/api` included. An `/api` URL
  opened directly in a new tab has no server page behind it and is not
  answered.
- Persistence keeps `memfs.js` synchronous: the whole shelf is held in memory
  and OPFS is a write-behind copy, so Go never waits on async storage. The cost
  is memory proportional to the shelf, and edits from the last 200 ms can be
  lost when the tab closes, since `pagehide` cannot wait for the worker.
- OPFS names are stored percent-encoded. Chromium 141 resolves a non-ASCII
  directory name to its parent, which put every CJK-titled book's files
  directly under `books/`.
- Settings, and the book cache writer ID, live in `store/settings.json` and
  survive a reload. A store that forgot the ID would leave another
  `book-cache-*.json` behind on every load.
- Tabs share one shelf: only the tab holding the `plainshelf-demo-server`
  lock loads OPFS and runs the server, and other tabs forward every request to
  it, so there is one writer and every tab sees the same data. When that tab
  closes, the next waiting tab takes the lock and restores from OPFS, so a
  handover loses whatever the closed tab had not yet written (its last 200 ms).
  Forwarded requests are resent until a serving tab acknowledges them, and a
  serving tab applies each request ID once, so resends that queue up while it is
  busy do not repeat a write. One the old tab acknowledged but never answered is
  sent again to the new one, so a write can apply twice if the old tab died between applying and answering.
- A tab whose server fails to start ends its worker, which frees the storage
  lock, and goes back to forwarding. Its requests then wait, so the app keeps
  loading instead of reporting that no shelf is configured, and are answered if
  another tab starts the server.
- Persistence needs OPFS; without it the demo falls back to
  memory and logs a warning. `smoke.mjs` runs in chromium on every pull request
  and in firefox and webkit nightly (`SMOKE_BROWSER`). Playwright's Linux
  WebKit refuses OPFS in the ephemeral context the smoke test opens, so its run
  sets `SMOKE_EXPECT_MEMORY=1`: persistence checks are skipped and the fallback
  is checked instead. Any other engine without OPFS fails the run rather than
  skipping.
- Import is refused where the demo runs in memory, since the reload that
  follows would lose it; `/_demo/storage` asks the serving tab whether it
  persists. The Demo bar's note uses the same answer.
- OPFS is best-effort storage, which the browser may evict. The demo asks to
  keep it only when the user says so, from the Demo bar or the settings tab:
  Firefox answers `persist()` with a permission prompt, and Chromium decides
  from engagement, so headless chromium always declines. `smoke.mjs` therefore
  checks that the answer shown matches `navigator.storage.persisted()` rather
  than expecting a grant.
- An import replaces the shelf files and then reloads every tab instead of
  reconciling the running server: the serving tab flushes to OPFS and announces
  it is going, and the others wait for that before reloading, or they would
  reload into the old server and see the shelf as it was before the import.
- **Settings → Shelves** works here: `shelves.js` gives the shared app a
  `shelves` capability with `browserStorage: true`, which turns the desktop
  form's new-folder and existing-folder tiles into **In this browser** and
  **Folder on this computer** and drops the remote ones. Demo Shelf stays
  fixed, reported with `fixed: true` so the form offers no Modify or Delete; added shelves live at `/plainshelf/shelves/<id>`, an ID never reused
  while its OPFS data remains. Their list, with each folder's handle, is kept
  in IndexedDB rather than OPFS, because a handle cannot be written to a file.
  Platform calls go to the serving tab as `/_demo/shelves` requests, since only
  it runs Go; the picking tab hands a folder over by saving its handle in
  IndexedDB under a one-time key.
- A folder shelf (Chromium only, experimental) comes from
  `showDirectoryPicker`. When the browser no longer grants write access, the
  shelf is listed with `open_error` and left closed; **Retry** asks
  `requestPermission` in the clicking tab, which needs that click, then has the
  serving tab open it. Files are written with `createWritable`, because
  `createSyncAccessHandle` exists only in OPFS. The OPFS
  backend's sweep of entries memfs does not know would delete files another
  program put in the folder, so memfs records every path it unlinks, removes or
  renames away, and the folder backend removes only those, children first,
  after the writes, and never recursively: a directory that still holds a
  foreign file stays. If any write of a round fails, its removals wait for the
  retry, so a move never deletes the only complete copy, and a file the failed
  write created is removed again rather than left empty. Deleting the shelf
  forgets the mounted tree without touching the folder. The folder must be
  empty or a shelf and at most 512 MiB, since it is held in memory like OPFS.
  Nothing stops `plainshelf-srv` or the desktop app from opening the same
  folder: the browser cannot take their `flock`. `smoke.mjs` covers it in
  chromium through the Settings form with the picker stubbed to return an OPFS
  directory, so the real permission prompt and a disk folder are untested.
- Only the shelf list, book creation, move, trash, zip export and import, CBZ
  import, and the home page were exercised. EPUB import, the reader and the
  source editor are untested here.
