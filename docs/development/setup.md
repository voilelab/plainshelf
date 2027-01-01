# Local development setup

Use this page to build, test, and run PlainShelf from source. For release
installation, see [Installation](../installation.md).

## Prerequisites

| Tool | Version | Purpose |
|---|---:|---|
| Go | 1.27.5 or newer | server, core library, desktop backend |
| Node.js | 22.22.2+ (22.x) or 24.15.0+ (24.x) | frontend and end-to-end tests |
| npm | bundled with Node.js | JavaScript dependencies |
| just | recent | repository task runner |
| zsh | recent | shell used by the `justfile` |

These minimum versions come from jsdom's Node.js requirements.

Node.js has a ceiling as well as a floor. From Node.js 26 the runtime defines
its own experimental `localStorage` global, which leaves `window.localStorage`
undefined inside Vitest's jsdom environment; unit-test files then fail on
import with `Cannot read properties of undefined (reading 'getItem')`. The unit
suite passes on Node.js 22, which CI runs, and on 24, which the Docker image
builds the frontend with; it fails on 26. Node.js 25 has not been tried.

The desktop app and the standalone reader are both built with Wails v3, which
links GTK 4 and WebKitGTK 6.0 through cgo on Linux whenever the `desktop` or
`reader` module compiles, so even their `go test` and `golangci-lint` need them
there (`libgtk-4-dev` and
`libwebkitgtk-6.0-dev` on Ubuntu 24.04); see the
[Wails v3 installation guide](https://v3.wails.io/getting-started/installation/).
Android development has [additional prerequisites](android.md).

## Install dependencies

From the repository root:

```bash
npm --prefix frontend ci
```

The end-to-end package installs its own dependencies when `just test-e2e` runs.

## Frontend-only development

Use mock data when backend behavior is not needed:

```bash
VITE_USE_MOCK_API=true npm --prefix frontend run dev
```

Vite serves the UI at <http://localhost:5173>.

Mock data is development-only. Put it behind `if (USE_MOCK_API)`, a constant
from `src/api/client.ts` that is `false` in a production build, so the bundler
drops the branch and everything only it uses. After a build,
`npm --prefix frontend run check-mock-content` fails if mock data reached
`frontend/dist`. A new mock needs a distinctive string in that script's
`MARKERS` list.

### Design catalog

Open `/?design-catalog=1` on any running frontend to see the color tokens, font
sizes, and shared components in the light and dark themes side by side. The
page uses fixed sample data: it needs no shelf, calls no API, and leaves your
theme setting alone.

Tokens and font sizes are read from the loaded stylesheets, so a new token in
`src/styles.css` appears without editing the catalog. When you add a shared
component or a state to one, add it to
`src/features/design-catalog/components/DesignCatalogPanel.vue`. A dialog or
menu opens in the theme of the column you open it from. Escape dismisses the
toasts; reload to bring them back.

### Before and after screenshots

A change to what the user sees is compared
[by screenshot](testing-levels.md#frontend-changes-unit-tests-or-screenshots).
Run the base commit and your branch side by side on mock data:

```bash
git worktree add --detach /tmp/plainshelf-before "$(git merge-base origin/main HEAD)"
npm --prefix /tmp/plainshelf-before/frontend ci
VITE_USE_MOCK_API=true npm --prefix /tmp/plainshelf-before/frontend run dev -- --port 5181 --strictPort
# In a second terminal:
VITE_USE_MOCK_API=true npm --prefix frontend run dev -- --port 5182 --strictPort
```

Capture the same path on both ports with the same window size. Add
`?desktop-shell-preview=1` for the desktop shell. The mobile shell
(`?mobile-shell-preview=1`) has no shelf in mock mode, so add one from a
[local server](#run-the-local-server) that holds made-up books.

Remove the worktree afterwards with
`git worktree remove --force /tmp/plainshelf-before`.

To put the images in the pull request, drag them into the description on GitHub,
or run `gh pr edit <number> --attach ./before.png --attach ./after.png` with `gh`
2.99.0 or newer. Claude Code cloud sessions can do neither, so they post the
images in the conversation.

## Run the local server

The Go server embeds the built frontend, so build it first:

```bash
just build-server-frontend
mkdir -p workspace
cp cmd/plainshelf-srv/conf/config.yaml workspace/config.yaml
cd workspace
go run ../cmd/plainshelf-srv/main.go -conf config.yaml
```

Open <http://127.0.0.1:20000>. The sample config stores data below the current
working directory and protects mutating API requests with an ephemeral local
token injected into the served frontend.

`just build-server-backend` builds the same server as a versioned
`plainshelf-srv` binary in the repository root instead of running it.

## Run the browser-only demo

`just run-wasm-demo` builds the [demo](../try-the-demo.md), the frontend plus
the server compiled to WebAssembly, with `just build-wasm-demo` into
`workspace/wasm-demo` and serves it on port 5180. `just test-wasm-demo` runs
the smoke test CI gates it with. `cmd/plainshelf-wasm/README.md` covers the
build.

## Run checks

| Scope | Command |
|---|---|
| Frontend unit tests | `npm --prefix frontend test` |
| Frontend type-check and build | `npm --prefix frontend run build` |
| Go tests for the server, desktop and reader | `just test-go` |
| Go lint for the same three modules | `golangci-lint run`, `(cd desktop && golangci-lint run)`, `(cd reader && golangci-lint run)` |
| End-to-end tests | `just test-e2e` |

Run the narrowest relevant check while iterating, then run the full check for
every area changed before opening a pull request.

Continuous integration adds four frontend gates to that list:
`npm --prefix frontend run check-mock-content`,
`npm --prefix frontend run check-boundaries`,
`npm --prefix frontend run check-exports`, and
`npm --prefix frontend run check-licenses`. The export check fails on an `export`
in `frontend/src` that no other non-test file reads, so a module's exports stay
its interface rather than a list of internals. Drop the `export` when nothing
needs it; when a unit test is the only reader and the seam is worth keeping,
record it in the allowlist at the top of `frontend/scripts/check-exports.mjs`.

Every frontend build, the Wasm demo's included, also emits
`licenses/third-party.txt` into its output directory with
`rollup-plugin-license`: the license text of every npm package the bundle
actually contains, linked from Settings → System → About. It does not see inlined icons,
fonts, Android native libraries or data a package licenses separately from its
code, so those keep hand-maintained notices in `frontend/public/licenses/`.

The Go shelf is the only reader of the book package format, the Android app's
pCloud shelf included, and `shelf/testdata/conformance/` pins what it reads. A
change to how a shelf is read belongs in that dataset; the dataset's own README
explains the contract.

Dependency vulnerability scanning is CI-only and not in the table either.
`.github/workflows/vulncheck.yml` runs `govulncheck ./...` in each of the three
Go modules under both `GOOS=linux` and `GOOS=darwin`, all on a Linux runner. The
nightly runs it and gates the release; a pull request that changes a `go.mod` or
`go.sum`, and every push to `main`, run it and gate the merge. Wails v3 cannot
load for darwin without cgo, so the desktop and reader darwin scans pass
`-tags purego`: they read Wails' purego backend, not the cgo one the released
apps use. npm advisories come from GitHub's
Dependabot alerts instead of a CI job. To reproduce a `govulncheck` failure
locally, install it with a Go at least as new as the one `go.mod` targets — built by an older Go it
fails while loading packages, with `requires newer Go version`, before it scans
anything. `SECURITY.md` explains why npm has no CI scan.

## Versioning

Git release tags are the source of truth for the PlainShelf product version.
Tags must use `vMAJOR.MINOR.PATCH` with an optional SemVer prerelease suffix,
such as `v0.8.0` or `v0.8.0-beta.1`. Build scripts derive development versions
from the latest release tag, the number of subsequent commits, and the current
commit hash. Tags are created by the release workflows; see
[Releasing](releasing.md).

The server and the Settings **About** section expose the full build version. A
macOS bundle uses the numeric `MAJOR.MINOR.PATCH` core required by the platform,
so a `v0.8.0-beta.1` build reports `0.8.0` in its bundle metadata while retaining
the full prerelease version in the app. The private frontend and end-to-end npm
packages stay at `0.0.0`; their package metadata is not a product version.

The Homebrew casks record the latest stable release. Publishing one opens a PR
that runs `scripts/update-cask.sh <tag>` against its assets (see
[Releasing](releasing.md)). That single step pins both `plainshelf.rb` and
`bookpkg-reader.rb` from the same tag, so the desktop cask and the reader cask it
depends on stay in sync.

## Desktop app

```bash
just run-desktop
```

The desktop app's **read** action opens the standalone reader in its own
window (it shells out to it). On macOS, to test against the reader you are developing rather
than the brew-installed one, build it first with `just build-reader`; `just
run-desktop` then auto-detects `reader/build/bin/PlainShelfReader.app` and opens
reads with it. Override the target explicitly with `just run-desktop
/path/to/PlainShelfReader.app`, or by exporting `PLAINSHELF_READER_APP` (a `.app`
path/name is launched via `open -a`); an already-set `PLAINSHELF_READER_APP` takes
precedence. Because the dev and brew readers share a bundle id, keep only the one
you want registered with LaunchServices if `open -a` activates the wrong copy.

On Windows and Linux the **read** action starts the reader executable directly,
without waiting for it to exit. It uses `PLAINSHELF_READER_APP` when set (the
executable's path), otherwise a `PlainShelfReader` executable next to the
desktop executable, otherwise `PlainShelfReader` on `PATH`. Build one with
`(cd reader && go build -o PlainShelfReader .)` (`PlainShelfReader.exe` on
Windows). Without one, reading falls back to the in-app reader with a message.

Run the standalone reader on its own with `just run-reader`, or
`just run-reader path/to/book.bookpkg` to open a book straight away.

`just run-desktop` is a plain `go run .`: Wails v3 has no zero-config `wails
dev`, so a frontend change needs `npm --prefix frontend run build` and a
restart. Create a release-style desktop build with `just build-desktop`, which
runs `go tool wails3 task package:darwin` from `desktop/Taskfile.yml`;
`just package-desktop-mac` then zips that app the way the Homebrew cask expects.

The standalone reader accepts `-book`, `-shelf`, and `-section` using Go's flag
syntax. String flags consume the next argument as their value, even if it begins
with `-`. Parsing errors stop startup before the window opens. Omit `-section` or
use a negative value to resume saved progress; `-section 0` opens the first section.

Only one reader process runs at a time. A second launch, such as the desktop's
`open -n` read action, forwards its arguments to the running reader and exits;
the running reader parses them with the same flags, checks that `-book` names a
folder containing `book.json`, and opens it in a new window. A book that is
already open focuses its window instead, and a window still waiting for a book
takes the new one. A forwarded path that is not a book package shows an error
and leaves every open window as it was. Closing a window saves that book's
progress and closes only that book; closing the last window quits the reader.

## Android app

The Android client is experimental and reuses the Vue frontend through
Capacitor. It reads from a PlainShelf server, a shelf folder on pCloud, another
device or WebDAV server, or a local shelf inside the app. See [Android development](android.md) to build and run it, and
[Android app](../guide/android-app.md) for its shelf sources and setup.

## Docker image

Build the container image from the repository root:

```bash
docker build -t plainshelf .
```

Run it as [Docker](docker.md) describes, with `plainshelf` in place of the
published image name.

## Documentation site

The site is built with [Zensical](https://zensical.org/), which reads `mkdocs.yml`:

```bash
pip install -r requirements.txt
zensical serve
```

`zensical build --strict` is the check CI runs. It fails on a broken link or anchor,
but not on a navigation entry without a file; `internal/repocheck` catches that.
Zensical is still in 0.x, so `requirements.txt` pins one version. Dependabot opens
pull requests for it only for security fixes, so upgrade it by hand and compare the
built pages.

## Repository layout

```text
cmd/plainshelf-srv/  server entry point
cmd/plainshelf-wasm/ browser-only demo: the server compiled to WebAssembly
shelf/               filesystem-backed library core
server/              HTTP API and server runtime
frontend/            Vue web UI and Capacitor Android project
desktop/             Wails desktop client
reader/              Wails standalone .bookpkg reader
mobile/              embedded server bound for the Android app
internal/            shared internal Go packages
e2e/                 Playwright end-to-end tests
docs/                user and contributor documentation
```

## Code style

- Format Go with `gofmt` and keep `go test` green.
- Validate Vue and TypeScript with the frontend build.
- When behavior changes, extend an existing test first; add a new one only when
  [R3](testing-levels.md#rules) calls for it.
- Keep user-facing behavior in `docs/`; release notes come from pull request
  titles and labels (see [Releasing](releasing.md#release-notes-labels)).
