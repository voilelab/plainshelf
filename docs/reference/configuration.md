# Configuration reference

Every key the PlainShelf server reads from its YAML config file, with its type,
its default, and what it changes.

The file is passed with `-conf`:

```bash
plainshelf-srv -conf config.yaml
```

`cmd/plainshelf-srv/conf/config.yaml` in the repository is the shipped example
and `docker/config.yaml` is the one baked into the container image. Neither
lists every key — the ones they leave out are exactly the ones this page is for.

!!! warning "Not covered by the format freeze"
    Configuration keys may still be renamed or removed between releases: the
    `1.0.0-rc1` freeze covers the shelf's on-disk format, not this file. Check
    the release notes' *Breaking changes* before upgrading.

The file has four top-level sections:

```yaml
logger:        # the process logger, used before the app is built
server_conf:   # the HTTP listener
dav_export:    # optional: a read-only WebDAV export on a second listener
app_conf:      # everything else
```

`server_conf` and `app_conf` are both required; the server refuses to start
without either. `logger` may be omitted, and then takes the defaults in
[Logger blocks](#logger-blocks). `dav_export` is off unless present.

Only the desktop and reader apps run without a config file. They build their
configuration in code, so nothing on this page applies to them; the settings
page is the only place their behavior is changed.

## `logger` (top level)

A [logger block](#logger-blocks) for the process logger. It carries startup and
shutdown lines — the ones written before and after the application itself
exists.

It sits outside `app_conf`, and two things follow from that. The **Logs** page
lists only the loggers under `app_conf`, so this one's files never appear there.
And the retention window saved in **Settings → System → Logs** is applied only to those
same loggers while the server runs, so this one keeps whatever `retention_days`
its own block names.

## `server_conf`

The HTTP listener. All three keys are required: a missing `addr` or an empty
duration is an error, not a default, and the server refuses to start.

| Key | Type | Default | What it does |
|---|---|---|---|
| `addr` | string | none (required) | Listen address, `host:port`. Keep it on loopback (`127.0.0.1:20000`) unless a real access boundary fronts the server. |
| `read_timeout` | duration | none (required) | Maximum time to read a request, including its body. Bounds how long a slow upload may hold a connection. |
| `write_timeout` | duration | none (required) | Maximum time to write a response. A book import starts this clock once its upload has arrived, and a source download restarts it for as long as data keeps moving. Raise it (e.g. `300s`) when large books are served over a slow mount, or transfers are cut off mid-response. |

Durations use Go syntax: `60s`, `5m`, `1h30m`.

Text responses, such as the book list, book text and the app's own scripts and
styles, are sent with gzip when the browser or client asks for it. There is no
setting for this. Covers, page images, original PDF/EPUB/CBZ files, asset
bundles and file downloads are sent as they are. The `dav_export` listener
never compresses.

On SIGINT or SIGTERM the server stops accepting connections and gives requests
still in flight 5 seconds to finish, then closes them. The `dav_export`
listener shuts down at the same time, within the same 5 seconds. Closing a
connection does not stop its request, so before closing any shelf the server
waits up to 2 more seconds for requests that are still running, answers any new
one with `503`, and logs the method and path of each request still running
when the wait ends. The 7 seconds together leave room for the steps below
inside Docker's default 10-second stop timeout. The server then stops
background tasks, cancels shelf scans (including an **Update book list**
walk) and refreshes between folders or books, saves completed caches, and
closes the settings store. Shutdown still waits for any filesystem operation
already in progress, which can take longer on an SMB or pCloud shelf.

`addr` is also read by the security check: it must be a loopback address unless
`app_conf.security.mode` is set explicitly. See
[Deployment and threat model](../deployment-and-threat-model.md).

```yaml
server_conf:
  addr: "127.0.0.1:20000"
  read_timeout: 60s
  write_timeout: 60s
```

## `dav_export`

Exports every local shelf as a read-only WebDAV tree at
`http://{addr}/dav/{shelf_id}/`, so another PlainShelf can open it as a virtual
shelf (see [Shelf Sources](../concepts/shelf-sources.md)). It is off when the
section is absent, and then no second port is opened.

| Key | Type | Default | What it does |
|---|---|---|---|
| `addr` | string | none (required) | Listen address of the export, `host:port`. Must differ from `server_conf.addr`. |
| `read_timeout` | duration | none (required) | As in `server_conf`. |
| `write_timeout` | duration | none (required) | As in `server_conf`. Raise it for large books on a slow mount. |
| `token_file` | string | none (required) | File holding the token every request must send as `Authorization: Bearer <token>`. Generated with mode `0600` when missing, and kept across restarts. Must not be a file the export serves: see [Token file location](#token-file-location). |
| `allowed_origins` | list of strings | empty | Browser origins sent CORS headers, so a page served from one of them — a self-hosted wasm demo — can read the export. An origin is `scheme://host[:port]` with no path, and a default port may be written or left out; `*` is refused. Empty sends no CORS header at all. See [Browser access](#browser-access). |

```yaml
dav_export:
  addr: "192.168.1.20:20001"
  read_timeout: 60s
  write_timeout: 60s
  token_file: ./dav-export.token
```

What the export serves:

- `OPTIONS`, `GET`, `HEAD`, and `PROPFIND` with `Depth: 0` or `1`. Every other
  method, writes included, is answered 405 with or without a token; a
  `PROPFIND` without `Depth`, or with `infinity`, is answered 403.
- Only the shelf's own files: `books/`, `trash/`, `shelf.json` and
  `app/book-cache-*.json`. Lock files, the scan cache, `app/tmp/` and the
  temporary files and folders of a write still in progress are not listed and a
  direct `GET` of them is 404, so a client only ever copies finished files.
  A path with a `..` segment is 400,
  and a path through a symlink is 404, so a link under `books/` cannot reach
  `app/`.
- Nothing else. `/api/...` and the web UI are 404 on this listener; the HTTP API
  stays on `server_conf.addr` with its own `security` gate, unchanged. A
  virtual shelf is not re-exported.

A `Host` header that names neither an IP address, `localhost`, the host in
`addr`, nor a host in `app_conf.security.allowed_origins` is 421, before the
token is checked; see [DNS rebinding and the `Host`
check](../deployment-and-threat-model.md#dns-rebinding-and-the-host-check). A
missing or wrong token is 401. To replace the token, run

```bash
plainshelf-srv -conf config.yaml -rotate-dav-token
```

It prints the new token, and the absolute path of the file it wrote on stderr:
a relative `token_file` resolves against the working directory, so run it from
the directory the server runs in. A running server reads the file on every
request, so the old token stops working at once, with no restart. The server
logs a warning at startup when the file is readable by other users, and fails
to start when `addr` cannot be bound — including when it overlaps
`server_conf.addr` (`0.0.0.0:20000` and `127.0.0.1:20000`), since the API binds
first.

!!! warning "The token travels in plaintext"
    The export speaks plain HTTP. Anyone who can watch the network between the
    two devices can read the token and every file the export serves. Bind it
    only on a network you trust, such as a home LAN or a VPN, never on a port
    reachable from the internet. TLS is not supported yet.

### Token file location

The server refuses to start when `token_file` is one of the files the export
serves (inside a local shelf's root, under `books/`, `trash/`, `shelf.json` or
`app/book-cache-*.json`), because anyone who can reach the export could then
download the token. The error names the shelf and the path. Both paths are made
absolute against the working directory and their symlinks resolved first, so
`./shelf/../shelf/books/dav.token` is refused too, and so is a token reached
through another name for a shelf root that is itself a symlink. Elsewhere in the
shelf root (`<lib_root>/app/dav.token`) or outside every shelf is fine; the
default `./dav-export.token` is outside.

The check compares paths, so it does not see a hard link to the token file
placed inside a shelf; do not create one. A symlink inside a shelf that points
at the token is harmless, since the export does not follow symlinks.

### Browser access

A page in a browser can read the export only from an origin listed in
`allowed_origins`:

```yaml
dav_export:
  # ...
  allowed_origins:
    - "http://192.168.1.30:8080"
```

For a listed origin the export answers the CORS preflight (`OPTIONS` with
`Access-Control-Request-Method`) with 204 before checking the token, allowing
`GET`, `HEAD`, `PROPFIND` and the `Authorization`, `Content-Type`, `Depth` and
`Range` headers. The preflight carries no file, listing or shelf name, and it
answers the same for a shelf that does not exist. Every other request still
needs the token, and writes are still 405. Credentials mode is not allowed: the
token travels in `Authorization`, not a cookie.

Listing an origin trusts every page on it: any script there that holds the
token reads every exported shelf. That is why `*` is refused.

The export is plain HTTP, so a browser refuses to read it from an `https://`
page as mixed content. The published demo is served over HTTPS and cannot read
it, whatever this list says; only a demo served over plain HTTP, on the LAN,
can.

## `app_conf`

| Key | Type | Default | What it does |
|---|---|---|---|
| `logger` | [logger block](#logger-blocks) | see below | The application log: API requests, imports, background tasks. |
| `shelves` | list | empty | The shelves this server serves. See [`shelves[]`](#shelves). |
| `worker` | mapping | all defaults | Background task queue. See [`worker`](#app_confworker). |
| `store_path` | string | none (required) | Directory for the application store: `settings.json` for server settings, plus virtual shelves' offline copies under `offline/`. Created if missing; an empty value fails startup. |
| `cover_to_jpg` | bool | `false` | Convert every cover PlainShelf stores to JPEG — both uploads and covers extracted from an EPUB — instead of keeping the original encoding. It also makes the upload endpoint accept image types it otherwise rejects. Overridden by a value saved from **Settings**. |
| `epub_import_strategy` | mapping | built-in default | Default EPUB conversion options. See [`epub_import_strategy`](#app_confepub_import_strategy). |
| `read_only` | bool | `false` | Serve every shelf read-only, whatever each shelf's own `read_only` says. Mutating API requests are refused with 403 before they reach a shelf; the one exception is the rescan, which only reads. |
| `security` | mapping | `local_token` defaults | The API access gate. See [`security`](#app_confsecurity). |

`store_path` holds server settings (the cover-to-JPEG flag, the EPUB import
default, the log retention window, and whether books marked as adult content are
shown) and, under `offline/`, each
[virtual shelf's offline copies](../concepts/shelf-sources.md#offline-copies):
its last listing and the books downloaded from it. It is not the book store: the
shelf on disk is. See [Backup and restore](../backup-and-restore.md).

`cover_to_jpg` has both a key here and a runtime value, like the EPUB import
default and the log retention window. A value saved from the settings page wins
over the config file; deleting it reverts to the config file, and then to
`false`.

A cover is converted only up to 40 megapixels. A larger upload is refused with
413, and a larger EPUB cover is skipped, leaving the book without one.

`show_nsfw` has no key here at all: it lives only in the store, defaults to
hidden, and is changed from **Settings → General → Adult content** or through
`/api/setting/show_nsfw`. See
[Whether a marked book is shown](../concepts/folders.md#whether-a-marked-book-is-shown).

### `app_conf.security`

Who may call the API. Read
[Deployment and threat model](../deployment-and-threat-model.md) before
changing anything here — the keys are individually simple and the combinations
are not.

| Key | Type | Default | What it does |
|---|---|---|---|
| `mode` | string | `local_token` | The access gate. See the table below. |
| `protect_read` | bool | `false` | Require the token for reads too, not only writes. The log API always requires it either way. |
| `token_header` | string | `X-PlainShelf-Token` | Header name the token is read from. `Authorization: Bearer <token>` is always accepted as well. |
| `allow_missing_origin_with_token` | bool | `true` in `local_token` mode | Accept a token-bearing request that carries no `Origin` or `Referer` — a non-browser client such as the Android app. Set `false` to require an allowed origin on every protected request. |
| `allowed_origins` | list of strings | the four loopback origins below | Browser origins allowed to make API calls. An origin is `scheme://host[:port]` with no path; a default port (`:80` for `http`, `:443` for `https`) may be written or left out. |

The default `allowed_origins` in `local_token` mode:

```yaml
- "http://127.0.0.1:20000"
- "http://localhost:20000"
- "http://127.0.0.1:5173"
- "http://localhost:5173"
```

Listing any origin of your own **replaces** this list rather than adding to it,
so include the loopback entries you still need. Open the UI on a different host
port, a LAN address or a domain name and that exact origin has to be listed, or
the origin check rejects writes. A host name that is neither in this list nor in
`server_conf.addr` is refused for every request, reads included, with `421`;
see [DNS rebinding and the `Host`
check](../deployment-and-threat-model.md#dns-rebinding-and-the-host-check).

`mode` values:

| Value | Status | Effect |
|---|---|---|
| `local_token` | default | Mutating `/api` requests need the token; the server injects it into the served page so a local browser needs no setup. Reads are open unless `protect_read` is on. |
| `none` | supported | No token gate at all. Only for a deployment where a reverse proxy or VPN edge already authenticates. |
| `password` | **reserved, not implemented** | The server refuses to start: `security mode "password" is reserved but not implemented yet`. |
| `external` | **reserved, not implemented** | The server refuses to start, the same way. |

`password` and `external` are named in the code so the setting can grow into
them later. Setting either today is fail-closed, not a hole — but it fails at
startup, so do not discover it during an upgrade.

Leaving `mode` unset is only allowed when `server_conf.addr` is a loopback
address. On any other address the server refuses to start until the mode is
chosen explicitly.

### `app_conf.worker`

The queue behind long operations — imports, batch moves, emptying the trash,
fingerprinting. The whole section is optional.

| Key | Type | Default | What it does |
|---|---|---|---|
| `logger` | [logger block](#logger-blocks) | see below | Where background task logs are written. Often pointed at its own file. |
| `max_len` | int | `100` | How many task chains may wait in the queue. A submission beyond it is refused rather than queued. Zero or negative selects the default. |
| `max_keep` | int | `100` | How many finished task chains stay queryable through the task API, so the UI can still show a completed operation's result. Zero or negative selects the default. |

### `app_conf.logger`

A [logger block](#logger-blocks) for the application log — API requests,
imports, shelf operations.

The **Logs** page lists the files of every logger under `app_conf` (this one,
`app_conf.worker.logger` and each shelf's), and the retention window saved there
applies to all of them. Only the ones writing to `filename` or `filename_rotate`
have files to list.

### `shelves[]`

Each entry is one shelf. `id` and one of `lib_root` or `source` are the only
required keys.

| Key | Type | Default | What it does |
|---|---|---|---|
| `id` | string | none (required) | Stable identifier, unique across the list. It appears in URLs, so keep it URI-safe. |
| `name` | string | same as `id` | Display name in the UI. |
| `lib_root` | string | none | Path to the shelf directory. Created if missing, unless the shelf is read-only. Use a local mount path for a network share, not a `smb://` URL. Shorthand for a `local` [`source`](#shelvessource); give one or the other, never both. |
| `source` | mapping | none | Where the shelf's files are, when they are not a local path: another PlainShelf's export or a WebDAV server. See [`source`](#shelvessource). |
| `read_only` | bool | `false` | Open this shelf without writing to it at all: no directory creation, no cache files, no lock file, and every mutating operation refused with 409. Forces `lock_mode: none` and disables the exported book cache. |
| `logger` | [logger block](#logger-blocks) | see below | Where this shelf's log is written. |
| `scan_interval` | duration | `1m` | Minimum time between full on-disk scans. Between scans a refresh only re-reads books already known, so new books appear at the next full scan. `0s` scans on every refresh. |
| `book_check_interval` | duration | same as `scan_interval` | How often per-book staleness checks run. Between checks, listing serves from memory with no filesystem I/O. |
| `lock_mode` | string | `flock` | Cross-instance locking. `flock` takes an OS lock on `app/library.lock` when the shelf opens and holds it until the shelf closes, so a second PlainShelf cannot open the shelf meanwhile. `none` disables locking, for storage that cannot support `flock` (rclone mounts and similar) — then you must ensure only one PlainShelf instance touches the shelf. Any other value fails startup. |
| `lock_timeout` | duration | `30s` | How long opening the shelf waits for `app/library.lock` before failing. `0s` blocks indefinitely. Only used with `lock_mode: flock`. |
| `scan_cache` | bool | `true` | Let a scan skip listing folders whose modification time has not changed, replacing a directory listing with a single stat. Turn it off only on a mount whose directory times cannot be trusted — otherwise new books may never be discovered. |
| `book_cache_writer_id` | string | generated per installation | Names the exported book cache this installation owns, `app/book-cache-{id}.json`, so several machines can share a shelf without overwriting each other. Letters, digits, `-` and `_`, at most 64 characters. Set it to pin a predictable name. Ignored on a read-only shelf. |
| `book_cache_interval` | duration | `1h` | How quickly a change reaches the exported book cache. `0s` exports at every opportunity. Only used when the export is enabled. |

Leave `book_cache_writer_id` unset and the server supplies a stable random ID
for this installation. Explicitly setting it to `""` on a writable shelf is
therefore not the way to disable the export — the server fills it back in.

For what these tuning keys cost and buy on each kind of filesystem, see
[Shelf cache and disk I/O](../concepts/shelf-cache-and-io.md#tuning-options)
and [Configure an SMB shelf file source](../configuring-smb-shelf.md).

Scan settings held in the shelf's own `shelf.json` are a separate mechanism and
are not listed here; see [Data model](../concepts/data-model.md).

### `shelves[].source`

The server resolves `credential` references into plaintext secrets for the
source client; a reference does not mean the process never handles a password
or token. Keep referenced files private to its user. These remote-source
credentials are separate from `dav_export.token_file` and the UI API's
`local_token`; see [Where credentials live](../deployment-and-threat-model.md#where-credentials-live)
for storage and transmission boundaries on each host.

Opens a shelf from somewhere other than a local path. A `plainshelf` or
`webdav` source is a **virtual shelf**: always read-only whatever `read_only`
says, never locked or exported, listed from the exported book cache when the
remote has one, and kept readable offline from copies under `store_path`. See
[Shelf sources and credentials](../concepts/shelf-sources.md).

| Key | Type | Used by | What it does |
|---|---|---|---|
| `type` | string | all | `local`, `plainshelf`, `webdav` or `pcloud`. Any other value fails startup. `pcloud` is refused on the server for now. |
| `path` | string | `local`, `pcloud` | The shelf directory. |
| `url` | string | `plainshelf`, `webdav` | URL of the shelf directory, `http` or `https`. It must not carry credentials, a query or a fragment. |
| `username` | string | `webdav` | Sign in as this user, sending the credential as HTTP Basic. Unset, the credential is sent as a bearer token. |
| `credential` | string | `plainshelf` (required), `webdav`, `pcloud` | A reference to the secret, never the secret itself: `env:NAME` reads an environment variable, `file:/path` a file's trimmed contents. Resolved at startup and again whenever the remote answers 401, so a rotated token is picked up without a restart. |
| `host` | string | `pcloud` | The regional API host. |
| `user_id` | string | `pcloud` | The pCloud account ID. |
| `client_id` | string | `pcloud` | The pCloud app key. |

A key that does not belong to the declared `type` fails startup, as does a
credential that is not a reference or names nothing. A remote that cannot be
reached does not stop the server: the shelf answers `SOURCE_UNAVAILABLE`, or
`SOURCE_UNAUTHORIZED` when the remote refuses the credential, until it can. A
`url` the remote answers 404 for (a typo, a shelf that is no longer shared, a
moved folder) answers `NOT_A_SHELF` rather than an empty shelf; a shelf already
listed keeps its books and offline snapshot until the folder is back.

```yaml
shelves:
  # Another PlainShelf's dav_export; the token file is copied from that machine.
  - id: living_room
    name: Living room
    source:
      type: plainshelf
      url: http://192.168.1.20:20001/dav/default_shelf/
      credential: file:/etc/plainshelf/living_room.token
  # Any WebDAV server holding a shelf directory.
  - id: nas
    source:
      type: webdav
      url: https://nas.example/dav/books/
      username: reader
      credential: env:PLAINSHELF_NAS_PASSWORD
```

#### Tested WebDAV servers

The following servers were tested on 2026-10-18 with the Go server's `webdav`
source, HTTP Basic authentication, and a fresh local `store_path` for each
opening. Both listed the same books and folders as the local shelf and returned
identical source metadata, text, and cover bytes. No client changes were needed.

| Server | Authentication tested | Requests to open and list books and folders |
|---|---|---|
| rclone v1.75.2, `serve webdav` over a local directory | Username and password | 3 |
| Nextcloud 35.0.2, Apache 2.4.68 / PHP 8.5.11, SQLite | Username and app password | 3 |

For rclone, point `serve webdav` at the **shelf root**, which contains `books/`
and `app/`. Set `RCLONE_USER=reader` and `RCLONE_PASS` to the password in the
environment of the serving process, then run:

```sh
rclone serve webdav /path/to/shelf --addr 127.0.0.1:21621 --read-only
```

In the PlainShelf process, set `PLAINSHELF_RCLONE_PASSWORD` to the same password:

```yaml
shelves:
  - id: rclone
    source:
      type: webdav
      url: http://127.0.0.1:21621/
      username: reader
      credential: env:PLAINSHELF_RCLONE_PASSWORD
```

For Nextcloud, upload the complete shelf directory, including
`app/book-cache-*.json`, into the user's files. Create an app password under
**Personal settings → Security → Devices & sessions**, and store it in the file
named by `credential`. For a shelf uploaded as the `Books` folder:

```yaml
shelves:
  - id: nextcloud
    source:
      type: webdav
      url: https://cloud.example/remote.php/dav/files/reader/Books/
      username: reader
      credential: file:/etc/plainshelf/nextcloud-app-password
```

Replace `reader` with the login name, and percent-encode special characters in
each URL path segment. The test used a folder named `PSW 162 & 100% #+`, addressed
as `PSW%20162%20%26%20100%25%20%23%2B/`. Nextcloud returned lowercase percent
escapes in its WebDAV `href` values; these decoded correctly. Both servers also
read a book under `books/小說 & 100% #+/` and returned usable HTTP dates for
`getlastmodified`.

The request counts above used the two-book `plain-book` conformance fixture,
with its `Fiction` folder renamed as above and one usable book cache exported
by PlainShelf. Requests were counted through a local recording reverse proxy,
from shelf creation through `WaitReady`, `GET /api/shelves/<id>/books`, and
`GET /api/shelves/<id>/folders`, before reading individual books:

1. `GET shelf.json` — 200.
2. `PROPFIND app/` with `Depth: 1` — 207.
3. `GET app/book-cache-webdav-smoke.json` — 200.

No opening request entered `books/`. Listing the book's sources, reading its
23-byte text, and reading its 5,072-byte PNG cover then took 8 more requests on
rclone and 7 on Nextcloud. rclone compressed the text response; the Go HTTP
client's decompression left its length unknown, so `davfs` made an additional
`PROPFIND` to obtain the uncompressed size. Nextcloud supplied the text length
directly. These counts describe this fixture and sequence, rather than every
shelf or server configuration.

With a wrong password, both servers returned 401 and PlainShelf's book-list
API answered HTTP 503 with `error.code: SOURCE_UNAUTHORIZED`. After stopping
each WebDAV server, reopening with a fresh `store_path` answered HTTP 503 with
`error.code: SOURCE_UNAVAILABLE`. A fresh store matters here: previously
downloaded books may remain readable offline. The compatibility test used
loopback HTTP; use HTTPS when credentials cross the network.

### `app_conf.epub_import_strategy`

The default conversion options for an EPUB import that does not carry its own.
See [EPUB import](../importing/epub.md) for what each one produces. An
[FB2 import](../importing/fb2.md) uses the same defaults, with `markdown` in place of
`images`.

| Key | Type | Default | What it does |
|---|---|---|---|
| `preset` | string | `markdown` | Output layout. `markdown` writes headings and keeps inline emphasis, storing the book as `md`. `plain` writes bare title lines and stores it as `txt`. `images` turns an EPUB made of page images into comic pages and converts any other EPUB to Markdown. Any other value is rejected and the built-in default is used. |
| `include_description` | bool | `true` when the section is absent | Also write the book description at the top of the text. It is always saved to the book's metadata regardless. |
| `keep_images` | bool | `true` | Store the EPUB's illustrations beside the text and link them. Ignored by the `plain` preset, whose output would show the link markup literally. |

Each key here defaults on its own, so a block may set only what it wants to
change: writing just `keep_images: false` leaves `preset` at `markdown`.

`include_description` is the one key whose default depends on the section
being present: with no `epub_import_strategy` block at all the built-in default
applies and the description is included, but inside a block you wrote, an
omitted `include_description` is `false`. Set it explicitly.

A strategy saved from **Settings → Import & covers** takes precedence over this section.

## Logger blocks

`logger`, `app_conf.logger`, `app_conf.worker.logger` and each shelf's `logger`
all take the same shape. Each is an independent logger with its own destination.

| Key | Type | Default | What it does |
|---|---|---|---|
| `level` | string | `info` | `debug`, `info`, `warn` or `error`. Any other value fails startup. |
| `format` | string | `json` | `json` or `text`. Any other value fails startup. |
| `add_source` | bool | `false` | Include the Go source file and line in each entry. Useful when reporting a bug, noisy otherwise. |
| `log_file` | mapping | `stderr` | Where entries go; see below. |

### `log_file`

| Key | Type | Default | What it does |
|---|---|---|---|
| `type` | string | `stderr` | `stderr`, `stdout`, `none` (discard), `filename` (one file, appended forever) or `filename_rotate` (one file per day). Any other value fails startup. |
| `filename` | string | none | The file to append to. Used only by `type: filename`. |
| `dir` | string | none (required by `filename_rotate`) | Directory holding the rotated files, created if missing. Used only by `type: filename_rotate`, which needs it: leaving it empty fails startup, because there is no working directory the log files could safely default into. |
| `prefix` | string | `log` | Name prefix of the rotated files, which are `{prefix}-YYYY-MM-DD.log`. Used only by `type: filename_rotate`. |
| `retention_days` | int | `30` | Delete rotated files older than this many days. `0` keeps every file forever; a negative value fails startup. Used only by `type: filename_rotate`. |

Only `filename` and `filename_rotate` produce files the **Logs** page can list
and read; `stderr`, `stdout` and `none` leave it with nothing to show.

!!! warning "`filename_rotate` without `dir` fails startup"
    The rotating writer creates its directory before opening the day's file, and
    creating the empty path fails — silently, because a logger has nowhere to
    report that it cannot write. So the server refuses to start instead, with
    `missing log dir: filename_rotate requires dir`. Both shipped example
    configs set `dir`; if you write your own, set it too.

Deletion happens at rotation, when the first log line is written on a new day,
so an idle or stopped server deletes nothing. Nothing else ever removes these
files. A retention window saved from **Settings → System → Logs** overrides
`retention_days` for the application, worker and shelf loggers while the server
runs; see [Logs](../logs.md#retention).

## A complete example

Every key on this page in one file, at the value it takes by default. Required
keys such as `addr` have no default and take the shipped example's value, and
so do the log destinations, whose default `stderr` leaves the **Logs** page
nothing to list. Copy the parts you need rather than
running this as it stands — the paths are relative to the working directory.

```yaml
logger:
  level: info
  format: json
  add_source: false
  log_file:
    type: stderr

server_conf:
  addr: "127.0.0.1:20000"
  read_timeout: 60s
  write_timeout: 60s

# Off by default; see dav_export above.
# dav_export:
#   addr: "192.168.1.20:20001"
#   read_timeout: 60s
#   write_timeout: 60s
#   token_file: ./dav-export.token

app_conf:
  logger:
    level: info
    format: json
    log_file:
      type: filename_rotate
      dir: ./logs
      prefix: root
      retention_days: 30

  worker:
    max_len: 100
    max_keep: 100
    logger:
      level: info
      format: json
      log_file:
        type: filename_rotate
        dir: ./logs
        prefix: worker

  shelves:
    - id: default_shelf
      name: Default Shelf
      lib_root: "./shelf"
      read_only: false
      scan_interval: 1m
      book_check_interval: 1m
      lock_mode: flock
      lock_timeout: 30s
      scan_cache: true
      # book_cache_writer_id: my-laptop
      book_cache_interval: 1h
      logger:
        level: info
        format: json
        log_file:
          type: filename_rotate
          dir: ./logs
          prefix: shelf

  store_path: "./store"
  cover_to_jpg: false
  read_only: false

  epub_import_strategy:
    preset: markdown
    include_description: true
    keep_images: true

  security:
    mode: "local_token"
    protect_read: false
    token_header: "X-PlainShelf-Token"
    allow_missing_origin_with_token: true
    allowed_origins:
      - "http://127.0.0.1:20000"
      - "http://localhost:20000"
      - "http://127.0.0.1:5173"
      - "http://localhost:5173"
```

## Settings that are not in this file

These settings are stored in `store_path` and changed from the UI:

- cover-to-JPEG conversion, the EPUB import default, and the log retention
  window, where a saved value overrides the config file;
- whether books marked as adult content are shown, which has no key in this
  file and is hidden until changed.

Reading progress, history and reading time live on each client, not on the
server.
