# PlainShelf

[![Go Reference](https://pkg.go.dev/badge/github.com/voilelab/plainshelf.svg)](https://pkg.go.dev/github.com/voilelab/plainshelf)
[![License](https://img.shields.io/badge/license-BSD_3--Clause-brightgreen.svg?style=flat)](LICENSE)
[![CI](https://github.com/voilelab/plainshelf/actions/workflows/ci.yml/badge.svg)](https://github.com/voilelab/plainshelf/actions/workflows/ci.yml)
[![XERJ Corpus Hub contributor](https://hub.xerj.org/contributors/mudream4869/badge.svg)](https://hub.xerj.org/contributors/mudream4869)

Your books. Your files. Your library.

PlainShelf is a local-first, single-user library for organizing, preserving,
and reading your personal collection. The library is a folder of plain,
human-readable files that you can browse, back up, and move without PlainShelf,
and imported EPUB, CBZ, and PDF files are kept as they are. PlainShelf provides
web, desktop, and experimental Android clients. Local-first is also a security stance:
PlainShelf operates no service that holds your library, reading records or
credentials. Your own server or device reads the credentials needed for the
remote sources you configure. See
[Deployment and threat model](docs/deployment-and-threat-model.md) for what each
deployment does and does not protect.

> **Before 1.0:** until `1.0.0-rc1` freezes the on-disk format, an upgrade can
> still change it. Back up your shelf before upgrading; see
> [Backup and restore](docs/backup-and-restore.md) and
> [Compatibility policy](docs/concepts/compatibility-policy.md).

![PlainShelf library in card view, with nested folders in the sidebar](image.png)

## What it does

- Imports and reads plain text and Markdown books
- Imports EPUB files, keeping the original and converting it to plain text,
  Markdown, or comic pages for reading
- Imports FB2 files, keeping the original and converting it to plain text or
  Markdown for reading
- Imports CBZ comics, keeping the archive and reading its pages one at a time
- Keeps PDF files as they are and reads them one page at a time
- Keeps Kindle, KEPUB, CBR/CB7/CBT, DJVU and DOCX files for download, without
  reading them
- Organizes books in nested, filesystem-backed folders
- Keeps stable book IDs when titles or folders change
- Supports covers, metadata, bookmarks, reading history, and reading stats
- Runs as a local server, a macOS desktop app, or an experimental Android client
  that reads from a server, pCloud, another device, or a shelf kept on the phone

PlainShelf is not a Calibre replacement. Original EPUB, FB2 and CBZ files are kept
unchanged, but the reader reads the converted copy, and a PDF is never converted
or OCR'd. The pCloud support is read-only storage, not sync. See
[Project boundaries](docs/index.md#project-boundaries) for what is out of scope.

## Try it

[Open the demo](https://plainshelf.org/demo/): the full web app running in your
browser, with nothing to install and nothing uploaded. See
[Try the demo](docs/try-the-demo.md) for where it keeps your library and how to
move a library between it and a real install.

## Install

On Apple Silicon macOS, install the desktop app with Homebrew:

```bash
brew install --cask voilelab/plainshelf/plainshelf
```

See [the macOS section](docs/installation.md#option-1--homebrew-desktop-app-macos-apple-silicon)
of the installation guide for requirements and upgrades.

On other platforms, download the file for yours from the
[latest release](https://github.com/voilelab/plainshelf/releases/latest):

| Platform | File |
|---|---|
| Linux, Intel or AMD (x86-64) | `plainshelf_v<version>_linux_amd64.tar.gz` |
| Linux, 64-bit ARM | `plainshelf_v<version>_linux_arm64.tar.gz` |
| Android, 64-bit ARM (experimental) | `plainshelf-android_v<version>_arm64.apk` |

The Linux files are the server version: it has no window of its own. Start it,
then open the address it prints, <http://127.0.0.1:20000> by default, in your
browser. [Prebuilt server binary](docs/installation.md#option-2--prebuilt-server-binary)
has the commands.

A Docker image is also available. See the
[installation guide](docs/installation.md), then follow
[Getting started](docs/getting-started.md).

## Develop

```bash
npm --prefix frontend ci
npm --prefix frontend run build
go test ./...
```

The Go server embeds `frontend/dist`, so build the frontend before running Go
builds or tests. Full setup, desktop, mobile, Docker, and test instructions are
in the [development guide](docs/development/setup.md).

## Documentation

- [Documentation home](docs/index.md)
- [Try the demo](docs/try-the-demo.md)
- [Installation](docs/installation.md)
- [Getting started](docs/getting-started.md)
- [Local shelf configuration](docs/configuring-local-shelf.md)
- [SMB shelf configuration](docs/configuring-smb-shelf.md)
- [Importing books](docs/importing/index.md)
- [Share shelves between devices](docs/guide/sharing-shelves.md)
- [Android app](docs/guide/android-app.md)
- [Deployment and threat model](docs/deployment-and-threat-model.md)
- [Backup and restore](docs/backup-and-restore.md)
- [Data model](docs/concepts/data-model.md)
- [Known issues](docs/known-issue.md)

## AI-Generated Assets

The following visual asset was generated using OpenAI's image generation tools
for the PlainShelf project.

- `frontend/src/assets/backdrops/twilight-study.webp` — reading room background,
  converted from the original `room.png`

It was generated from text prompts without third-party reference images.

## License

[BSD 3-Clause](LICENSE)
