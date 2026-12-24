# Test the Android app in wasmdroid

[wasmdroid](https://github.com/Aditya1404Sal/wasmdroid) runs an arm64 Android
in a browser tab, without KVM. Use it for a quick Android check in a container
that has no device and no usable emulator. If a device or a KVM emulator is
available, use that instead ([android.md](../../android.md)).

## Status: not yet run

Nobody has run PlainShelf in wasmdroid yet. This page comes from reading
wasmdroid's README and source at commit `16fe705` (2026-12-24). The first run
must settle the open questions below. Then replace this section with the date,
the wasmdroid commit and the result. If WebView does not work, say so here and
stop recommending this workflow.

| Question | Why it matters |
|---|---|
| Does the image have a working Android System WebView? | The whole app is a WebView; without one nothing else can be tested |
| Does it start in headless Chromium with software WebGL2? | It requires WebGL2 and JSPI, and cloud containers have no GPU |
| Is it fast enough? | A press report calls the local run very slow on a desktop i9 |
| Does adb work from the locally served page through the relay's link? | The source supports it, but the documented setup uses the hosted page |
| Does `adb reverse` work? | It is the planned route from the app to a test server |

## What it can and cannot check

- Candidates: app start, connecting to a server, reading, downloads, opening an
  external link, local shelves.
- Not the QR scan: wasmdroid documents no camera. Leave camera, LAN discovery
  and performance checks for a physical device.
- It is not a CI gate, and a pass is not a device verification. Name wasmdroid
  as the environment in the pull request's **Manual verification** section.

## Before starting

- It is young third-party code. Read `local/run.mjs`, `local/serve-local.mjs`
  and the relay's source again when the commit differs from the one above.
- Use the local run, not wasmdroid.dev, and never enter real tokens, accounts or
  books in the phone. Use a throwaway shelf and server.
- Build the relay from source rather than piping its install script into a shell.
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

For adb, also build the relay with `go build` in `relay/`, and run it as a
second background task with `-origin http://127.0.0.1:8497`, because it accepts
one page origin only. Then open the page through the relay's link,
`http://127.0.0.1:8497/?wisp=ws://127.0.0.1:6001/`. The plain address keeps the
page on the local server, which has no adb endpoint, so adb never gets a port.

Open the page in the preinstalled Chromium through Playwright, start the phone
and wait for the home screen.

## 3. Install the app

Give the APK to the page's file picker, or use adb:

1. Turn on **Allow adb** in the page's Debug panel and keep the tab open.
2. With Android platform-tools, run `adb connect 127.0.0.1:15555`, then
   `adb install <apk>`.

The app id is `lab.voile.plainshelf`. Before any other check, confirm that the
app draws its first screen; a blank or closing app points at WebView, so read
`adb logcat`.

## 4. Reach a test server

The phone's network refuses the host and its LAN by design, so `10.0.2.2` does
not reach the host as it does in the Android emulator. Run a throwaway
`plainshelf-srv` on loopback, map its port with `adb reverse tcp:20000
tcp:20000`, and connect the app to `http://127.0.0.1:20000`. If that fails, test
what a local shelf inside the app covers and report the server part as not run.

## 5. Check and report

Drive the app with `adb shell input` or Playwright on the page, and take a
screenshot for each result. When the change should have no visible effect,
compare with the APK from `main`.

Report the wasmdroid commit, the APK's commit, the steps, the results and what
was not tested. Stop the processes you started. Update **Status** above when a
run answers one of its questions.
