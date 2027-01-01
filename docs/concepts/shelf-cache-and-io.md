# Shelf cache and disk I/O

PlainShelf is filesystem-first: the shelf directory on disk is the source of
truth, and the server keeps an in-memory cache so common browsing operations do
not need to reopen every metadata file on every request.

This page explains what PlainShelf reads during shelf startup and browsing, why
large shelves or network-mounted shelves can feel slower, and how to tune the
cache intervals.

---

## The first scan

When a shelf is opened, PlainShelf builds the book cache in the background. That
first build is a full scan of the shelf's `books/` tree.

During that first scan, PlainShelf:

1. walks directories under `books/`;
2. records every folder it passes, including empty ones;
3. detects book package folders ending in `.bookpkg`;
4. opens each book's `book.json` metadata file;
5. decodes the metadata into memory;
6. records the metadata file's modified time and size for later cache
   validation;
7. opens the book's current source `meta.json` to record its character count.

So a successful first build reads every book's metadata file once, and reads
nothing outside the configured shelf root.

---

## What gets read per book

For each discovered book package, the important disk operations are roughly:

- a stat of the book package folder when it is opened (the tree walk itself
  takes entry types from the directory listing and only stats an entry that is a
  symlink);
- a stat of `{book}.bookpkg/book.json` to remember its `mtime` and size, taken
  before the read so that an edit landing in between is picked up by the next
  freshness check;
- an open/read/decode of that `book.json`;
- an open/read/decode of the current source's `sources/{source}/meta.json`,
  which is where a book's character count is stored.

The amount of data read is usually small because `book.json` is a metadata file.
The cost is mostly from many small filesystem operations, not from raw
throughput.

For example, a shelf with 10,000 books may only read a modest amount of metadata
bytes, but it still needs thousands of directory, open, and stat operations.
That is usually fine on a local SSD, but it can be noticeable on HDDs, SMB/NAS
mounts, or other high-latency filesystems.

---

## Keeping the cache fresh

Once that first scan is done, book list operations normally return from the
in-memory cache.

PlainShelf still needs to keep the cache reasonably fresh. It does this with two
levels of refresh:

1. **Full scan**
   - Walks the `books/` tree again.
   - Discovers new, moved, or removed book packages and folders.
   - Reopens book metadata for discovered books.
   - Controlled mainly by `scan_interval`.

2. **Per-book freshness check**
   - Checks known cached books without walking the whole tree.
   - Stats each cached book's `book.json` and compares the current `mtime` and
     size with the cached values.
   - Reopens a book only when its tracked metadata file stat changed.
   - Controlled mainly by `book_check_interval`.

Within the configured intervals, repeated browsing can be served from memory
with little or no filesystem I/O. That includes the character counts the home
page shows: they are cached beside each book, so asking for them adds no disk
operation to a listing.

![Flowchart of a book or folder listing: a listing issued while the shelf is
still building its first cache is refused with 503 and Retry-After 3; a dirty
tree or an elapsed scan interval triggers a full synchronous walk that blocks
the caller; otherwise an elapsed book-check interval spawns a background
per-book stat that does not block. Every surviving path is answered from the
in-memory cache.](../assets/plainshelf-cache-refresh.svg)

The two tiers differ in more than frequency. A full scan is **synchronous**, so
mutations are visible to the caller that triggered it — and a slow shelf makes
that caller wait. The per-book check runs in a **background goroutine** under
the same shared lock every read takes, so it never blocks the listing that
scheduled it.

!!! note "The first gate covers both listings"
    Book and folder listings both check readiness before taking the shared
    lock. While the initial cache is still being built, either one is answered
    `503` with `SHELF_INITIALIZING` and `Retry-After: 3` rather than starting a
    scan of its own.

### Metadata changes with unchanged timestamps

The per-book check cannot detect an external edit that preserves both the size
and modification time of `book.json`. An equal-length title edit can have this
effect on a filesystem with coarse timestamps, or when a sync tool restores
the previous timestamp. The cached metadata can stay unchanged across repeated
per-book checks.

A full scan of a local or mounted shelf reopens every `book.json`, even when
its stat is unchanged. Use [Update book list](#rescanning-on-demand) to request
that scan, or wait for `scan_interval`. Reducing `book_check_interval` does not
help with a stat collision. Remote shelves use
[exported book caches](exported-book-cache.md) instead of this per-book check.

Comparing file contents on every check would add a read per book, including
unchanged books, on SMB and other network filesystems. A recent-timestamp rule
would catch some collisions but would still miss an equal-length edit that
restores an older timestamp. PlainShelf keeps the stat-only check and relies
on full scans for these edits.

### Character counts

A book's character count is not stored in `book.json` but in its current
source's `meta.json`, so the per-book freshness check above, which compares
`book.json`, cannot see a count change on its own.

PlainShelf closes that gap at the point of writing: every request that rewrites
a source's content, recomputes its statistics, or moves the current-source
pointer refreshes that book's cached count before it answers. A count is
therefore correct immediately after any change made through PlainShelf.

A source edited outside PlainShelf is the exception, and a scan does not cover
it. The count is read from `meta.json`, not measured from `source.txt`, and an
outside edit to `source.txt` leaves `meta.json` as it was, so neither the next
full scan nor **Update book list** changes the number. **Update content stats**
on the book's detail page measures the source again and writes the new count;
see [Source statistics](data-model.md#source-statistics).

### Folder listing

The folder tree comes from the same cache, filled by the same walk, so listing
folders is not a separate traversal of `books/` and is throttled by
`scan_interval` like any book listing.

Folders created, renamed, moved, or deleted through PlainShelf update the cache
as they happen, so they appear in the very next listing regardless of the
interval. Only a folder created or removed outside PlainShelf waits for the next
full scan.

A folder's own settings, its [`folder.json`](folders.md#folder-metadata), are
cached the same way. An icon set through PlainShelf shows at once; a
`folder.json` edited by hand shows after the next full scan, or after **Update
book list**. Only folders that have the file cost anything: the scan sees the
file in its folder's listing, and reads it once per full scan. It reads it every
time rather than trusting the folder's modification time, because editing a file
in place does not change the time of the folder that holds it. A shelf with five
folders that carry an icon adds five small reads to each full scan, and nothing
to a listing between scans.

### Skipping folders that did not change

A full scan does not have to list every folder to find out that nothing moved.

A directory's modification time changes whenever one of its **direct** children
is added, removed, or renamed. So each scan writes down the modification time of
every directory under `books/` together with the entries it found there, and the
next scan replaces the directory listing with a single stat wherever that time
is unchanged. On a shelf where most folders sit untouched between scans, which
is the normal case, the cost of a full scan drops from one listing per directory
to one stat per directory, plus a listing for the few that actually changed.

This is polling made cheaper, not polling removed, so it helps on an SMB, NAS,
or cloud mount for the same reason it helps on a local disk: on those mounts a
directory listing is several round trips and a stat is one.

What it deliberately does not do:

- **It does not decide whether a book changed.** A directory's modification time
  says nothing about what happened inside its subdirectories, so everything
  inside a `.bookpkg` folder, `book.json` above all, is still checked by the
  per-book stat described above. Editing a book is never hidden by this.
- **It does not trust a folder inside one that changed.** A modification time
  identifies a folder's content, not the folder itself: move one away and rename
  another into its place and the path holds something else, possibly carrying
  the same time. What rules that out is the folder above, because renaming a
  folder into place changes its parent's time. So a folder is only believed when
  its parent's listing is proven unchanged too. When a folder does change,
  everything below it is listed again on that one scan, and cheap again on the
  next.
- **It does not trust a folder that was just touched.** Timestamps are coarse:
  ext3 and HFS+ store whole seconds, a FAT-backed share reached over SMB stores
  two. A folder modified again inside the same tick would keep the recorded time
  and then look unchanged forever, so a folder modified within the last two
  seconds is left out of the record entirely and listed normally next time.
- **It does not survive being wrong.** The record lives in
  `app/scan-cache.json`, is checked against the real modification times on every
  use, and is discarded whole if it is missing, unreadable, or written by a
  newer build. The worst case is a scan that costs what it cost before.

The file is written after the first scan of a process and again at shutdown, not
after every scan. PlainShelf skips identical records. If shutdown interrupts
the initial scan, the next startup scans the shelf again using any previously
saved directory cache. Pressing **Update book list** still writes nothing.

---

## Rescanning on demand

Everything above is on a timer. Nothing tells PlainShelf that you just copied a
book into `books/` from outside it, so within `scan_interval` the book is not
there yet — and on an SMB, NAS, or cloud-mounted shelf there is no change
notification that could tell it sooner.

**Update book list** in the library's **⋯** menu is the answer. It walks the shelf
immediately and reports what it found, and it is the same action in every setup:
local disk, SMB, rclone or another cloud mount, and the Android client's pCloud
shelf alike. If something you changed outside PlainShelf has not appeared, this
is the thing to press.

Its endpoint is `POST /api/shelves/{shelf_id}/scans`.

- **`scan_interval` does not apply to it.** The interval exists to stop repeated
  browsing from re-walking the tree; pressing the button has already answered
  the question it asks.
- **It writes nothing.** The walk rebuilds the in-memory cache and touches no
  file in the shelf, so it works on a read-only server. That is what separates
  it from the manual export below, which forces the same walk but then writes a
  file.
- **The shelf stays readable while it runs.** The walk holds the same shared
  lock every read takes, so browsing is not blocked, and a large or slow shelf
  does not go unavailable for the duration.
- **Closing the shelf stops it.** Shutting the server down or removing the
  shelf cancels a walk in progress before its next folder or book, and the
  shelf keeps the listing from its last complete walk. The request then fails
  rather than reporting a partial count.
- **One walk at a time.** If a rescan is already running on that shelf, a second
  request is refused with `409` naming the one in progress, rather than starting
  a duplicate walk. It is refused rather than attached to it because a walk that
  began before your change cannot report your change — waiting for it and asking
  again is what actually answers the question.
- **It is rate limited.** Five walks can be started back to back, and one more
  becomes available every 10 seconds after that. Beyond it the request is
  refused with `429` and a `Retry-After`, which is deliberately a different
  answer from the `409` above: `409` means someone else's walk is running and
  will end on its own, `429` means you are asking faster than the shelf will
  walk. The limit exists so that a device on your network that has been
  compromised or misconfigured cannot hold the server's CPU and your SMB
  bandwidth with a loop of requests; it is set far above any pace a hand
  produces, so pressing the button, waiting for the walk, and pressing it again
  is never refused. It is not configurable. It governs this button only: a
  cross-shelf transfer forces the same walk as part of its preflight, and that
  neither spends this budget nor is refused by it.
- **It reports the counts it found**, so the button can say how many books and
  folders are on the shelf now.

---

## Tuning options

The defaults suit small and medium local shelves. Reach for these when a large
shelf makes startup or browsing cost noticeable disk activity, or when the shelf
sits on a network mount.

This section explains what each option does to the scan. For its type, its exact
default and the rest of the config file around it, see the
[Configuration reference](../reference/configuration.md#shelves).

!!! note "Shorter intervals reduce latency, not a consistency guarantee"
    Every interval here is a polling period, so shortening one only narrows how
    long an external change can go unnoticed. It never makes an outside change
    appear at once, and it provides no consistency guarantee across processes or
    machines that share a shelf. **Update book list** is the only way to force a
    change to be seen now, and one PlainShelf at a time is the only supported
    writer. On an SMB or NAS shelf, prefer *longer* intervals to cut round trips
    and reach for the button when you need a change immediately.

### `scan_interval`

How stale a full on-disk scan of the book tree may get. A shorter interval
discovers externally added, moved, or deleted books and folders sooner, at the
cost of more directory traversal and metadata reads. A longer one cuts
filesystem and network I/O and lets an outside change wait — and when it does,
the rescan above is what you press, rather than shortening the interval for the
one time a year you need it.

### `book_check_interval`

The same trade on the cheaper tier: how long a cached book's `book.json` may go
unstatted. Shorter notices an external edit to a book already in the cache
sooner; longer spares the repeated per-book stats, which is what costs on a
high-latency filesystem. Left unset it follows `scan_interval`.

### `scan_cache`

The folder-skipping behavior described above. Turn it off only for a mount whose
directory modification times cannot be trusted: some cloud storage gateways do
not update a directory's time when a child is added, and on such a mount a book
copied in from outside would never be discovered. If new books appear only after
you restart the server or delete `app/scan-cache.json`, this is the setting to
try.

A virtual shelf (`NewShelfFromFS`) always runs with it off: a remote tree need
not report directory times the way the machine that saved the snapshot saw them.

### `book_cache_interval`

How quickly a change reaches the exported book cache described below. It applies
only to shelves that export one, and it is not how often the file is rewritten:
an export whose content matches what was written last does not touch the disk,
so a shelf nobody changes is never rewritten no matter how short the interval
is.

All four belong to the shelf entry:

```yaml
app_conf:
  shelves:
    - id: default_shelf
      name: Default Shelf
      lib_root: /path/to/shelf
      scan_interval: 10m
      book_check_interval: 5m
      book_cache_interval: 30m
      scan_cache: off      # only for a mount with untrustworthy directory times
```

---

## Storage impact by filesystem type

### Local SSD

The disk-wear impact of these reads is usually negligible. SSD lifetime is
primarily affected by write volume, while shelf cache initialization mostly
reads small metadata files.

### Local HDD

The main cost is seek latency from many small directory and metadata operations.
That can make the first scan slow on a very large shelf, and every later full
scan pays much of it again: the scan cache spares the directory listings, not
the per-book opens. If browsing stays slow, a longer `scan_interval` is the
lever.

### SMB/NAS or other network mounts

Network filesystems are the most sensitive case. The expensive part is often the
number of round trips for stat, directory, and small-file reads rather than the
number of bytes transferred.

Prefer longer intervals here, and a finite `lock_timeout`; [Configure an SMB
shelf file source](../configuring-smb-shelf.md#3-configure-lib_root) has the
shelf entry to start from. If browsing is still slow, increase
`book_check_interval` first. If external additions or moves do not need to
appear immediately, increase `scan_interval` too.

---

## The exported book cache

The server and the desktop app also write each shelf's listing to
`app/book-cache-{writer-id}.json`, so that a client reading the shelf directly,
such as the Android app's pCloud shelf, does not walk it book by book. What the
file holds, when it is written and what a version mismatch costs are in
[The exported book cache](exported-book-cache.md).

---

## Write safety

Everything above describes reads. Writes follow two rules so that an abrupt
shutdown cannot leave the shelf in a broken state.

**Every file is written atomically.** Content goes to a temp file beside its
destination and is then renamed over it. A reader (PlainShelf, your backup tool,
or your file manager) never sees a partially written `book.json`, `meta.json`,
`source.txt`, `cover.*`, or `trash.json`. If the process dies mid-write, the
destination still holds its previous complete content.

Temp files are named `<destination>.<random>.tmp`. The `.tmp` suffix is
deliberate: file sync clients such as Dropbox, Syncthing, and iCloud are
commonly configured to ignore it, so an in-progress write is not synced before
it is complete. The random segment keeps two concurrent writers from sharing a
temp file.

**Creating and importing a book is transactional.** A new book is assembled in
full (its metadata, its first source, and the current-source pointer) inside
`app/tmp/`, and only then renamed into `books/` in a single step. A book
therefore either appears in your library complete or does not appear at all; an
interrupted import cannot leave a book with no source behind.

`app/tmp/` holds only in-progress data and is wiped when a shelf is opened, so
leftovers from an interrupted run are cleaned up automatically at startup.

A crash can still leave a stray `*.tmp` file next to its destination. These are
inert, since PlainShelf ignores them when scanning, and safe to delete by hand.

Writes to the same book run one at a time. A cover or source text is still saved
whole without a version check, so when two clients save the same one, the later
save replaces the earlier one. See [Concurrent change
handling](../known-issue.md#concurrent-change-handling).

### How an EPUB import uses the lock

An EPUB is parsed and converted **before** the shelf lock is taken. Only the write
step holds the exclusive lock, so converting a large EPUB does not block readers
for the length of the conversion.

![Swimlane diagram of the EPUB import pipeline: a client uploads an archive, the
server reads the import strategy, internal/epub parses and renders it to Markdown
or plain text, and only the final write step runs under the exclusive shelf lock,
producing a book package that holds the converted text and keeps the original
archive.](../assets/plainshelf-epub-import.svg)

---

## Importing a large book

An upload is spooled to the system temporary directory (`TMPDIR`, usually
`/tmp`) once it passes 1 MiB, and the importer reads a CBZ one page at a time
from that file. Server memory during an import therefore stays flat whatever
the book's size. The spooled upload is deleted when the request ends, whether
the import succeeded or not.

Disk is a different matter. A CBZ import writes the book's bytes three times:
the spooled upload, each page checked in a temporary directory, and the staged
book under `app/tmp/` that is then renamed into `books/`. The first two live in
`TMPDIR`, so plan for free space there of about twice the archive's size. On a
NAS where `/tmp` is a `tmpfs`, that space is RAM; point `TMPDIR` at a disk
before importing large comics.

Saving a source's text uses `TMPDIR` too: the whole text, up to 100 MiB, is
received there before it is written to the shelf, so a slow upload does not hold
up other work on the shelf.

A CBZ, PDF, FB2 or
[only kept](../importing/index.md#files-that-are-only-kept) upload may be up to
512 MiB, and a TXT, Markdown or EPUB file up to 100 MiB; anything larger is
refused with `413` ([limits](../importing/cbz.md#limits)). At 512 MiB, plan for
about 1 GiB free in `TMPDIR`.

The upload is bounded by `read_timeout` in
[`server_conf`](../reference/configuration.md#server_conf), which covers the
whole request including its body. At the sample's 60 s, a 300 MiB upload needs
more than 5 MB/s and a 512 MiB one about 9 MB/s. When `read_timeout` expires
during the upload, the import is refused with `400` and nothing is written.
Once the upload has arrived, the import restarts the `write_timeout` clock, so
`write_timeout` covers unpacking the book and sending the response, not the
upload. If that work outlasts it on a slow mount, the connection closes but the
book is still created; raise `write_timeout` for such a shelf.

The Android app downloads an `images` source for offline reading in bundles of
16 pages. The server streams each bundle without holding it in memory; the app
holds one bundle in memory while it unpacks it.
A `pdf` source has no bundle: its original file is fetched in one request and
held in memory whole while it is stored.

---

## Opening a shelf read-only

Opening a shelf normally writes to it before anything is read: the folder layout
is created if missing, `app/tmp/` is wiped, a legacy `.trash/` is migrated, and
the lock file, the scan cache, and the exported book cache are all written under
`app/`.

`read_only` turns every one of those off, so the shelf is taken exactly as it is
found:

```yaml
app_conf:
  shelves:
    - id: archive_shelf
      name: Archive (read-only)
      lib_root: /mnt/backup/plainshelf-shelf
      read_only: true
```

Use it for a shelf this PlainShelf instance cannot or must not write to — a
read-only mount or snapshot, a restored backup image, a share exported
read-only.

What changes:

| | Normal shelf | `read_only: true` |
|---|---|---|
| Missing `lib_root` | Created | Startup fails |
| `books/`, `trash/books/`, `app/tmp/` | Created if missing | Not created; a shelf without them still lists |
| Legacy `.trash/` migration | Runs at startup | Skipped |
| `app/library.lock`, `app/library-lock-holder.json` | Written when the shelf opens (`lock_mode: flock`); the holder record is removed when it closes | Never written; `lock_mode` is forced to `none` |
| `app/scan-cache.json` | Written at startup and shutdown | Never written; an existing one is still read |
| `app/book-cache-*.json` | Written when `book_cache_writer_id` is set | Never written; the ID is ignored |
| `app/fingerprint-cache.json` | Written by the source fingerprint task | Never written; the task is refused with 409, an existing one is still read |
| `app/page-hash-cache.json` | Written by the comic page hash task | Never written; the task is refused with 409, an existing one is still read |
| Creating, editing, moving, deleting | Allowed | Refused with HTTP 409 before anything is touched |

What that costs:

- **Every start pays for a full walk.** The scan cache is read but never
  written, so a read-only shelf cannot get cheaper across restarts the way a
  writable one does. On a large or high-latency shelf, that is the cost of the
  guarantee.
- **The refusal does not depend on the interface.** The app withdraws the
  controls that would write and shows a read-only banner (see [Open a shelf
  read-only](../configuring-local-shelf.md#open-a-shelf-read-only) for which
  ones), but the write endpoints stay routed and answer 409 either way, so a
  client that asks anyway is refused rather than obeyed.

`read_only` is per shelf, so one server can serve a writable shelf and an
archived one side by side. On the desktop app it is the **Read-only shelf**
toggle in **Settings → Shelves**, which closes and reopens that one shelf so the
change applies immediately.

`app_conf.read_only` puts the whole server in that mode instead: every write
request is refused, and every shelf, including one added after startup, is
opened exactly as if it carried `read_only: true`, so nothing in the table above
is written for any of them. Rescanning stays allowed, because a rescan only
walks the shelf and rebuilds the in-memory cache.
