# Installation

This page covers installing **prebuilt** PlainShelf releases. If you would
rather build from source, see [Local Development Setup](development/setup.md).

Every tagged release publishes:

- A Homebrew cask for the macOS desktop client
- Prebuilt server archives for Linux and macOS
- A multi-architecture Docker image on the GitHub Container Registry (GHCR)
- An experimental Android APK for arm64 phones

Release artifacts live on the
[GitHub Releases](https://github.com/voilelab/plainshelf/releases) page.

!!! warning "Before 1.0"
    The on-disk format freezes at `1.0.0-rc1`; until that release the data
    layout can still change between versions, and behavior can change either
    way. Pin to a specific release tag.

---

## Option 1 — Homebrew desktop app (macOS, Apple Silicon)

The desktop app and the standalone reader require **macOS 13 (Ventura) or
later on Apple Silicon**. Intel Macs and earlier macOS versions are not
supported: Homebrew refuses to install either cask there, and macOS refuses
to open either app.

The quickest way to install the desktop app on Apple Silicon Macs is with
Homebrew:

```bash
brew install --cask voilelab/plainshelf/plainshelf
```

If you prefer to tap the repository explicitly first:

```bash
brew tap voilelab/plainshelf https://github.com/voilelab/plainshelf
brew install --cask plainshelf
```

Upgrade with `brew upgrade --cask plainshelf`, uninstall with
`brew uninstall --cask plainshelf`.

The desktop cask **depends on** the standalone reader cask
(`bookpkg-reader`), so `brew install`/`brew upgrade` of `plainshelf` also
installs the reader. That is what lets the desktop app's "read" action open a
book: it shells out to the installed `PlainShelfReader` app. The reader is
**not** bundled inside `PlainShelf.app` — it is installed as its own cask
alongside the desktop app. See
[the reader section below](#experimental-standalone-book-package-reader) for
what the reader installs and how to remove it.

The bundled `.app` is unsigned and unnotarized; the cask's `postflight_steps`
clears Gatekeeper's quarantine attribute so the app opens normally on
first launch.

The desktop app's bundle identifier is `com.voilelab.plainshelf`, pinned in
`desktop/build/darwin/Info.plist` so it no longer depends on the Wails build
template. Releases up to 0.12 shipped as `com.wails.plainshelf`, the Wails v2
template default; the identifier changed before `1.0.0-rc1` to match the
reader's `com.voilelab.plainshelf-reader`. macOS keys permissions to the
identifier, so after upgrading from one of those releases macOS asks again for
**Local Network** access the first time you turn on
[Share on local network](configuring-local-shelf.md#share-shelves-on-your-local-network-desktop-app).
Your library, settings, and saved SMB and pCloud passwords are unaffected:
they are stored under `PlainShelf`, not under the bundle identifier.
`brew zap --cask plainshelf` removes the caches and preferences of both
identifiers.

For other platforms, build the desktop client from source — see
[Local Setup](development/setup.md).

### `brew update` fails with "couldn't find remote ref refs/heads/dev"

The repository's default branch was renamed from `dev` to `main` in November
2026. A tap added before the rename still tracks `dev`, so `brew update` stops
with:

```text
fatal: couldn't find remote ref refs/heads/dev
Error: Fetching /opt/homebrew/Library/Taps/voilelab/homebrew-plainshelf failed!
```

Point the tap at `main` once:

```bash
cd "$(brew --repo voilelab/plainshelf)"
git remote set-branches origin '*'
git fetch --prune origin
git branch -m dev main
git branch -u origin/main main
git remote set-head origin -a
brew update
```

Installed apps are not affected, and a tap added after the rename needs nothing.

### Experimental — standalone book-package reader

`bookpkg-reader` is an **experimental** cask for the standalone reader that
opens a single `.bookpkg` package. The `plainshelf` desktop cask declares it as
a dependency (`depends_on cask: "voilelab/plainshelf/bookpkg-reader"`), so you
normally do not install it directly — installing the desktop app pulls it in.

Both casks are pinned to the same release and move to each new stable
release together, so the reader always matches the desktop app that depends on
it.

You can also install the reader on its own — macOS on Apple Silicon
(`darwin`/`arm64`):

```bash
brew install --cask voilelab/plainshelf/bookpkg-reader
```

The reader registers `.bookpkg` as a document package on macOS: Finder shows
each one as a single item, and double-clicking it opens it in PlainShelf Reader.
If the reader is already open, the book opens in a new window of that same
reader instead of starting a second copy; a book that is already open has its
window brought to the front.

The reader `.app` is also unsigned and unnotarized; its `postflight_steps`
clears the quarantine attribute the same way. Uninstall with
`brew uninstall --cask bookpkg-reader`.

`brew zap --cask bookpkg-reader` removes only the reader's own data (keyed to
its `com.voilelab.plainshelf-reader` bundle identifier). It does **not** touch
the `plainshelf` desktop app's library.

---

## Option 2 — Prebuilt server binary

### 1. Download

Grab the archive for your platform from the
[latest release](https://github.com/voilelab/plainshelf/releases/latest).
Archives are named:

```text
plainshelf_v<version>_<os>_<arch>.tar.gz
```

Available builds:

| OS      | Architectures    |
| ------- | ---------------- |
| Linux   | `amd64`, `arm64` |
| macOS   | `arm64`          |

### 2. Verify the download (recommended)

Each release ships a `SHA256SUMS` file. After downloading both the archive
and `SHA256SUMS` into the same directory:

```bash
sha256sum --ignore-missing -c SHA256SUMS
```

### 3. Extract

```bash
mkdir -p plainshelf
tar -xzf plainshelf_v<version>_linux_amd64.tar.gz -C plainshelf
cd plainshelf
```

Each archive contains the `plainshelf-srv` binary, `LICENSE`, `README.md`, the
version-matched `docs/` directory, the README preview image, and a
`config.sample.yaml` to use as a starting point. The relative documentation
links in `README.md` therefore work both online and from the extracted archive.

!!! note "macOS Gatekeeper"
    The macOS binaries are unsigned. On first run you may need to clear the
    quarantine attribute:

    ```bash
    xattr -d com.apple.quarantine ./plainshelf-srv
    ```

### 4. Configure and run

```bash
cp config.sample.yaml config.yaml
./plainshelf-srv -conf config.yaml
```

The server has no window of its own. Once it is running it prints the address to
open:

```text
Open http://127.0.0.1:20000 in your browser
```

Keep the terminal open while you use it; <kbd>Ctrl</kbd>+<kbd>C</kbd> stops the
server. To add another shelf, edit `config.yaml` and restart; see
[On the server](configuring-local-shelf.md#on-the-server).

---

## Option 3 — Docker

Tagged releases push a multi-arch (`linux/amd64`, `linux/arm64`) image to
GHCR at `ghcr.io/voilelab/plainshelf`.

```bash
# Pin to a release tag
docker pull ghcr.io/voilelab/plainshelf:v1.0.0

# Or track the most recent stable release
docker pull ghcr.io/voilelab/plainshelf:latest
```

!!! info "`latest` tag"
    `latest` only follows stable releases. Pre-release tags (those containing
    a `-`, e.g. `v1.0.0-rc1`) are published but do **not** update `latest`.

Run the server on <http://localhost:20000> with data persisted in a volume:

```bash
docker run --rm \
  --name plainshelf \
  -p 127.0.0.1:20000:20000 \
  -v plainshelf-data:/data \
  ghcr.io/voilelab/plainshelf:latest
```

!!! warning "Keep it local"
    The default container config protects writes with `local_token`, which is a
    CSRF boundary and not a login: anything that can reach the port can read the
    token out of the served page. Publish the port on the loopback address
    (`127.0.0.1`) only, and do not expose `0.0.0.0:20000` to an untrusted
    network without a real boundary (reverse proxy auth or a VPN edge) in front
    of the container. See [Deployment and threat
    model](deployment-and-threat-model.md). Reaching the UI through any other
    origin (another host port, a NAS LAN IP, a custom domain) needs that exact
    origin in `app_conf.security.allowed_origins` too, or the Origin check
    rejects writes; the [Docker](development/docker.md) page has both settings.

!!! tip "Stop timeout on a network shelf"
    `docker stop` and Compose wait 10 seconds before killing the container. A
    killed server loses its unsaved shelf caches and rescans on the next start,
    which is slow over SMB. With a network shelf, allow more time:
    `docker stop -t 30 plainshelf`, or `stop_grace_period: 30s` in Compose. See
    [`server_conf`](reference/configuration.md#server_conf) for what shutdown does.

For custom configuration and the bundled defaults, see the
[Docker](development/docker.md) page.

---

## Option 4 — Android APK (experimental)

The Android client is experimental; see [Android](development/android.md) for
what it does. It needs **Android 7.0 or later on a 64-bit ARM (`arm64-v8a`)
device**, which covers current phones. x86_64 emulators, most Chromebooks and
32-bit phones are not supported.

1. Download `plainshelf-android_v<version>_arm64.apk` and `SHA256SUMS` from the
   [Releases](https://github.com/voilelab/plainshelf/releases) page and check
   it as in [Verify the download](#2-verify-the-download-recommended).
2. Open the APK on the phone and allow the browser or file manager to install
   unknown apps when Android asks.
3. To upgrade, install the next release's APK over it; local shelves and
   downloads are kept.

Every release is signed with the same key, and Android refuses an update signed
with any other. A copy you built yourself or downloaded from a CI run is signed
with a different key, so uninstall it before the first release install. That
deletes its local shelves unless the uninstall dialog keeps the app's data:
[export them](backup-and-restore.md#android-local-shelf) first.

---

## Upgrading

1. Stop the running server (or `docker stop plainshelf`).
2. Download/pull the new version using the steps above.
3. Restart against the **same** data and config.

Because PlainShelf keeps data in human-readable files, back up your shelf and
application store directories before upgrading across breaking changes. See
[Backup and restore](backup-and-restore.md) for what to copy, what a shelf-only
copy leaves behind, and how to roll back to an older release.

### Mixing versions

Only one PlainShelf may have a shelf open for writing at a time; see
[SMB shelf scope](configuring-smb-shelf.md#scope). Versions still mix when
different installs take turns, for example when you close the shelf on one
computer and open it on another that has not been upgraded. Upgrade every
PlainShelf that opens the shelf together: an older build does not know formats
added after its release, and a released build cannot be changed.

Comics are the case you are most likely to hit. A comic is a book whose source
holds page images (`format: "images"`), which builds before v0.13.0 do not know.
On a comic, such a build:

- shows the source as plain text: a list of image file names instead of pages;
- refuses every edit to the book's details, such as title, authors or tags, with
  `format must be "txt" or "md"`.

The newer build still reads and edits the comic normally. Upgrade the older
build to fix it, and until then do not edit comics from it. The general rule,
and what else an older build can drop when it writes to a newer shelf, is in
[Running two versions against one shelf](concepts/data-format-versioning.md#running-two-versions-against-one-shelf).
