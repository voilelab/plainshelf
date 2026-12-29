# Test the Android app in wasmdroid

[wasmdroid](https://github.com/Aditya1404Sal/wasmdroid) runs an arm64 Android
in a browser tab, without KVM. Use it for a quick Android check in a container
that has no device and no usable emulator. If a device or a KVM emulator is
available, use that instead ([android.md](../../android.md)).

## Status: works for the basic app flows

Run on 2026-12-24 in a cloud container, with wasmdroid commit `16fe705` (its
v0.0.1 downloads), headless Chromium with software WebGL2, and the debug APK of
commit `1cbff45`. The image had Android 17 and WebView 158. The export rows are
from a second run that day, with wasmdroid commit `fbafdc7` and the APK of
commit `1e7b393`; the landscape row is from 2026-12-25, with wasmdroid commit
`fbafdc7` and the APK of commit `5594bf7`. The local shelf, WebDAV, LAN share
and devtools rows are from later that day, with wasmdroid commit `0be2318` and
the APK of commit `0be9202`.

| Tried | Result |
|---|---|
| App start, settings, back button | Works |
| Connect to a `plainshelf-srv` running inside the phone, list and open a book | Works |
| Download a book, stop the server, read the book | Works |
| Export a comic, a PDF, an illustrated Markdown book, and kept CBZ and EPUB originals | Works; each file in `Documents/PlainShelf/` has the SHA-256 of the server's download |
| Export a downloaded PDF with the server stopped, then export it again over the first file | Works |
| Fill the phone's storage to test a full disk | Not possible: `fallocate` is refused, and writing the file instead ran the 16 GB host out of memory and killed the browser |
| Open an external link | Opens the phone's browser as a Custom Tab; the target page was not checked |
| Create a local shelf, import several files through the system picker, edit, trash and restore | Works |
| Export a local shelf as a zip and import it again | Works |
| Connect to another PlainShelf over WebDAV, with the server's `dav_export` on `127.0.0.1:20001` inside the phone | Works, including reconnecting with pasted share text after the token changed |
| Share a local shelf on the network | Starts on the phone's `10.0.2.15`; checked only from the phone's own Terminal |
| Read the app's DOM over the WebView's devtools socket | Works; see step 5 |
| Landscape with the navigation buttons on either side | Works; run `wm user-rotation lock 1` or `lock 3` in the Terminal, and `lock 0` before changing sides |
| adb | Not possible: this version's local page has no **Allow adb** setting |
| QR scan | Not possible: the phone has no camera service |

Android took under a minute to start and the APK about half a minute to install.
Most app screens settled within ten seconds.

## What it can and cannot check

- It covers the flows marked as working above.
- Leave the QR scan, LAN discovery and performance checks for a physical device.
- It is not a CI gate, and a pass is not a device verification. Name wasmdroid
  as the environment in the pull request's **Manual verification** section.

## Before starting

- It is young third-party code. Read `local/run.mjs` and
  `local/serve-local.mjs` again when the commit differs from the ones above.
- Use the local run, not wasmdroid.dev, and never enter real tokens, accounts or
  books in the phone. Use a throwaway shelf and server.
- If the session's permission settings refuse a step, stop and tell the user
  which step and why it is needed. Do not reach it another way.
- Keep everything outside the repository, in the session's scratch directory.
  The local run needs Node 22 or later and about 1.4 GB of disk; the phone uses
  2 GB of memory on top of the browser's own.

## 1. Get the debug APK

CI's `Android build` job uploads `plainshelf-debug-apk`, kept for seven days.
List the artifacts of the run for the commit under test, then download that one:

```bash
gh api "repos/voilelab/plainshelf/actions/runs?head_sha=<full sha>" --jq '.workflow_runs[] | "\(.id) \(.name)"'
gh api repos/voilelab/plainshelf/actions/runs/<run id>/artifacts --jq '.artifacts[] | "\(.id) \(.name)"'
gh api repos/voilelab/plainshelf/actions/artifacts/<artifact id>/zip > apk.zip
```

The APK is arm64 only, which is what wasmdroid runs. Without an artifact, build
it as [android.md](../../android.md) describes.

## 2. Start wasmdroid

```bash
git clone --depth 1 https://github.com/Aditya1404Sal/wasmdroid
cd wasmdroid && node local/run.mjs
```

Run the second command as a tracked background task so that it can be stopped by
its id. The first run downloads about 1.3 GB and checks each file's SHA-256. It
serves `http://127.0.0.1:8497`.

Keep the browser open between steps: launch the preinstalled Chromium from
Playwright in a second background task with `--remote-debugging-port`, and
attach to it with `chromium.connectOverCDP` for each step. Closing the page
loses the phone. Launch with `chromium.launchPersistentContext('')`: in a
`browser.newContext()` the phone's `/data` turned read-only while files were
being added, and the page then refused every file and APK. Open the address above, press **Start** and wait until the
phone's home screen is drawn. The page says "Running" before that, and an APK
given to it then is refused with "Android is not ready yet".

The local page needs no separate relay. If a newer version offers adb there, try
it and record the steps here.

## 3. Install the app

Set the APK on the page's `#apkfile` input. The page reports "Installed and
opened: lab.voile.plainshelf". The app shows an empty background for up to half
a minute before its first screen. If it stays blank, open the page's
**Terminal**, a root shell in the phone, and read `logcat -d`.

## 4. Reach a test server

The phone's network refuses the host and its LAN by design, so `10.0.2.2` does
not reach the host as it does in the Android emulator. Run the server inside
the phone instead:

1. Build it from the commit under test, after the frontend, with
   `CGO_ENABLED=0 GOOS=linux GOARCH=arm64 go build ./cmd/plainshelf-srv`.
2. Set the binary, a config that listens on `127.0.0.1:20000`, and a seed script
   on the page's `#filesinput` input. They land in `/sdcard/Download`.
3. From the Terminal, run the script with `sh`. It copies the files to
   `/data/local/tmp`, which allows executing them, starts the server there and
   imports a test book with `curl`.
4. In the app, add a **PlainShelf server** shelf at `http://127.0.0.1:20000`.

## 5. Check and report

Drive the app with Playwright's mouse on the phone's canvas and take a
screenshot for each result; the canvas has no DOM to query.

To read the app's text or run a script in it, use the debug APK's devtools
socket, `@webview_devtools_remote_<pid>` in the phone's `/proc/net/unix`. The
host cannot reach it, so add a small static arm64 program that sends
`Runtime.evaluate` over that socket, and run it from the Terminal. Use real
touches for gestures, the back button and the file picker. To change pages from
a script, use the app's own router; a hand-made `history.pushState` opens
`https://localhostundefined/` in the phone's browser.

Five things look like app bugs and are not:

- `keyboard.type` loses Shift inside the phone, so `:` arrives as `;`. Hold
  Shift with `keyboard.down` and press the key.
- The reader leaves only on two back presses within two seconds.
- Going straight from `lock 1` to `lock 3`, or back, usually leaves
  the navigation buttons drawn on the old side, over the app. Android's own
  Settings app shows the same, and the app's insets are right (PSW-379, commit
  `0be2318`).
- The Terminal takes the keyboard focus once clicked. Click the app before
  typing into it.
- Deleting an exported file from the Terminal leaves its MediaStore row behind,
  and the next export to that name fails with "An unknown error occurred".
  Leave exported files in place, or export under another title.

When the change should have no visible effect, compare with the APK from `main`.

Report the wasmdroid commit, the APK's commit, the steps, the results and what
was not tested. Stop the processes you started. Update **Status** above when a
run adds to it or contradicts it.
