# Known issues

## Shelf cache limitations

**If a change you made outside PlainShelf has not appeared, choose Update book
list in the library's ⋯ menu.** It walks the shelf immediately instead of waiting
for the next interval, and it is the same action in every setup below — local
disk, SMB or NAS, a sync folder, a cloud mount, and the Android client's pCloud
shelf. Every delay below that comes from an interval is bounded by it. See
[Rescanning on demand](concepts/shelf-cache-and-io.md#rescanning-on-demand).

For the operational model, the initial metadata scan, and tuning guidance, see
[Shelf cache and disk I/O](concepts/shelf-cache-and-io.md).

Two limits run through every setup, so they are stated once here rather than
repeated below.

**A change made outside PlainShelf is discovered on a timer.** Within
`scan_interval` a refresh may only reopen the books already in the cache rather
than walking the library, so a book added, moved, or deleted by anything other
than PlainShelf can take that long to appear. **Update book list** is what
shortens the wait to now.

**Between scans, staleness is judged from `book.json`'s size and modification
time.** The per-book refresh that runs on `book_check_interval` stats
`book.json` and reopens a book only when its size or modification time changed,
so an edit that leaves both unchanged is not noticed by that check, and neither
is a change to a cover or a source file, which does not move `book.json` at all.
A full scan is different: it reopens every `book.json` outright rather than
trusting its stat, so **Update book list**, which forces one, does pick these
up. A virtual shelf, such as the Android client's pCloud shelf, has no per-book
check at all; see [below](#a-pcloud-shelf-on-the-android-client).

It takes a full scan to find such an edit, whether the timer starts one or you
force one with the button. Until that scan the stale reading stands — though the
file itself is served correctly when something asks for it, since covers and
source text are read from disk, never cached.

On a single machine, or one server that several of your devices reach, those
two limits are the whole story. The setups below each add something to them.

### A shelf inside a sync folder (Dropbox, Google Drive, Syncthing, iCloud)

A file caught mid-sync (being renamed, copied, or still written) can fail to
reopen and is skipped for that pass, then picked up once the sync settles.

Sync clients also tend to preserve or normalize timestamps, which turns the
stat-based blind spot above from a corner case into something you can
realistically hit. Press **Update book list** once the sync has settled.

### A pCloud shelf on the Android client

The app opens the shelf with the same Go engine as the server, read-only. How
its book list follows changes depends on whether a PlainShelf server or desktop
app exports a book cache into the shelf's `app/` directory:

- **With an export,** the list comes from the newest
  `app/book-cache-*.json`. Once `scan_interval` has passed, the next listing
  checks for a newer export and takes it. A change therefore reaches the phone
  after the writer next exports it, which its `book_cache_interval` paces
  (one hour by default), and then within a minute, the default `scan_interval`,
  which the Android app does not change.
- **Without an export,** the app lists the shelf from its saved offline snapshot
  if it has one, and walks pCloud only when it has none. The timer does not walk
  the shelf again: a book added, removed, or renamed from another device appears
  only after **Update book list** in the library's **⋯** menu.
- **Update book list** walks pCloud directly in both cases and reopens every
  `book.json`, so it also picks up edits that an export has not caught up with.
  Walking costs one recursive listing plus requests per book.
- **When pCloud cannot be reached,** the app lists the shelf from the saved
  snapshot. Downloaded books open from the device. A book that was not
  downloaded answers that it is not downloaded instead of opening.
- **A stale list can make a book fail to open.** If a book was replaced or
  moved on pCloud since the list was read, opening it fails until the list is
  updated. Downloaded books are unaffected, because they are read from the
  device.

A WebDAV shelf, or another PlainShelf's export, opened as a virtual shelf on the
server, the desktop, or Android follows the same rules, with that source in
place of pCloud.

See [Offline copies](concepts/shelf-sources.md#offline-copies) and [Folder
metadata freshness on remote
shelves](concepts/exported-book-cache.md#folder-metadata-freshness-on-remote-shelves).

---

## Concurrent change handling

PlainShelf is designed for single-user operation. A PlainShelf that opens a
shelf for writing holds `app/library.lock` until it closes the shelf, so a second
PlainShelf cannot open the same shelf at the same time. Within one PlainShelf,
shelf-level structural operations (creating, moving, trashing, and restoring
books) run one at a time, and every file write goes through an atomic
temp-file-then-rename pattern, so a crash cannot leave a half-written file in
the shelf. Writes to the same book also run one at a time: editing details,
changing the cover, choosing the current source, saving source text, editing a
page list, and setting a series in bulk each wait for the previous one and start
from what it left. Writes to different books do not wait for each other, except
that a move, trash, restore, or other structural operation waits for every write
in progress and holds back the ones after it.

### The last cover or source text wins

An edit that changes only some of a book's details keeps the details another
write changed in the meantime. A cover upload and a source text save replace the
whole cover or the whole text, and PlainShelf does not check whether it changed
since you opened it: when two tabs or clients save the same one, the later save
replaces the earlier one without warning. The same goes for choosing the current
source. Editing a page list is checked, and is refused when the list changed
since it was read.

**Editing book details is checked too.** The form, opened with **Edit** on the
book page, remembers which version of the book's details it opened. If the book was changed after that, in another tab,
another client, or by another write, saving is refused with "This book was
changed somewhere else after you opened it" and `book.json` is left as the other
edit wrote it. The form keeps what you typed; **Reload latest details** replaces
it with the current details, after which you can make your change again. API
clients get this check by sending the `revision` from `GET` back with their
`PATCH`; a `PATCH` without it overwrites the fields it sends.

For normal single-user, single-tab usage none of this surfaces. It matters when
several browser tabs or clients edit the same book at the same time, and what it
costs there is a lost edit or a refused save, never a damaged shelf.

## Text encoding detection

**A text file's encoding is judged from its first 1 MiB.** Importing a `.txt`
or `.md` file, or saving a source's text, detects the encoding (UTF-8, GB18030,
Big5, or UTF-16 with a byte-order mark) from the start of the file and converts
the whole file from that. A file that is plain ASCII for its whole first 1 MiB
and only then switches to Big5 or GB18030 is taken as UTF-8, and the later
Chinese text shows as garbled characters. Convert such a file to UTF-8 before
importing it.
