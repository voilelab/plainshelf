# Testing Levels

`AGENTS.md` asks for existing tests to be extended before new ones are added.
It does not say where a test goes, and the level is the expensive half of the
decision: the cheapest place to *write* a test is rarely the cheapest place to *keep* one.
Writing a UI assertion as an end-to-end case takes ten minutes and costs the
project a browser, a server binary and a real shelf on every pull request,
forever.

This page defines five levels, says what each one may touch, and gives seven
rules and four budgets that decide between them. It should answer "which level?"
in about thirty seconds. Where it does not, the answer is usually [R2](#rules).

## Why this page exists

The suite should grow at the bottom and hold at the top. L1 to L3 grow when a
feature brings behavior no existing test can hold (R3). L4
shrank when the assertions that never needed a browser moved down to L3,
`mobile-reader.spec.ts` among them, and again when
the `security-headers` cases that only issued `fetch` calls were deleted as
duplicates of `server/contract/crosscut/security_headers_test.go`, which pins
the same headers, directives and nonce at L2 over more response shapes.

When measuring, `server/contract/apitest` counts as L2 even though it holds no
`_test.go` files: the harness is L2 code that happens to be a package.
`frontend/testing/` is L3 code in the same way.

This page keeps no suite counts or timings. They went stale without changing a
conclusion, so measure when a decision needs the numbers: a `find` per level, the
two runners' own summaries, and the workflow runs on GitHub. The E2E limits under
[Budgets](#budgets) are the exception, and a test checks those rather than this
page.

## The five levels

| | Level | May touch | Lives in | Runner |
|---|---|---|---|---|
| **L1** | Go unit | Pure Go, `t.TempDir()`, in-process fakes, and in `server/` a started `App` — see below | Beside the code: `shelf/`, `internal/`, `server/`, `desktop/`, `reader/` | `go test ./...` |
| **L2** | Go API contract | The real router over `httptest`, a real shelf in a temp dir, the `local_token` gate | `server/contract/<area>/*_test.go`, harness in `server/contract/apitest` | `go test ./...` |
| **L3** | Frontend unit and component | jsdom, components mounted in process, a mocked API client | `frontend/src/**/*.test.ts` next to the module; the mount helper is `frontend/testing/` | `npm --prefix frontend test` |
| **L4** | End-to-end | Real Chromium, a real `plainshelf-srv`, a real shelf on disk, the embedded bundle | `e2e/tests/*.spec.ts`, helpers in `e2e/tests/support/` | `just test-e2e`, or `just test-e2e-smoke` for the pull request's subset |
| **L5** | Manual on device | Anything CI cannot reach: a phone, a desktop window, an SMB share | No code. Steps in `docs/development/`, evidence in the pull request | A person |

### L1 — Go unit

Everything that is a function of its inputs, plus everything that is a function
of a directory you can create with `t.TempDir()`. No listener, no network, no
browser. This is where shelf layout, ID stability, parsing, hashing and task
scheduling belong, and it is the level almost every Go change should stop at.

#### `server/`'s own tests build a whole app, and that is still L1

"In-process fakes" undersells what a `server/` test may do. Seven files there
call `newTestApp` (`server/apptest_test.go`), which opens a real shelf on a temp
dir, opens the store, starts the background worker and blocks on `WaitReady` —
a production `App`, not a fake. One file goes further: `handle_fingerprints_test.go`
drives `app.Handler()` over `httptest`, which is the real router.

That is not a contradiction, because **the line between L1 and L2 is what the
test is about, not what it switches on.** L2 is for what the API promises its
callers: the status code, the body shape, the method gate, the token. L1 is for
everything else, including a test that needs the router as a *means* — because
it injects its own `ResponseWriter` to watch a write deadline move, or reads an
unexported constant, or backdates a file on disk that the harness has no way to
reach. Those cannot be written against `apitest`, and rewriting them so they
could would be rewriting what they check.

The rule that decides it is still the one at the end of the next section: if a
case does not depend on the request or the response, it does not belong in
`server/contract` — whatever it had to start up to get its answer.

### L2 — Go API contract

The HTTP surface: status codes, request and response shapes, JSON field names,
method gates, and the `local_token` boundary. It runs the real router, so it
catches a route that was registered wrongly, which L1 cannot. These tests are
the specification, so per `AGENTS.md` rule 4 you read the matching one before
changing a route.

They live in one package per area of the API, so the directory says where to
look and the compiler says what is shared:

| Package | Covers |
|---|---|
| `server/contract/apitest` | the harness itself: `Env`, the assertions, and in `url.go` every route `server/routes.go` registers |
| `server/contract/books` | books, batches, copies, transfers, import, covers, content stats |
| `server/contract/sources` | sources, assets, content streaming, fingerprints, similarity |
| `server/contract/folders` | folders, folder transfers, trash |
| `server/contract/shelves` | shelves, scans, the book cache, `/api/mode` and `/api/version` |
| `server/contract/platform` | task chains, logs, settings, `/api/server-access` |
| `server/contract/crosscut` | what every route owes whatever it does: security, headers, method gates, read-only, request IDs, error envelopes, shelf resolution, schema versions |

A helper is either exported from `apitest` or private to the one package that
uses it — there is no third option, which is what the split bought. When a new
helper is needed by two areas, it belongs in `apitest`, not in whichever
package happened to need it first.

L2 is not a slower L1. If a case does not depend on the request or the response,
it belongs one level down.

### L3 — Frontend unit and component

Composables, stores, utilities, and components mounted in jsdom against a mocked
API client. No real server and no real browser: a test that needs either is not
an L3 test, it is an L4 test that has not admitted it yet.

Mount through `frontend/testing/mount.ts`, which owns the teardown so no file
has to. Its header lists the handful of shapes that keep their own mount, the
ones where mounting is part of what the test is about, and a new file is almost
certainly not one of them.

`npm --prefix frontend run build` is `vue-tsc` plus Vite, not this suite. Type
checking clean says nothing about whether these tests ran.

The check scripts in `frontend/scripts/` are tests of the source themselves and get
no unit tests of their own. `check-safe-html-sinks.test.mjs` is a check that runs
in this suite.

### L4 — End-to-end

The only level with a browser, a server and a shelf at the same time — so it
should hold only behavior that needs all three at once. That is a short list:
navigation across pages, the embedded bundle actually being served, the desktop
and mobile shell previews, and browser-only APIs such as IndexedDB whose real
behavior jsdom does not reproduce.

It is also the only level whose failures are routinely ambiguous. Its known
traps (preview routing, offline simulation, teardown `ENOTEMPTY`, the pinned
browser revision) are listed under "Mobile and end-to-end tests" in
`docs/development/agent/lessons.md`. Read them before charging a red spec to
your diff.

#### L4 runs in two tiers

A pull request does not run the whole suite. It runs the cases tagged
`@smoke`, and the rest run once a night on `main`:

| Tier | What runs | Browsers | Where | What it gates |
|---|---|---|---|---|
| Smoke | `@smoke` cases | chromium | `ci.yml`, pull requests touching `frontend/`, Go or `e2e/` | the merge |
| Full | every case | chromium, webkit | `nightly.yml`, 03:00 UTC on `main` | the release |

The split exists because the wait before a merge should not grow with the
suite. It costs one thing, and this is it: **a green pull request no longer
means the E2E suite passed.** A change outside the smoke set is checked by
`just test-e2e` before pushing, and by the night after merging; when the night
is red, the workflow opens (or comments on) one issue on this repository.

#### The gate skips what a pull request cannot break

`scripts/ci-changes.sh` maps a pull request's changed files to areas
(`frontend`, `go`, `desktop`, `reader`, `e2e`, `android`, `docs`, `deps`), and
each `ci.yml` job or step runs only for the areas it checks. `deps` is a change
to any module's `go.mod` or `go.sum`, and is the only area the vulnerability
scan runs for: a new advisory should fail the nightly, not every pull request
that touches Go. A docs-only change runs
the docs build and the Go tests, which read the whole repository; a desktop-only
change skips the E2E and wasm jobs. A path the script does not know, including
anything under `.github/`, runs everything, and so does every push to `main`. A
skipped job still reports success, so branch protection keeps the same required
checks. Add a path to the script, with a case in `scripts/test-ci-changes.sh`,
when a new directory belongs to one area.

#### The browser matrix is the nightly's, not the gate's

Chromium is the engine Windows (WebView2) and Android (Chromium WebView) ship,
so it is the one the merge gate runs. It is not the engine the macOS cask
ships: Wails renders there in **WKWebView**, and for a long time no E2E
case had run against a WebKit build — `desktop-shell.spec.ts` included. The nightly
therefore runs a second round on Playwright's `webkit`.

`E2E_BROWSERS` picks the round, as a comma-separated list; it defaults to
`chromium`, so a local `just test-e2e` and the gate are unaffected and need no
extra browser download. `nightly.yml` sets `chromium,webkit` and installs both.

Two limits, easily conflated:

- Playwright's `webkit` is neither Safari nor WKWebView — it is the same WebKit
  core in a different embedder. A green webkit round means no chromium-only
  assumption was found, **not** that the macOS desktop app is covered. Only a
  real macOS runner would say that, and that is out of scope here.
- `firefox` is available in `E2E_BROWSERS` but is not run anywhere. Gecko is not
  an engine this project ships against, so a third round would spend nightly
  time on a target with no users. Run it by hand if a rendering question makes
  it worth an answer.

The smoke tier is a budget of its own, at most 20 cases, and its
job is to notice that the product is broken, not to cover behavior. It holds one
case per critical journey:

| Journey | Cases |
|---|---|
| Import and render | `import-book` (txt, markdown, HTML sanitisation), `import-epub` (TOC) |
| Reading and progress | `read-history` (record and clear) |
| Browsing | `library-search` (filter and restore) |
| Editing a source | `source-editor` (edit and see it in the reader; create, switch and delete) |
| Security | `security-headers` (the app boots with no CSP violation) |
| Mobile read-only | `mobile-read-only` (routing, reachability, hidden writes, rejected write) |

Tag with Playwright's own option, `test('…', { tag: '@smoke' }, async …)`, so
`--grep @smoke` finds it. Adding a case to the smoke tier is not free: it is on
the critical path of every merge, so it needs the same net-zero argument R4 asks
for, against the 20-case limit rather than the 40-case one.

The suite runs `fullyParallel`, at two workers on CI and half the local cores
otherwise. That is safe because a server is per spec file rather than per
suite: `startServer()` in `e2e/tests/support/server.ts` mints its own temp
shelf, its own store and a port from this worker's own band on every call.

### L5 — Manual on device

Some behavior has no runner. Recording it as L5 is the answer to it, not an
admission that a test is missing:

- Android WebView behavior, which Playwright's browser-context APIs do not fully
  drive; native-only checks need raw CDP.
- Device and emulator networking — host loopback is `10.0.2.2` on the
  emulator, and a physical device needs a LAN-reachable server.
- Wails desktop windowing, which does not run in a headless container at all.
- SMB shelf behavior, where latency is the thing under test.
- Cover loading through Capacitor's native HTTP bridge on a real device.

L5 work is verified in the pull request's **Manual verification** section:
environment, steps, result, screenshot. A claim without those four is not an L5
verification, it is a guess.

#### Layout checks with no runner

One more category landed here when the E2E suite was shrunk, and it is worth naming because it is
the least comfortable part of that change. A handful of E2E cases asserted
things only a layout engine can answer — that a control clears the fold, that a
row does not overflow its container, that a form taller than the screen still
scrolls to its Save button. jsdom resolves no layout and no `var()`, so those
cannot go to L3; and the E2E budget had no room for them. They are
checked by eye when the surface around them changes:

| Surface | What to look at | Was |
|---|---|---|
| Book detail, 1280×720 and 390×844 | Title, reading progress and the primary action clear the fold, in both locales | `book-detail.spec.ts` |
| Dashboard with one recent book | The "recent reading" cover stays capped rather than stretching the row | `read-history.spec.ts` |
| Library toolbar at 1600/1280/800 | The last control ("Import") stays inside the header; 1024 is back in `library-rescan.spec.ts` | `library-rescan.spec.ts` |
| Mobile shelf editor at 360×480 | The page itself scrolls, so "Save and continue" is reachable | `mobile-shelves.spec.ts` |
| Mobile reader at 320×844, toolbar open | The six controls stay thumb-sized rather than squeezing, and a recalled gesture hint clears the toolbar instead of sitting behind it | `mobile-reader.spec.ts` |
| Mobile reader, a chapter with a wide code block | The block scrolls sideways on its own without turning the chapter, and does not stretch the column | `mobile-reader.spec.ts` |

Two of these were regressions once, so this is a real cost, not a tidy-up. A
change to one of these surfaces includes it in its
[screenshots](#frontend-changes-unit-tests-or-screenshots).

The last two rows keep less than they look like. Each had a *declaration* under
it as well as a geometry (`min-height: 44px`, `touch-action: pan-x`), and a
declaration does not need a layout engine, only the file it is written in. Those
halves went to `frontend/scripts/check-style-contracts.mjs`, which fails the
build when the rule is dropped. What is left by eye is the part a declaration
cannot promise: that nothing else squeezes the controls at 320px, and that the
block's own scrolling wins over the page's.

## Decision tree

```text
Can the behavior fail without a browser and without an HTTP server?
├─ yes → Is it Go?
│         ├─ yes → L1
│         └─ no  → L3
└─ no  → Can it fail without a browser?
          │      (status code, JSON shape, route gate, local_token)
          ├─ yes → L2
          └─ no  → Can a component mounted in jsdom reproduce it?
                    ├─ yes → L3
                    └─ no  → Can CI's Chromium plus server reach it?
                              ├─ no  → L5
                              └─ yes → Is it worth an E2E slot? (R4, budgets)
                                        ├─ yes → L4, and delete one
                                        └─ no  → no automated test (R2)
```

## Rules

**R1 — Lowest level first.** Write the test at the lowest level that can fail
for the reason you care about. "It is more realistic higher up" is always true
and is not a reason; realism you cannot afford to run is not realism.

**R2 — "No automated test" is a legal answer.** Say so in the pull request and
say why: the behavior is cosmetic, or it is L5, or the cost of pinning it
exceeds what it protects. An honest refusal reviewed by a person beats a test
nobody trusts.

**R3 — Extend an existing test first; add one only when needed.** A ticket is
not a reason for a test of its own. Look for a test that already covers the
behavior and add the input or assertion there. Add a new test only when both hold:

- no existing test can take the case without mixing unrelated behaviors;
- a silent break would cost something: lost data, a race, a security boundary,
  wrong parsing, or a main path that stops working.

Wording, element order, styling, default values, and behavior a lower-level test
already covers need no test of their own; R2 applies, and a visible change is
checked with [screenshots](#frontend-changes-unit-tests-or-screenshots). A bug fix follows the same
rule, with at most one new regression test, at the lowest level that reproduces
the bug.

**R4 — A new E2E case is net-zero.** Adding one means deleting or merging
another in the same pull request. The E2E suite is a fixed-size budget, not a
growing one; see the budgets below.

**R5 — Deleting a test costs one sentence.** Name what it covered and where
that coverage now lives (another level, the type system, or nowhere and why
that is acceptable). No ceremony, no approval round. Deletion has to be
cheaper than accumulation or accumulation always wins.

**R6 — A flaky test is fixed within two weeks or deleted.** Not skipped, not
retried, not quarantined indefinitely. A test nobody believes is worse than no
test, because it teaches people to ignore red. Tracking is manual today.

**R7 — Automate a manual step after it appears in three consecutive pull
requests.** Before that, repeating it by hand is cheaper than owning an
automation for it. A step done once is not a process.

## Frontend changes: unit tests or screenshots

What a frontend change touches decides how it is checked:

| The change touches | Unit tests | Before and after screenshots |
|---|---|---|
| Internal logic only: state, data, API calls, parsing, routing | Consider extending one, by R3 | No |
| Internal logic that changes what the user sees | Always consider one for the logic, by R3 | Yes, as indirect evidence |
| Only what the user sees: layout, styling, wording, icons, element order | None | Yes, and nothing else |

A change is UI-only when it alters markup, CSS or text and leaves behavior alone.
A new condition that shows, hides or disables something is logic, and so is a
changed event handler.

When logic changes what the user sees, the screenshots show its result for the
states captured, not that the logic is right for other inputs. They do not settle
whether a unit test is needed: decide that by R3, and say in the pull request
which test was extended or added, or why none was.

A UI-only change adds no test at any level, E2E and style contracts included.
Existing tests and gates still run. When one fails only because it pinned the old
look, update it or delete it under R5.

The screenshots:

- Take the before image from the base commit and the after image from the
  branch, with the same page, data, viewport, theme and language. The
  [setup guide](setup.md#before-and-after-screenshots) has the steps.
- Cover each state the change affects: phone and desktop widths when the layout
  differs between them, both themes when a color changes.
- Use mock data. The repository is public, so no private titles, paths or tokens.
- Show the images to the reviewer, in the conversation or in the pull request
  description. A file path or "I compared them" does not count. When they are only
  in the conversation, say so in the pull request's **截圖** line.

A preview in a browser does not replace an [L5](#l5-manual-on-device) check for
behavior only a device has.

## Budgets

| Budget | Limit | Checked by |
|---|---|---|
| PR gate wall clock (`ci.yml`) | ≤ 10 minutes | Nobody automatically; look at recent runs |
| E2E cases in total | ≤ 40 | `TestE2ECaseBudgets` |
| E2E cases in the PR gate (`@smoke`) | ≤ 20 | `TestE2ECaseBudgets` |
| E2E cases in one spec | ≤ 5 | `TestE2ECaseBudgets` |

**When a budget is exceeded, the answer is to delete tests, not to raise the
budget.** A budget that moves whenever it binds is a description, not a limit.
Being under one is the normal state, not slack to spend, so R4 still holds: a new
E2E case means deleting or merging another in the same pull request.

## Job time limits

Each job's cap is its `timeout-minutes` in `.github/workflows/ci.yml` and
`nightly.yml`. To choose one, take the slowest of the job's last three green runs
on `main`, double it, round up to a whole minute, and never go under 5.

- Base it on the slowest run, not the median. A run that misses the Playwright
  browser cache takes much longer, and a cap that turns a cold cache into a red
  build teaches people to re-run CI.
- The jobs that compile the desktop or reader module on Linux install GTK and
  WebKitGTK first, and that install varies a lot between runs. Leave room for it.
- A cap counts only the time a job executes. The wall clock of the whole run also
  includes waiting for a runner, so a run near the budget says nothing about how
  close a job is to its cap.
- A new job has no runs to go by, so start it with a generous cap and tighten it
  this way later.
- Most jobs wait for `frontend`, so time added there delays all of them.

**A job that hits its cap is a regression to explain, not a number to raise.**
Change the cap only when the new time is one the project has decided to accept.

### Where the time goes

Both test jobs print their ten slowest cases at the end of the log and into the
GitHub job summary — no artifact to download:

- `frontend/scripts/slowest-tests-reporter.mjs`, wired up in
  `frontend/vite.config.ts` (the Vitest config lives there; there is no
  `vitest.config.ts`).
- `e2e/slowest-tests-reporter.ts`, wired up in `e2e/playwright.config.ts`
  alongside the `list` reporter that already times each case.

The E2E job retries a failed case **once** on CI, not twice. A retry buys one
thing, telling a genuinely flaky test from a broken one, and one is enough for
that; the second attempt only lets a test that fails half the time pass anyway,
which is the outcome R6 exists to prevent.

`go test` has no equivalent here on purpose: getting per-test durations out of
it means `-json`, and that trades readable failure output for a report on a job
whose tests are quick. It gets `-timeout 2m` per package binary instead,
which is what makes a hung test panic with its goroutine dump while the runner
is still alive — a job killed by `timeout-minutes` leaves no stack at all.

## Where this fits

- `AGENTS.md` working rule 3 routes here for the level decision.
- `docs/development/agent/judgment.md` holds the minimum checks per area — which
  commands to run, as opposed to which level to write at.
- `docs/development/agent/lessons.md` holds the verified traps per level.
