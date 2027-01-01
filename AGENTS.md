# PlainShelf — agent project guide

PlainShelf is a local-first reading library approaching its `1.0.0-rc1` release candidate, at which the on-disk format freezes.
The Go server embeds a Vue frontend and is also used by Wails desktop and experimental Capacitor Android clients.

## Product constraints

- The shelf filesystem is the source of truth; do not introduce a database as
  the authoritative book store.
- Stable book IDs must survive title changes and moves between folders.
- Keep single-user, local/private operation as the default.
- DRM removal, OCR, multi-user accounts, cloud sync, public sharing, and plugins
  are outside the current scope unless the user changes it.
- Kindle, KEPUB, DJVU, DOCX, and comic archives other than CBZ can be
  imported, DRM or not, but only to be kept unchanged in a `file` source and
  downloaded. Do not promise that they can be read.
- PDF is kept as its original file in a `pdf` source and read from it; PlainShelf
  does not convert, OCR, or edit it.
- EPUB is converted at import to text/Markdown, or to an `images` source when
  the user picks comic pages, which is what the reader reads; the original file
  is also kept unchanged in an `epub` source that never becomes the current
  source. The one place that renders an EPUB is the web and desktop apps' view of
  the kept original, in a script-less sandboxed iframe whose sections carry
  their own content security policy; do not render one anywhere else.
- The desktop app opens a PDF or EPUB original of a writable local shelf in the
  system's default program in place, so that program's edits reach the shelf.
  Any other shelf, and every shelf in the Android app, opens a read-only copy.
- FB2 is converted at import to text/Markdown, which is what the reader reads;
  the original is kept unchanged in a `file` source. A file that cannot be
  converted is still imported, with only that original.
- CBZ is unpacked into an `images` source, which is what the reader reads, and
  the archive is also kept unchanged in a `cbz` source that never becomes the
  current source. Pages keep their original image type; do not transcode them.
- The Android client may read a shelf from pCloud, but only as a read-only
  storage backend. That is not cloud sync: it writes nothing back.
- Treat data-format, public API, and security changes as compatibility-sensitive.

## Repository map

| Path | Responsibility |
|---|---|
| `cmd/` | entry points: `plainshelf-srv` server and `plainshelf-wasm` browser demo |
| `shelf/` | filesystem-backed library core |
| `server/` | HTTP API, security, and runtime |
| `internal/` | shared Go internals: EPUB import, hashing, sketches, version |
| `frontend/` | Vue UI and Capacitor Android project |
| `desktop/` | Wails desktop client |
| `reader/` | Wails standalone `.bookpkg` reader app |
| `mobile/` | gomobile-bound embedded server for the Android app |
| `e2e/` | Playwright end-to-end tests |
| `docs/` | user and contributor documentation |
| `scripts/` | version and toolchain helpers called by `justfile` and CI |
| `formal/` | Lean models and proofs of frontend logic |

## Commands

The Go build embeds `frontend/dist`; build the frontend before Go builds or tests when that directory is absent or stale.

| Scope | Command |
|---|---|
| Install frontend deps | `npm --prefix frontend ci` |
| Frontend unit tests | `npm --prefix frontend test` |
| Frontend type-check + build | `npm --prefix frontend run build` |
| Frontend module boundaries | `npm --prefix frontend run check-boundaries` |
| Frontend unused exports | `npm --prefix frontend run check-exports` |
| Frontend build has no mock data (after build) | `npm --prefix frontend run check-mock-content` |
| Frontend theme-token style contracts | `npm --prefix frontend run check-style-contracts` |
| Frontend dependency licenses | `npm --prefix frontend run check-licenses` |
| Version resolver | `./scripts/test-resolve-version.sh` |
| CI change detection | `./scripts/test-ci-changes.sh` |
| Main Go module | `go test ./...` |
| Desktop and reader Go modules | `(cd desktop && go test ./...)`, `(cd reader && go test ./...)` |
| Go lint (all three modules) | `golangci-lint run`, `(cd desktop && golangci-lint run)`, `(cd reader && golangci-lint run)` |
| All Go tests with frontend build | `just test-go` |
| End-to-end tests | `just test-e2e` |
| Wasm demo smoke | `just test-wasm-demo` |
| Lean proofs and vectors (not in CI) | `(cd formal && lake build && lake exe vectors)` |
| Mock frontend | `VITE_USE_MOCK_API=true npm --prefix frontend run dev` |

The mock-content, boundary, export, style-contract, license, version-resolver, CI change detection, docs build (`zensical build
--strict`), and wasm demo smoke checks are pull-request gates in `.github/workflows/ci.yml`; its Android build and Android
Go library jobs are not gates yet.

`just` uses `zsh`. If either is unavailable, run the underlying commands from
the `justfile`.

## Working rules

1. Inspect the relevant code, tests, and nearby documentation before editing.
2. Preserve unrelated working-tree changes and avoid broad refactors unless
   they are part of the request.
3. For behavior changes, extend an existing test first and add a new one only
   when R3 in `docs/development/testing-levels.md` calls for it; that page also
   selects the level. A visible frontend change needs before and after screenshots
   shown to the user; a UI-only change gets those and no new test. Run the
   narrowest relevant check while iterating and the full affected-area check
   before completion.
4. For server API changes, read the matching
   contract package under `server/contract/` and preserve the `local_token`
   security boundary.
5. For changes to how a shelf is read or written, update the fixtures in
   `shelf/testdata/conformance/`. The Go shelf is the only reader of the format,
   the Android app's pCloud shelf included; the frontend parses none of it.
6. In the frontend, the mobile stack reaches the bundle only through
   `src/shells/mobile`, and a feature directory is private to itself. A stray
   static import silently returns the mobile stack to the embedded web build and
   only `npm --prefix frontend run check-boundaries` notices.
7. Update user-facing docs when setup, configuration, storage, or behavior
   changes. Release notes are pull request titles grouped by label: write the
   title as the user-visible effect and give the PR one category label
   (`docs/development/releasing.md`); a compatibility break also gets
   `breaking`.
8. Report checks that were not run or could not pass; do not imply verification.
9. Reply to the user in Traditional Chinese; keep commit messages, code comments, and repository docs in English.

## Required guidance

Before every task, read and follow [judgment](docs/development/agent/judgment.md),
[comments](docs/development/agent/comments.md), [maintenance](docs/development/agent/maintenance.md),
and the relevant sections of [lessons](docs/development/agent/lessons.md).
For tracked tickets, follow the complete [ticket workflow](docs/development/agent/workflows/work-ticket.md).
For documentation synchronization, follow the complete [docs workflow](docs/development/agent/workflows/update-docs.md).
For prose cleanup, follow the complete [unslop workflow](docs/development/agent/workflows/unslop.md).
For a comment cleanup pass, follow the complete [no-comments workflow](docs/development/agent/workflows/no-comments.md).
To check the Android app without a device, follow the complete [wasmdroid workflow](docs/development/agent/workflows/test-android-wasmdroid.md).
These are required instructions: open linked files explicitly if your tool does
not expand links. See the [loading map](docs/development/agent/index.md) for tool adapters.
