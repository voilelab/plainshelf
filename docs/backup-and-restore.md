# Backup and restore

PlainShelf tells you to back up before upgrading. This page is the part that
makes that instruction usable: **what to copy, and how to put it back.**

For what those files actually are, see [Data model](concepts/data-model.md); for
what an upgrade does to their format, see
[Data format versioning](concepts/data-format-versioning.md). This page does not
repeat either — it assumes you want a working library back, not an explanation
of the layout.

!!! warning "Before 1.0"
    Until `1.0.0-rc1`, an upgrade can change the on-disk format in a way an older
    build will not read. A backup taken immediately before each upgrade is the
    only supported way back to the previous release, and stays the way back
    after the freeze, which protects a newer build reading an older shelf rather
    than the reverse. See
    [Rolling back to an older release](#rolling-back-to-an-older-release).

---

## What a backup has to cover

Your library is not in one place. State lives in several places, and they are
not equally important or equally replaceable:

| What | Where it lives | Holds | If you lose it |
|---|---|---|---|
| **Shelf directory** | `lib_root` in the config file | `books/` (your library), `trash/` (deleted books not yet emptied), and the optional [`shelf.json`](concepts/data-model.md#shelfjson) (this shelf's ignored directories and adult-content folders). `app/` is rebuildable cache. | Your books are gone. Nothing rebuilds them. Without `shelf.json` the shelf goes back to the built-in defaults. |
| **Application store** | `app_conf.store_path` | `settings.json`: cover-to-JPG conversion, the EPUB import preset, log retention, whether books marked as adult content are shown, and the book-cache writer ID. Under `offline/`, each [virtual shelf](concepts/shelf-sources.md#offline-copies)'s last listing and downloaded books. | Settings with a config key return to the value in your config file, or to the built-in default. Adult content goes back to hidden, because that setting has no config key. Downloaded books and the saved listing are gone; while the source is reachable you can download the books again. |
| **Config file** | wherever you pass `-conf` | Shelf list and each shelf's `source` block, bind address, security mode, log settings. A `credential` here is a reference, not the secret. | You reconfigure by hand — and until you do, PlainShelf does not know where your shelf is. |
| **Credential secrets** | the environment, a secret file, the OS keychain, or Android Keystore; see [Credentials](#credentials-are-backed-up-separately) | The passwords and tokens that virtual shelves sign in with. | A virtual shelf cannot open its source until you supply the secret again. |
| **Client device data** | the browser profile, the desktop app's data directory, or the phone | Reading progress, read history, reading time. **Not on the server.** | Every book reopens at the beginning on that device. |

Only the shelf directory is irreplaceable, and it is what most people picture
when they hear "back up the shelf". Downloaded books in the store can become
irreplaceable too: if a virtual shelf's source is gone for good, its offline
directory holds the only copy of the books you downloaded from it.

### Upgrading from the database-backed settings store

Server and desktop builds now use `settings.json`, the same format as Android
and the browser demo. Older Badger settings are not imported automatically;
the old database files are left untouched, and the first start after the
upgrade logs a warning naming the store path. Before upgrading, record your
cover-conversion, EPUB import, log-retention, and adult-content settings, then
apply them again after the upgrade. Settings otherwise fall back to their
configured or built-in defaults, and adult content is hidden. The app generates
a new book-cache writer ID when one is absent from `settings.json`.

Books, reading progress, and offline copies do not move during this change.
Keep the old store backup if you need to return to an older release. Existing
Android and browser-demo `settings.json` files continue to work.

The JSON file stores setting values as base64-encoded byte strings. Stop the app
before restoring it or editing it by hand. Native builds hold an exclusive lock
on `settings.json.lock` until the store closes; the browser demo relies on its
single serving tab instead. Each save is flushed to disk before it replaces the
file. If `settings.json` is still unreadable, for example after a disk fault,
startup fails rather than silently resetting settings; move the file aside to
start with defaults.

### Do they have to be from the same moment?

Mostly no, and that is a deliberate consequence of the filesystem-first design.

- **A local shelf and the store are independent.** The settings in the store
  refer to no book, folder, or ID. Restoring last week's store beside today's
  shelf gives you last week's settings and today's library; nothing breaks.
- **The store's offline directories do refer to books,** by ID and path on a
  virtual shelf's source. An older copy beside a source that has moved on still
  opens. The saved listing is replaced at the next successful read from the
  source. A downloaded book that changed on the source reports an update, and a
  copy of a book that was since moved or replaced there is no longer used. What
  an older store cannot give back is a book downloaded after that backup.
- **The config file is independent too**, as long as its `lib_root` and
  `store_path` still point at where you restored those directories.
- **The shelf directory must be restored as one unit.** `books/` and `trash/`
  reference each other: `trash.json` records the path a book came from, and
  restoring a book from the trash puts it back there. Copying `books/` from one
  backup and `trash/` from another leaves the trash pointing at paths that no
  longer mean what it thinks.
- **Client device data is per device and per origin,** so there is no shared
  moment to be consistent with in the first place. See
  [Reading progress, history, and time](#reading-progress-history-and-time).

---

## What a shelf-only backup loses

This is the trap. "The filesystem is the source of truth" is true, and it makes
people conclude that copying the shelf directory is a complete backup. It is
not, and the gap is not in the books — it is in everything the shelf was never
holding.

Restore only the shelf directory and you get back, intact and byte-for-byte:
every book, every book **ID**, the folder tree including folders that hold no
book, the trash with its original paths, every source file, and `shelf.json`.
What you do **not** get back:

- **Reading progress, read history, and reading time.** These are per-device and
  have not been on the server since v0.9.0. A server-side backup has never
  contained them and restoring one will not bring them back. This is the single
  most common surprise.
- **The stored server settings.** They are in the application store, not the
  shelf. After a shelf-only restore they silently revert: to the value in your
  config file if it sets one, to the built-in default otherwise. Adult content
  goes back to hidden.
- **Offline copies of virtual shelves.** They are in the application store too.
- **Shelf backgrounds.** The color or image chosen under **Shelf background** in the
  library page's **⋯** menu is kept by the browser or desktop app that set it,
  never in the shelf, so other devices and a restored shelf show the default
  look.
- **Your configuration**, if the config file lived outside the shelf, which it
  normally does.
- **Credential secrets**, which are in none of these directories.

None of that is a corruption; a shelf-only restore gives you a working library.
It just gives you a slightly different one than you had, and it does so without
an error message.

---

## Taking a backup

### Stop PlainShelf first

Stop the server or quit the desktop app before you copy anything. This is not a
formality:

- **The application store is a database directory,** not a plain file. A copy
  taken while the process is running can catch it mid-compaction, and the copy
  is not a point-in-time snapshot of the whole directory.
- **The shelf lock does not help you.** `app/library.lock` keeps a second
  PlainShelf from opening a shelf that one already has open. It does not stop
  `cp` or `rsync` from reading a file, and it is not a snapshot mechanism. What
  it *does* give you is that each individual file is written atomically (a temp
  file renamed over its destination), so a copy never catches a half-written
  `book.json`. See
  [Write safety](concepts/shelf-cache-and-io.md#write-safety).

So the risk of copying a running shelf is not a torn file; it is a torn
*library*: a book copied before an edit and its source copied after, or a book
whose move between folders is half-reflected in the copy. On an idle shelf that
window is empty and a running copy is usually fine. Before an upgrade, when the
backup is the thing you are relying on, take the ten seconds and stop the
process.

If you cannot stop it, as with a shared server or a scheduled job, use a
filesystem snapshot (LVM, ZFS, APFS, a NAS snapshot) and copy from the snapshot.
That gives you the point-in-time consistency the copy itself cannot.

### Server (binary or built from source)

```sh
# 1. Stop the server.
# 2. Copy, dated so you can tell backups apart.
cp -a /path/to/shelf  /path/to/backup/shelf-2026-09-03
cp -a /path/to/store  /path/to/backup/store-2026-09-03
cp    /path/to/config.yaml /path/to/backup/config-2026-09-03.yaml
```

`rsync -a` is equivalent and better for repeated backups:

```sh
rsync -a --delete /path/to/shelf/ /path/to/backup/shelf/
rsync -a --delete /path/to/store/ /path/to/backup/store/
```

`lib_root` and `app_conf.store_path` in your config file are the two paths to
substitute. See [Local Shelf File Source](configuring-local-shelf.md). Copying
the whole store directory also copies `offline/`, so downloaded books come with
it.

You may exclude `app/`, since it is rebuilt on the next start, but excluding it
saves little and risks a filter that also drops `trash/`. Copying it is simpler
and safe.

!!! warning "Do not skip dotfiles"
    Older shelves keep the trash in a hidden `.trash/` directory, so a backup
    command that skips dotfiles silently drops every book you deleted but had
    not emptied. `cp -a` and `rsync -a` as shown include it. See [`trash/` was
    `.trash/` before](concepts/data-model.md#trash-was-trash-before).

!!! warning "Do not back up the shelf with Git"
    Git tracks files, not directories, so a folder that holds no book is not in
    the commit and is not there after a checkout. See
    [Git does not back up empty folders](#git-does-not-back-up-empty-folders).

### Docker

The container keeps everything under one volume, `/data`
(`/data/shelf`, `/data/store`, `/data/logs`), with the config mounted separately
at `/etc/plainshelf/config.yaml`. Back up the volume, not paths inside the
container:

```sh
docker stop plainshelf

docker run --rm \
  -v plainshelf-data:/data:ro \
  -v "$PWD:/backup" \
  ubuntu:24.04 tar czf /backup/plainshelf-data-2026-09-03.tar.gz -C /data .
```

Then start PlainShelf again with your usual `docker run` command. The documented
one uses `--rm`, so stopping the container removes it; the volume and its
contents are unaffected.

If you mounted your own config file, back up that file from the host as well —
it is not inside the volume.

### macOS desktop app

The desktop app keeps its data in your user config directory, not next to the
shelf:

```text
~/Library/Application Support/PlainShelf/
├─ shelves.json            the shelves you added, and their settings
├─ preferences.json        language, zoom, reader font and theme, and other UI preferences
├─ store/                  the application store, with virtual shelves' downloads in offline/
├─ logs/
├─ reading_progress.json   per-device — this machine's reading positions
├─ read_history.json       per-device
└─ reading_stats.json      per-device — reading time
```

The shelf directories themselves are wherever you pointed the app; `shelves.json`
lists them. The token of a shelf read from another device is in the system
keychain, not in this directory, so a restored copy asks for it again: remove
that shelf and add it back.

```sh
# Quit PlainShelf.app first.
cp -a ~/Library/Application\ Support/PlainShelf \
      ~/Backups/PlainShelf-appdata-2026-09-03
cp -a /path/to/your/shelf ~/Backups/shelf-2026-09-03
```

Unlike the server and Docker cases, this one **does** capture your reading
progress: the desktop app stores those three documents as JSON files in that
directory rather than in the WebView's storage, precisely so they survive.

### Android local shelf

A local shelf lives in the app's private storage, so uninstalling the app
deletes it unless you keep the app's data when Android 10 or later asks. Back
it up from the app: **Settings → Shelves → Export** on the
shelf. The app writes a zip and asks where to save it; the shelf list then shows
when it was last exported. Cancelling, or a failed save, leaves no file and
keeps the old time.

The zip holds `books/`, `trash/` and, when the shelf has one, the
[`shelf.json`](concepts/data-model.md#shelfjson) at its root, so unzipped it is
a `lib_root` the desktop app or a server opens as is, with the same ignored
directories and adult-content folders. It does not carry `app/` (rebuildable
cache) or reading progress, which stay on the device.

The export covers the local shelf only. Books downloaded from a pCloud or WebDAV
shelf are in the app's private storage and are not in any export.

Android's own backup does not replace this. Google cloud backup leaves local
shelves out, so restoring a phone from it brings none back. Moving to a new
phone with a cable or Wi-Fi transfer (Android 12 and later) does copy them,
but the export zip is the only backup PlainShelf guarantees.

If transferred local shelf directories return without their connection entries,
the app recreates those entries on first launch when the entry list is empty.

If background work such as a cover conversion or an import is still running, the
export waits up to 30 seconds and then asks you to try again later rather than
write an incomplete backup.

### Backing up a single book

**Download → Whole book (all files)** on a book's page saves that book as a zip
with its `.bookpkg` folder inside; see
[Downloading a whole book](library-and-reader.md#downloading-a-whole-book).
PlainShelf does not need to be stopped for it.

To restore the book or move it to another shelf, unzip it, put the `.bookpkg`
folder anywhere under that shelf's `books/`, and rescan the shelf. The book
keeps its ID and its current version. The app cannot import this zip itself.

- **Reading progress is not in the zip.** It is kept on each device, not in the
  book's folder; see
  [Reading progress, history, and time](#reading-progress-history-and-time).
- **Do not unzip it into a shelf that still has the book.** Both folders would
  carry the same book ID, and PlainShelf expects an ID once per shelf. Remove
  the old folder first, or use **Copy** in the app to get a second book with its
  own ID.

### Git does not back up empty folders

Git tracks files, not directories, so a [folder](concepts/folders.md) that holds
no book (one you created ahead of time, or one whose books you have since moved
out) is not in the commit and is not there after a checkout. Books themselves
are directories full of files and come back intact; what a Git backup loses is
the shape of the shelf around them.

PlainShelf hits the same property internally, which is why it records the folder
list in its own right instead of deriving it from the books: an empty folder
holds no book, so nothing can rebuild it from the library.

Two ways to live with that:

- **Accept it,** and re-create the empty folders by hand after a restore. They
  are only directories, so `mkdir` under `books/` or the app's own folder
  creation is enough. [Restoring a shelf](#restoring-a-shelf) below says how to
  spot which ones are gone.
- **Put a `.gitkeep` (or any placeholder file) in each folder you want
  preserved.** Git then has a file to track and keeps the directory.
  PlainShelf's scanners look only at directories under `books/`, so such a file
  never shows up as a folder or a book — but it is still a file you did not put
  in your library, and while it is there PlainShelf refuses to delete that
  folder and names the file in the error; remove the file first.
  PlainShelf neither creates nor removes these files, and does not plan to:
  `books/` holds your files, not the app's.

Use `cp -a` or `rsync` when you want a backup with none of these caveats.

### Credentials are backed up separately

A virtual shelf's `credential` is a [reference](concepts/shelf-sources.md#credentials)
such as `env:NAME`, `file:/path`, or `host:ID`. The config file and
`shelves.json` hold only the reference. The secret it names is somewhere a
PlainShelf backup does not reach:

| Reference | Where the secret is | What to back up or redo |
|---|---|---|
| `env:NAME` | an environment variable of the server process | wherever you set it: a service unit, a Compose file, a shell profile |
| `file:/path` | that file, often outside the config directory | the file itself, or a Docker secret's source |
| `host:ID` on the desktop | the operating system keychain | keychain backup, or remove the shelf and add it again |
| `host:ID` on Android | Android Keystore | after a reinstall, authorize pCloud or enter the token again |

The secret is not in the store either: PlainShelf never writes it there. See
[Where credentials live](deployment-and-threat-model.md#where-credentials-live).

---

## Restoring

### Restoring a shelf

1. **Stop the server or desktop app, and confirm it is stopped.** Neither lock
   protects you here: both the shelf lock and the store's own lock are held on
   an open file, so moving a directory aside in step 2 takes the lock away with
   it. A process you left running keeps resolving `lib_root` by path, which is
   now the directory you just restored — so it writes into your restored data
   while a second process does too, with nothing excluding either. See [When a
   restore fails to start](#when-a-restore-fails-to-start) for the case where
   the lock does catch you.
2. **Move the current directories aside rather than deleting them.** If the
   restore turns out to be the wrong backup, you still have what you had.
3. **Restore the shelf directory, and the application store if you backed it
   up.**
4. **Restore the config file** if you are rebuilding on a new machine, and check
   that its `lib_root` and `store_path` point at where you just put things.
5. **Start PlainShelf.**

```sh
# server
mv /path/to/shelf /path/to/shelf.old
mv /path/to/store /path/to/store.old
cp -a /path/to/backup/shelf-2026-09-03 /path/to/shelf
cp -a /path/to/backup/store-2026-09-03 /path/to/store
./plainshelf-srv -conf config.yaml
```

```sh
# docker — replaces the volume's contents; take the backup above first
docker stop plainshelf
docker run --rm \
  -v plainshelf-data:/data \
  -v "$PWD:/backup" \
  ubuntu:24.04 sh -c 'find /data -mindepth 1 -delete && tar xzf /backup/plainshelf-data-2026-09-03.tar.gz -C /data'
# then start PlainShelf again with your usual `docker run` command
```

```sh
# macOS desktop — quit PlainShelf.app first
mv ~/Library/Application\ Support/PlainShelf \
   ~/Library/Application\ Support/PlainShelf.old
cp -a ~/Backups/PlainShelf-appdata-2026-09-03 \
      ~/Library/Application\ Support/PlainShelf
mv /path/to/your/shelf /path/to/your/shelf.old
cp -a ~/Backups/shelf-2026-09-03 /path/to/your/shelf
```

`cp -a src dst` copies *into* `dst` when `dst` already exists, which is why each
snippet moves the current directory aside first.

You can skip `app/library.lock`, `app/library-lock-holder.json`, `app/tmp/`, `app/scan-cache.json`, and
`app/book-cache-*.json` when restoring, or drop `app/` entirely; the server
recreates all of it on the next startup. Restore `books/` and `trash/` in full:
both hold books, and a restored `.trash/` from an older backup is renamed to
`trash/` on the next start. Restore `shelf.json` too, if the shelf has one.

Book IDs, folders, and the trash come back exactly as they were — an ID is a
value inside `book.json`, not something derived from a path, so a restore cannot
change one. Everything keyed on a book ID, including reading progress on a
device that still has it, matches up again.

If you restored from a Git checkout rather than a file copy, check the folder
tree before you start filing books again: every folder that was empty at commit
time is missing, and no error says so — the library simply comes back one or
more folders shallower. Compare the folder list in the app (or
`find books/ -type d`) with what you expect, and re-create the ones that are
gone. No book can go missing this way: a folder that still holds a book holds
files, so Git kept it.

### Restoring into the Android app

After a reinstall, **Settings → Shelves** offers **Restore from a backup zip**
while the app has no shelf; it imports the zip as below and opens it.

**Settings → Shelves → Import from zip** takes a zip exported above, or a
desktop or server `lib_root` zipped from a file manager (one wrapping folder is
fine), and always makes a **new** local shelf named after the file; the shelf in
use is not touched or switched. A zip is refused, with the reason, and nothing
is created when it has no `books/` folder, has a path that would land outside
the shelf, or is larger than 512 MiB or unpacks to more. The app stops reading
a picked file at that size rather than copy all of it first. A larger shelf
still exports, and its zip opens on the desktop or a server, but the app cannot
import it back.

### Restoring reading progress

Reading progress is not in the shelf backup, so it is restored separately and
only on the device that recorded it:

- **Desktop:** it is in the app data directory you restored above
  (`reading_progress.json`, `read_history.json`, `reading_stats.json`). Nothing
  else to do.
- **Browser:** it is in that browser profile's local storage for the origin you
  open PlainShelf on. Restoring a browser profile backup restores it. Clearing
  site data for that origin destroys it, and no server-side restore brings it
  back.
- **Android:** progress, history, and reading time are in the app's private
  storage and WebView storage on the device; reinstalling the app without a
  device backup loses them.

### When a restore fails to start

Restoring **in place**, over a store directory a running process still holds,
fails like this:

```text
Error starting plainshelf-srv: … settings store is already open: /path/to/store
```

That is the correct behavior, not a corrupted backup. Stop the other process,
including a container you thought you had stopped, and start again.

!!! danger "The lock does not catch the move-aside case"
    Both locks are held on an open file. If you followed the steps above and
    moved the current directories aside, the running process's locks went with
    the moved inodes, the restored directories get fresh unlocked ones, and the
    second process starts normally. You then have two writers on your restored
    data and no error anywhere. A successful start is not evidence that nothing
    else is running: check for it before you restore, not after.

### Verifying a backup before you rely on it

You do not have to overwrite your live shelf to find out whether a backup is
good. Point a second PlainShelf at the backup with `read_only: true` and look at
it:

```yaml
app_conf:
  shelves:
    - id: backup_check
      name: Backup check
      lib_root: /path/to/backup/shelf-2026-09-03
      read_only: true
  store_path: /tmp/plainshelf-backup-check-store
```

`read_only` turns off every write a shelf normally takes at startup (the lock
file, the scan cache, the exported book cache, the legacy trash migration), so
the backup is read exactly as it was found and comes out byte-identical. Give it
a throwaway `store_path` so you do not open your real store at the same time.
Then check the books, the folder tree, and the trash before you rely on the
backup. See [Opening a shelf
read-only](concepts/shelf-cache-and-io.md#opening-a-shelf-read-only).

---

## Reading progress, history, and time

Since v0.9.0 these three records live on the device that did the reading, not on
the server. That is what makes them invisible to every server-side backup, so
here is exactly where they are:

| Client | Where | Notes |
|---|---|---|
| Browser | `localStorage` keys `plainshelf.readingProgress`, `plainshelf.readHistory`, `plainshelf.readingStats` | Per browser profile **and per origin**. |
| Desktop | `reading_progress.json`, `read_history.json`, `reading_stats.json` in the app data directory | Deliberately files, not WebView storage, so clearing WebView data does not take them. |
| Android | Read history and reading time in `plainshelf-cache/read-history.json` and `plainshelf-cache/reading-stats.json` in the app's private storage. Reading progress in WebView `localStorage` for a shelf the app opens itself (local, pCloud, WebDAV), and in a per-book `progress.json` in the app's private storage for an external PlainShelf server connection | Not covered by a shelf backup or the shelf export. |

What follows from that:

- **An origin is a scheme, host, and port.** The browser scopes storage to the
  origin the UI was served from, and PlainShelf keys each record by the shelf
  within it. Move the server to a different port or hostname and the browser
  sees a different origin: the library is unchanged, and that browser's reading
  positions start from zero. Nothing was lost, because they are still under the
  old origin, but nothing follows you either.
- **Backing up a browser profile is the only way to back up web reading
  progress.** PlainShelf has no export for these records today.

---

## Rolling back to an older release

The reason to take a backup before upgrading is that an upgrade can write a
format the previous release will not touch. When that happens, a book written by
the newer build becomes read-only under the older one, and the API answers
`409 Conflict` rather than modifying it — the refusal is the protection.

To go back to an older release:

1. Stop PlainShelf.
2. Install the older release.
3. Restore the shelf from the backup taken **before** the upgrade, following
   [Restoring a shelf](#restoring-a-shelf).
4. Start the older release.

Restoring is required, not optional: downgrading the binary alone leaves the
newer on-disk data in place, and the older build will refuse to write it. The
same applies to keeping one older build next to an upgraded one; see
[Mixing versions](installation.md#mixing-versions).

Restore the whole shelf, not the books you think were touched. An upgrade
changes more than book files: simply opening a shelf with a build newer than the
`trash/` rename migrates a legacy `.trash/` to `trash/`, and a build that
predates the rename then shows an empty trash — every deleted book still on
disk, invisible. Caches under `app/` and the settings in the store can move the
same way. Restoring a single book's folder is only for the narrow case in
[When PlainShelf refuses to
write](concepts/data-format-versioning.md#when-plainshelf-refuses-to-write):
staying on the newer release and recovering one book it will not touch.

See [When PlainShelf refuses to
write](concepts/data-format-versioning.md#when-plainshelf-refuses-to-write) for
what the refusal looks like, and
[Data format versioning](concepts/data-format-versioning.md) for which formats
have changed.

---

## Verified

The backup and restore procedures on this page were run end to end on the `dev`
branch at commit `dae5b8f`, after v0.10.0, on Linux, in the server
configuration. What was checked:

- A full backup (`cp -a` of the shelf and store with the server stopped),
  followed by deleting both directories and restoring them, returned an
  identical library: the same book IDs, titles, folder placement, and source
  content; the folder tree including a folder that held no book; the trashed
  book with its `original_path`; and both stored settings.
- Restoring the shelf alone, without the store, returned the same books, IDs,
  folders and trash, and silently reverted the two stored settings to their
  config and built-in defaults — the loss described in
  [What a shelf-only backup loses](#what-a-shelf-only-backup-loses).
- Restoring without `app/` returned the identical library and rebuilt `app/` at
  startup.
- Web reading progress was recorded in a browser, confirmed absent after a full
  server restore in a fresh browser profile, and restored to the same offset by
  restoring that profile's local storage.
- Opening a backup with `read_only: true` listed every book, its ID, and the
  trashed book, and left the backup byte-identical.

Docker and macOS desktop commands follow the same procedure against the paths
those installations use; they were not executed on this run.
