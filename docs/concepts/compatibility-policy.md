# Compatibility policy

The on-disk format freezes at **`1.0.0-rc1`**, not at `1.0.0`. The first release
candidate is the point from which the shelf's user-data files stop taking
breaking changes; every release after it (a further `1.0.0-rc2` should one be
needed, the stable `1.0.0`, and the rest of 1.x) inherits those commitments
rather than starting them. What a shelf can rely on therefore depends on which
side of that tag it runs on, and the two are described separately below: the 0.x
series is still unstable, and everything from `1.0.0-rc1` on is covered.

## Before the freeze — the 0.x series

During the v0.x series the on-disk format may still change in breaking ways
between releases. Such changes are announced in the release notes, under
*Breaking changes*, by a pull request labelled `breaking`. That marker is
retired for the on-disk format at `1.0.0-rc1`: from the freeze on there is no such change left to
announce, so a new one appearing would be a bug rather than a documented break.
Concretely, for a shelf you are running on a 0.x build today:

- **Reading is not promised to survive a minor upgrade.** Moving from, say, 0.9
  to 0.10 may change how the format is read. Nothing here commits a later 0.x
  build to reading an earlier one's shelf unchanged.
- **No data migration is promised.** PlainShelf does not undertake to carry 0.x
  data forward across a breaking change. Where it drops data it says so in the
  release notes.
- **The refusal to write a newer format already protects you.** This is the one
  guarantee that holds today rather than at the freeze: PlainShelf will not
  write a `book.json`, source `meta.json`, or `trash.json` whose on-disk
  `schema_version` is higher than the running build understands
  (`bookpkg.Book.EnsureWritable`, `bookpkg.Source.EnsureWritable`, and `shelf`'s
  `trashMetaWritable`). Such an object stays readable on a best-effort basis,
  and every attempt to modify it fails with an explicit error instead of
  overwriting the file. So an older build cannot silently rewrite an object
  whose `schema_version` a newer build actually raised, because its guard
  refuses it (see [When PlainShelf refuses to
  write](data-format-versioning.md#when-plainshelf-refuses-to-write)). It does **not** cover a field a
  newer build added *without* raising the version: that object still reads as a
  version the older build accepts, so the guard does not fire. `book.json` and
  source `meta.json` carry such a field through; `trash.json` drops it on the
  older build's next write. See [Unknown fields](#unknown-fields).

Beyond that write refusal, treat the 0.x on-disk format as unstable: keep a
backup before each upgrade, and do not rely on the frozen commitments below.

## From PlainShelf 1.0.0-rc1 on

**These commitments take effect with the `1.0.0-rc1` tag** and hold for every
release after it — any further release candidate, the stable `1.0.0`, and the
rest of the 1.x line. From that tag on, for any shelf whose books are at
`book.json` schema v1, PlainShelf makes the commitments below.

### What the freeze covers

The files that hold the shelf's user data and settings:

- `books/**/book.json`
- `books/**/sources/{id}/meta.json`
- `trash/**/trash.json`
- `books/**/folder.json`
- `shelf.json`, the shelf's own settings

It covers the **on-disk format of those files** and nothing else. These
exclusions are deliberate:

- **The HTTP API and the user interface**, which may still change. The freeze is
  a promise about your files, not about the application around them.
  Unlike those files, a JSON request with a field the server does not know is
  refused with **400** and names the field, so a misspelled or newer field is
  never silently dropped.
- **The derived caches under `app/`:** `scan-cache.json`,
  `fingerprint-cache.json`, `page-hash-cache.json`, and
  `book-cache-{writer-id}.json`. Their
  `schema_version` is the opposite kind: no migration, discarded and rebuilt on
  any mismatch. Nothing of yours is lost when one is thrown away, so nothing
  about them is frozen. See [What is versioned today](data-format-versioning.md#what-is-versioned-today).
- **Per-device reading state**, which is not shelf data at all: the desktop and
  standalone reader's `reading_progress.json`, `read_history.json` and
  `reading_stats.json` in the app data directory, the
  browser's `localStorage`, and the Android client's app-private files.
  [Backup and restore](../backup-and-restore.md#reading-progress-history-and-time)
  says where each one lives.

Releases before the freeze are not covered either: data a 0.x release dropped
in a documented breaking change is not data the freeze undertakes to migrate.

### What backward compatible means

Every later change to those files is backward compatible, which here is a
narrow and checkable statement rather than a general intention:

- **A new field is always an optional addition.** It may be absent, and a build
  that does not know it still reads the file correctly. No existing field
  changes meaning or type, none is removed, and none becomes required.
  `book.json`'s [`nsfw`](data-format-versioning.md#bookjson-schema-v1) is the first field added under this
  rule: it is written only when `true`, so a shelf that marks nothing carries the
  same bytes it carried at the freeze, and a build predating it reads every other
  field exactly as before.
- **`schema_version` is not raised again.** Raising it is exactly what a
  breaking change would need, and there is no longer such a change to make, so
  `book.json` stays at schema v1, source `meta.json` at schema v1,
  `trash.json` at schema v2, and `folder.json` and `shelf.json` at schema v1 for
  the life of the promise. A build that meets a higher version on disk is meeting a file
  PlainShelf did not write.

Both halves point one way: a **newer build reads an older shelf**. That is the
direction the freeze protects, and it is not the same as making mixed-version
use safe — see
[Running two versions against one shelf](data-format-versioning.md#running-two-versions-against-one-shelf).

### Unknown fields

A field a build does not know may have been added by hand or by a newer build.
What happens to it when PlainShelf writes the file differs per file:

- **`book.json` keeps it.** Any change to the book (its metadata, its cover, its
  current source) writes every unknown top-level field back with its value
  unchanged, after the known fields. An older release therefore does not drop a
  field a newer one added. Unknown members inside a known field, such as an extra
  key in `series`, are not kept.
- **`folder.json` keeps it** too, and is described [on its
  own](data-format-versioning.md#folderjson-schema-v1).
- **`shelf.json` keeps it** when you save the skipped-directory list, both at the
  top level and inside `scan` and `content`. The list itself is replaced, so an
  extra key inside one of its entries is not kept.
- **Source `meta.json` keeps it** the same way, on any change to that source:
  editing its comment, replacing its content, or a background hash repair.
  [`split_config`](data-format-versioning.md#giving-a-legacy-source-chapters-again)
  is the worked example: a field PlainShelf itself once wrote, now kept but not
  read.
- **`trash.json` drops it** when it is written, which happens once, when the
  book is moved to the trash, and never by listing or restoring it. A key added
  to an existing record therefore survives until that book is trashed again.

Builds from before `book.json` and source `meta.json` kept unknown fields still
drop them, including `nsfw` and `series` where the build predates those. Marking
a whole folder in [`shelf.json`](data-model.md#shelfjson) avoids that for adult
content, because a book edit never writes that file.

PlainShelf keeps an unknown field without checking or showing it, and the HTTP
API does not return it. A later release may define a field with the same name, and
would then read yours as its own.

### What we promise

- A shelf whose books are at schema v1 stays readable by every later PlainShelf
  release, from `1.0.0-rc1` through the 1.x line. Read support for schema v1 is
  not removed.
- The schema version is not raised again. Only a change that an older build
  cannot read correctly would raise it (a field changing meaning or type, a
  field being removed, or a new field becoming required), and the freeze rules
  all three out. Additive changes never raised it in the first place.
- The settings in `shelf.json` keep their meaning: a list in `scan.ignored_dirs`
  still replaces the defaults, and `content.nsfw_folders` still marks each folder
  and everything below it. The built-in default list is not part of the format
  and may grow, which affects only a shelf without a list of its own.
- Upgrades are lazy and per-book. Opening a library never rewrites a book; a
  book is written in the new format only when you next change something about
  that book. Source `meta.json` is the one exception to the *upgrade* half: it
  is never raised as a side effect of an ordinary write. A legacy source keeps
  its unversioned metadata even when something else about it is written, because
  the write preserves the version it found rather than stamping the current one.
  A legacy source is therefore never upgraded in place; to get a schema v1
  source with chapters, convert it in the source editor. See [Giving a legacy
  source chapters again](data-format-versioning.md#giving-a-legacy-source-chapters-again).
- PlainShelf will never write a `book.json`, source `meta.json`, or `trash.json`
  whose on-disk `schema_version` is higher than the running build understands.
  Such data stays visible and readable on a best-effort basis, and every attempt
  to modify it fails with an explicit error rather than overwriting the file.
  For a trashed book that covers restoring, permanently deleting, and moving a
  book into the trash on top of such a record.
- The server is no longer the only thing that reads the format. The Android
  client reads a pCloud-held shelf directly, without a server in between. That
  reader is read-only, so it inherits the read half of these promises and never
  the write half: it cannot raise a version, cannot drop a field, and cannot
  rewrite a book it does not fully understand, because it does not write at all.

### What we do not promise

- **Top-level keys PlainShelf does not recognize are removed the next time it
  writes a `trash.json`**; see [Unknown fields](#unknown-fields) above. Unknown
  members inside a known field are removed from `book.json` too, so an older
  build can still lose values only a newer one knows about: run one version
  against a shelf, or upgrade both. A read-only reader, such as the Android client on a
  pCloud shelf, never rewrites a book and so loses nothing, but it can still be
  built against an older schema than the shelf and show stale or missing fields
  (see [What a version mismatch costs a remote
  shelf](exported-book-cache.md#what-a-version-mismatch-costs-a-remote-shelf)). [Hand-editing
  `book.json`](#hand-editing-bookjson) below says which edits do survive.
- Reading a book whose `schema_version` is higher than the build supports is
  best-effort. Fields may be missing or misinterpreted, and the displayed
  metadata may be wrong. It is shown so you can see the book exists, not so you
  can rely on it.
- There is no downgrade path. PlainShelf will not rewrite a schema v2 book back
  to schema v1.
  To go back to an older release, restore from a backup taken before the
  upgrade — see [Rolling back to an older
  release](../backup-and-restore.md#rolling-back-to-an-older-release).
- A `shelf.json` with a higher `schema_version` is not refused the way a
  `book.json` is. PlainShelf applies the settings it knows, and saving the
  skipped-directory list still writes the file, keeping its `schema_version`.
- Nothing outside the files listed in
  [What the freeze covers](#what-the-freeze-covers) is promised — not the caches
  under `app/`, and not per-device reading state. A file that gains user-data
  versioning later gets these promises from then on, not retroactively.
- Hand-edited `book.json` files are read on a best-effort basis. Malformed JSON,
  which includes a duplicated key and invalid UTF-8 as well as a missing brace,
  makes that book unopenable; the error names the file and the key at fault. See
  [How the file is parsed](#how-the-file-is-parsed).

## Hand-editing `book.json`

`book.json` is a plain file and nothing stops you from opening it in an editor.
Two things decide what happens to your edit: whether the file still parses, and
whether PlainShelf knows the field.

### How the file is parsed

PlainShelf reads its metadata files strictly, and says so rather than guessing:

- **Field names are matched exactly, including case.** `"Title"` is not
  `"title"` — it is a key PlainShelf does not know, so the title you typed is
  not read. The key stays in the file as an unknown field (see below). The same
  goes for `"Star"`, `"AUTHORS"`, and every other variant. There is no fuzzy
  matching and no auto-correction: check the spelling against the
  [schema table](data-format-versioning.md#bookjson-schema-v1).
- **A key written twice is refused.** `"title"` appearing two times does not
  quietly resolve to the last one; the file is rejected and the book will not
  open until you delete one of them.
- **Invalid UTF-8 is refused.** Save the file as UTF-8. An editor that wrote
  Big5 or Shift-JIS bytes into it makes the book unopenable.
- **Anything after the closing brace is refused.** A half-finished edit that
  leaves a second object, or stray text, behind is not read as the first object
  plus junk.

A file that fails any of these makes that one book unopenable. It does not stop
the rest of the shelf from loading: the other books list as usual, and the error
names the file and the key at fault (`books/Dune.bookpkg/book.json: duplicate
object member name "title"`) in the log, and in the message PlainShelf answers
with when you act on that book.

The same rules apply to a source's `meta.json`, to `trash.json`, and to
[`shelf.json`](folders.md) — except that a `shelf.json` PlainShelf cannot read
is reported and then ignored, leaving the built-in defaults in place, rather than
stopping anything. The caches under `app/` are the exception in the other
direction: they are rebuildable, so an unreadable one is silently discarded and
recomputed.

### What survives a write

**A top-level key outside the schema stays.** Add `"shelf_mark": "B-12"` next to
`"title"` and every later write to that book keeps it with the same value, moved
after the known fields. Whitespace and the order of the known fields are not
kept: PlainShelf writes the file in its own layout.

PlainShelf rereads the file just before writing it. If the file no longer parses,
or now carries a newer `schema_version`, the write is refused and the file is left
as it is.

These edits are safe:

- **Changing the value of any field in the [schema table](data-format-versioning.md#bookjson-schema-v1),
  within the type and range that table gives**: title, authors, tags,
  identifiers, language, comments, star, series, published date. A value that fits is
  read back exactly as written. A value that does not is worse than a typo,
  because PlainShelf validates on write rather than on read: `"star": 6`, a
  `language` that is not a BCP-47 tag, a blank key in `identifiers`, or a
  `series` with a blank name or a negative index all load
  fine, and then every later edit to that book is refused until you repair the
  file by hand. A `published_at` that is neither `YYYY-MM-DD` nor an RFC 3339
  timestamp is worse still: it fails at read time and makes the book unopenable,
  exactly like malformed JSON. `schema_version` is its own exception: it is
  managed by PlainShelf, and raising it locks you out of the book.
- **Renaming the `.bookpkg` directory, or moving it into another folder with a
  file manager.** Identity lives in the `id` field, not in the path — see
  [Book IDs](data-model.md#book-ids).
- **Deleting `CURRENT_SOURCE.txt`.** It is a hint that is never read back; see
  [Book folder](data-model.md#book-folder-bookpkg).

PlainShelf does not show an invented key anywhere, and a later release may give
that name a meaning. These places suit custom data better:

- **An external identifier belongs in `identifiers`.** Its keys are free-form,
  so `douban_id` goes there and survives every write. The book edit screen
  exposes it, so you do not have to hand-edit the file at all.
- **A series belongs in `series`.** Any other short note or grouping belongs in
  `comments` or `tags`.
- **Anything larger belongs in a file of your own.** PlainShelf neither reads nor
  deletes files it does not know about, so a `notes.md` you drop in the
  `.bookpkg` directory itself travels with the book, including into `trash/`.
  Keep it out of `sources/`, which is deleted along with its source, and give it
  a distinctive name — the book folder is also where PlainShelf writes. A file
  outside the shelf is the fully independent option.
- **Text that belongs to the book itself belongs in the source.** Content you
  edit in the source editor is stored verbatim.

If you do add a key of your own to `book.json`, a distinctive name such as
`x_shelf_mark` makes a clash with a later PlainShelf field unlikely. The prefix has
no special meaning: every unknown top-level key is kept the same way.
