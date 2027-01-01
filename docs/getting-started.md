# Getting started

This guide takes you from an installed PlainShelf release to your first local
library. To build the project itself, use [Local Development Setup](development/setup.md).

## 1. Start PlainShelf

- **macOS desktop app:** open PlainShelf and add a shelf from its shelf controls. A
  new shelf needs only a name, because PlainShelf makes the folder in its own
  shelves directory. You can also choose an existing folder.
- **Prebuilt server:** start it as in
  [Configure and run](installation.md#4-configure-and-run), then open the address it
  prints.
- **Docker:** start it as in [Run the container](development/docker.md#run-the-container),
  then open <http://127.0.0.1:20000>.

!!! warning "Keep the server private"
    PlainShelf has no login: anyone who can reach the server can read and change
    your library. Both setups above accept connections only from your own computer.
    Before you change that, read
    [Deployment and threat model](deployment-and-threat-model.md).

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
