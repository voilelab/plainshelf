# Getting started

This guide takes you from an installed PlainShelf release to your first local
library. To build the project itself, use [Local Development Setup](development/setup.md).

## 1. Choose how to run PlainShelf

### macOS desktop app

Install and open the Homebrew app:

```bash
brew install --cask voilelab/plainshelf/plainshelf
open -a PlainShelf
```

Use the shelf controls in the app to add a shelf. Creating one needs only a
name, because PlainShelf makes the folder in its own shelves directory, or you
can choose an existing folder to open instead.

### Prebuilt server

After extracting a release archive, copy and edit the sample configuration:

```bash
cp config.sample.yaml config.yaml
./plainshelf-srv -conf config.yaml
```

When it is ready, the server prints the address to open, by default
<http://127.0.0.1:20000>. Relative paths in `config.yaml` are resolved from
the directory where the server starts; use absolute paths for service installs.

### Docker

```bash
docker run --rm \
  --name plainshelf \
  -p 127.0.0.1:20000:20000 \
  -v plainshelf-data:/data \
  ghcr.io/voilelab/plainshelf:latest
```

Open <http://127.0.0.1:20000>. The named volume preserves the shelf and
application store when the container is replaced.

!!! warning "Keep the server private"
    The default container config protects writes with `local_token`, which is a
    CSRF boundary and not a login: anything that can reach the port can read the
    token out of the served page. Keep the port published on `127.0.0.1`, as
    above, and put a real boundary (reverse proxy auth or a VPN) in front before
    exposing it — see [Deployment and threat
    model](deployment-and-threat-model.md). Opening the UI through any other
    origin needs that origin listed as well; the [Docker](development/docker.md)
    page has both settings.

## 2. Configure storage

A server configuration needs two durable locations:

- `app_conf.shelves[].lib_root` stores book packages and shelf runtime state.
- `app_conf.store_path` stores server settings; reading progress, history, and time stay on each client device.

To add another shelf to a server, add an entry to `app_conf.shelves` and restart
it; see [On the server](configuring-local-shelf.md#on-the-server). Unlike the
desktop app, the server has no **Add a shelf** button.

The sample configuration works for local development. Before a long-running
deployment, review [Local Shelf File Source](configuring-local-shelf.md).

## 3. Add a book

Open the library, choose **Import**, and select a `.txt`, `.md`, `.epub`, `.fb2`,
`.cbz` or `.pdf` file. When it is done, **Start reading** opens the book.

[Importing books](importing/index.md) shows what PlainShelf does with each
format, and which other files it can keep but not read.

You can then edit the book's details, add a cover, and place it in a folder.
[Library](guide/library.md) covers search and the book page, and
[Reader](guide/reader.md) the reader's controls.

## 4. Back up before experimenting

Until `1.0.0-rc1` an upgrade can still change the on-disk format. Back up the
shelf and the application store before upgrading or editing files by hand;
[Backup and restore](backup-and-restore.md) has the steps.

## Next steps

- [Installation and upgrades](installation.md)
- [Importing books](importing/index.md)
- [Library](guide/library.md) and [Reader](guide/reader.md)
- [Share shelves between devices](guide/sharing-shelves.md)
- [Local shelf configuration](configuring-local-shelf.md)
- [SMB shelf configuration](configuring-smb-shelf.md)
- [Known issues](known-issue.md)
