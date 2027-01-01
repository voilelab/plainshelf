# PlainShelf documentation

PlainShelf is a local-first, single-user library for organizing, preserving,
and reading your personal collection. The shelf on disk is a folder of plain,
human-readable files and the source of truth; the application
adds a web interface, desktop integration, and an experimental Android client.

![PlainShelf library in card view, with nested folders in the sidebar](assets/plainshelf-library.png)

!!! warning "Before 1.0"
    The on-disk format freezes at `1.0.0-rc1`; until that release it can still
    change, and APIs and UI behavior stay changeable after it. Keep a current
    backup of the shelf and application store, especially before upgrades. See
    [Compatibility policy](concepts/compatibility-policy.md) for what the
    on-disk format does and does not guarantee.

## Choose a path

### Use PlainShelf

To look around first, [try the demo](try-the-demo.md) in your browser: the full
app, with nothing to install and nothing uploaded.

1. [Install a release](installation.md) with Homebrew, a server archive, or Docker.
2. [Start a library](getting-started.md) and import your first book.
   [Importing books](importing/index.md) compares what happens to each format,
   [Library](guide/library.md) covers search and the book page, and
   [Reader](guide/reader.md) covers reading.
3. Configure a [local shelf](configuring-local-shelf.md), or review the
   best-effort [SMB setup](configuring-smb-shelf.md). Every key the config file
   accepts is listed in the
   [Configuration reference](reference/configuration.md).

On a phone, the [Android app](guide/android-app.md) reads a shelf from a server,
pCloud, another device's LAN share, or its own local storage. To let one device
read another's shelves, see [Share shelves between devices](guide/sharing-shelves.md).

[Finding similar books](guide/finding-similar-books.md) helps you spot other editions
and duplicate copies.

### Run and maintain it

- [Docker](development/docker.md) covers the container image's defaults and
  custom configuration.
- [Deployment and threat model](deployment-and-threat-model.md) covers what
  each deployment protects and what `local_token` does not.
- [Backup and restore](backup-and-restore.md) covers what to copy, what a
  shelf-only copy leaves behind, and how to put a backup back.
- [Logs](logs.md) covers reading the application log and how long it is kept.
- [Known issues](known-issue.md) lists current limitations.

### Understand the storage model

- [Architecture](concepts/architecture.md) shows how the clients, the server
  and the shelf fit together, and what reading state is kept off the shelf.
- [Data model](concepts/data-model.md) explains what is stored under a shelf.
- [Data format versioning](concepts/data-format-versioning.md) explains the
  on-disk schema versions, and [Compatibility policy](concepts/compatibility-policy.md)
  what they promise before and after the `1.0.0-rc1` freeze.
- [Folders](concepts/folders.md) explains the nested folder hierarchy.
- [Shelf cache and disk I/O](concepts/shelf-cache-and-io.md) explains scanning,
  cache freshness, and network-filesystem tuning.
- [Shelf sources and credentials](concepts/shelf-sources.md) is the design for
  local and virtual shelves and how a source gets its credential.

### Contribute

- [Local development setup](development/setup.md)
- [Android development](development/android.md)
- [HTTP API behavior](development/http-api.md)
- [Testing levels](development/testing-levels.md)
- [Releasing](development/releasing.md)
- Design records:
  [Shelf and platform capabilities](development/design/platform-capabilities.md)
  and [Desktop LAN sharing](development/design/desktop-lan-sharing.md)

## Project boundaries

PlainShelf prioritizes readable local files, stable internal IDs, backup-friendly
storage, and a focused reading experience. A PDF is kept and read as its
original file, without OCR or editing ([PDF import](importing/pdf.md)). Kindle,
KEPUB, CBR/CB7/CBT, DJVU and DOCX files can be
[kept and downloaded](importing/index.md#files-that-are-only-kept), not read. DRM
removal, OCR, multi-user accounts, cloud sync, public sharing, and plugins are
not part of the current scope. The Android client can read a shelf held on pCloud
([Android app](guide/android-app.md#read-a-shelf-from-pcloud)), but
that is a read-only storage backend, not sync: nothing is written back and no
other client is aware of it.

An imported EPUB is converted to plain text or Markdown, or, for an image-only
comic, to an images source, and stored like any other book; the original
`.epub` is kept unchanged beside it. What survives the conversion, illustrations
included, is in [EPUB import](importing/epub.md). An FB2 file is converted and kept
the same way ([FB2 import](importing/fb2.md)).

[CBZ import](importing/cbz.md) extracts images and keeps the archive unchanged beside them.
An images source stores its ordered page list as text and its original images
as separate assets, and the book opens in the comic reader.
