# Data model

PlainShelf is **filesystem-first**: the shelf directory on disk is the source of
truth, and the server reads and writes it directly. There is no separate
database.

---

## Shelf layout

A typical shelf looks like this:

```text
{shelf}/
├─ shelf.json          (optional; this shelf's own settings)
├─ books/
│  ├─ {book1-folder}.bookpkg/
│  ├─ {folder1}/
│  │  ├─ folder.json   (optional; this folder's icon and other settings)
│  │  └─ {book2-folder}.bookpkg/
│  └─ {folder2}/
│     └─ {folder3}/
│        └─ {book3-folder}.bookpkg/
├─ trash/
│  └─ books/
│     └─ {book-id}.bookpkg/
│        └─ trash.json
└─ app/
   ├─ library.lock
   ├─ library-lock-holder.json
   ├─ book-cache-{writer-id}.json
   ├─ scan-cache.json
   ├─ fingerprint-cache.json
   ├─ page-hash-cache.json
   └─ tmp/
```

The three top-level directories are not the same kind of thing:

| Directory | Contents | Safe to delete? |
|---|---|---|
| `books/` | Your library. The source of truth. | No |
| `trash/` | Books you deleted, kept until you empty the trash. Your data too. | No — deleting it discards those books for good |
| `app/` | Runtime state the server rebuilds. | Yes |

`shelf.json` beside them is optional and holds settings that belong to this
shelf rather than to the program reading it — see [`shelf.json`](#shelfjson)
below. Deleting it is safe in the sense that nothing breaks: the shelf goes back
to the built-in defaults.

Before changing this layout (renaming, adding, or removing a top-level
directory, or changing how book folders are named or nested), read [Shelf layout
changes are not
versioned](data-format-versioning.md#shelf-layout-changes-are-not-versioned):
the shelf carries no top-level version marker, and that page gives the test for
what counts as a layout change and how one is expected to be detected.

### `books/`

Source of truth. This directory contains all user-owned data: book metadata,
text files, cover images, and other long-lived files. Books can be nested under
[folders](folders.md) by placing them inside sub-directories.

A book's folder is named after the title it was added with. A title with no
letters or digits, such as `!!!` or an emoji, gives `untitled.bookpkg`. A name
already taken in that folder gets a `-1`, `-2`, … suffix. A long title is cut so
that the whole name, suffix and `.bookpkg` included, fits in 255 bytes. The
title in `book.json` is never changed by this.

A folder directory may hold a `folder.json` with that folder's own settings,
such as its icon and optional `sort_key` for
[custom sibling order](folders.md#custom-sibling-order). It is user data like
`book.json` and moves with the folder. Display metadata is carried in the cached
and exported `folder_meta` map; directory location defines the hierarchy;
see [`folder.json` schema
v1](data-format-versioning.md#folderjson-schema-v1).

### `trash/`

Books you deleted. Trashing a book moves its whole `.bookpkg` directory here
unchanged and writes a `trash.json` beside its `book.json`; restoring moves it
back and removes that file. Nothing is deleted until you empty the trash or
delete a single book from it, so this is user data and **not** rebuildable
state — a backup that skips it loses whatever you had not yet emptied.

```text
trash/
└─ books/
   └─ {book-id}.bookpkg/
      ├─ trash.json
      └─ …the book's own files, untouched
```

The folder here is named after the book's ID rather than its title, so two
books with the same title cannot collide. `trash.json` records when the book
was deleted and where it came from:

| Field | Description |
|---|---|
| `schema_version` | On-disk format version of this file. Managed by PlainShelf; see [Data format versioning](data-format-versioning.md#trash-metadata-schema-v2) |
| `deleted_at` | When the book was moved to the trash |
| `original_path` | The path it was moved from, used to restore its folder name |
| `original_folder` | The [folder](folders.md) it lived in, recreated on restore |
| `delete_reason` | Why it was deleted; `user` for a deletion you asked for |

If the file is missing or unreadable the book still appears in the trash and can
still be restored — it lands at the top level of `books/` under the folder name
it has in the trash.

A `trash.json` written by a *newer* PlainShelf is the opposite case: the book is
still listed with everything the file says, but this build will not rewrite that
record, so restoring or permanently deleting it is refused. See
[Data format versioning](data-format-versioning.md#trash-metadata-schema-v2).

Restoring never overwrites: if something already occupies the original path, the
restored folder gets a `-1`, `-2`, … suffix. The book ID inside `book.json` is
unchanged either way, so reading progress and bookmarks survive the round trip.

### `trash/` was `.trash/` before

Older shelves keep the trash in a hidden `.trash/` directory. PlainShelf renames
it to `trash/` the next time it opens such a shelf; if both names exist, as when
an older build opens the shelf again after the rename, every book under
`.trash/books/` is moved into `trash/books/`, a book ID already taken there
getting a `-1` suffix, and the emptied `.trash/` is removed. Files you put under
`.trash/` yourself are moved along or, if they block the removal, left exactly
where they are; the migration deletes nothing.

That suffix is the one case where the trash holds two folders for the same book
ID. A book ID is never rewritten, because everything else, including your
reading progress, is keyed on it. So the trash screen cannot tell the two apart:
it lists both and restores or deletes the one without the suffix. Move the extra
folder back into `books/` with a file manager if you want it, or empty the
trash, which removes both.

The trash is now visible because it holds your data. A shelf you open in a file
manager should show every directory PlainShelf keeps, and the one directory that
is genuinely disposable, `app/`, is the one you would least mind seeing.

### `app/`

Runtime state used by the server: file lock, temporary files, and an exported
book listing. All of it is rebuildable and none of it is user data — the server
recreates it on the next startup.

`library.lock` is the lock a PlainShelf holds while it has the shelf open for
writing, and `library-lock-holder.json` records which host and process hold it,
so a second PlainShelf that is refused can say who has the shelf. Neither is
safe to delete while a PlainShelf has the shelf open. See [Lock errors or
hangs](../configuring-smb-shelf.md#lock-errors-or-hangs).

`book-cache-{writer-id}.json` is a copy of the shelf's book listing, kept so
that a client reading the shelf over a slow or request-metered connection, such
as the Android app opening a shelf from pCloud, does not have to walk it book by
book. Each installation writes its own file, named after an ID generated on
first start, so several machines sharing a shelf do not overwrite each other; a
file no installation has refreshed for 30 days is removed. Deleting them is
safe: they are rebuilt, and a client that finds none simply scans instead. See
[Shelf cache and disk I/O](exported-book-cache.md).

`scan-cache.json` records the modification time of each directory under `books/`
alongside the entries found there, so a scan can skip listing the folders that
have not changed since the last one. It is validated against the real
modification times every time it is used, so a stale or foreign copy costs a
slower scan and nothing else. Deleting it is safe; the next scan writes a new
one.

`fingerprint-cache.json` stores the content fingerprints behind the [Similar
Books](../guide/finding-similar-books.md) page, so that page does not have to re-read
every book each time you open it. Unlike the exported book cache there is one
shared file, not one per installation, because a fingerprint is a pure function
of a source's content, so every machine computes the same value and they merge
into the one file. It is the largest thing under `app/`, growing with your
library at roughly 1.5 KB per source, so on a big shelf it reaches a few
megabytes and you will notice it in a backup. Deleting it is safe: the next time
you build fingerprints, the ones that are gone are simply read and computed
again. It is also discarded and rebuilt whenever the similarity algorithm
changes. See [Similarity
fingerprints](similarity-fingerprints.md#fingerprint-cache).

`page-hash-cache.json` stores the MD5 of every comic page, so the [Duplicate
Content](../guide/finding-similar-books.md#duplicate-comics) page can compare comics
by their images without reading them. Like the fingerprint cache it is one
shared file keyed by book and source ID, and each page record keeps the image's
size and modification time, so the next hashing run reads only pages that
changed. Deleting it is safe: comics drop out of duplicate detection until you
hash their pages again. See [Page hash
cache](similarity-fingerprints.md#page-hash-cache).

Older shelves may still contain `app/stats/reading/{YYYY-MM}.json`. That is
reading-time history from before it moved onto each device; nothing reads it any
more and it can be deleted.

### `shelf.json`

This shelf's own settings. Optional: a shelf without one is read exactly as
PlainShelf has always read it, and PlainShelf creates the file only when you save
a list of skipped directories in **Settings**.

It sits at the shelf root rather than under `app/` because `app/` is disposable
and a setting that vanishes with the cache would be worse than no setting. It
travels with the shelf rather than with the server's configuration file so that
every reader of the same shelf (this server, the desktop app, the Android client
reading it from pCloud) applies the same rules.

```json
{
  "schema_version": 1,
  "scan": {
    "ignored_dirs": [
      { "name": "Thumbs" },
      { "name": "@Snapshot", "reason": "Synology snapshot directory" }
    ]
  },
  "content": {
    "nsfw_folders": [
      { "path": "Fiction/成人", "reason": "adult shelf" }
    ]
  }
}
```

| Field | Meaning |
|---|---|
| `schema_version` | Format version of this file. `1` is the only one this build writes about; a file declaring a higher one is still read, and the fields this build understands still apply |
| `scan.ignored_dirs` | The directories under `books/` this shelf skips, **replacing** the [defaults](folders.md#ignored-directories). Each entry is an object: `{"name": …}`, or `{"name": …, "reason": …}` to record why. A `name` is one directory name — not a path and not a pattern — matched without regard to case, and the reason is shown when a folder of that name is refused |
| `content.nsfw_folders` | The folders under `books/` this shelf marks as adult content, each marking itself and everything below it. Each entry is an object: `{"path": …}`, or `{"path": …, "reason": …}`. A `path` is a folder path under `books/` — `Fiction/成人` — matched without regard to case and without regard to leading, trailing or doubled `/`. There is no default list to replace: absent and empty both mean this shelf marks nothing. See [Marking a folder as adult content](folders.md#marking-a-folder-as-adult-content) |

Leaving `ignored_dirs` out is not the same as giving an empty list: without the
field the shelf skips the defaults, and with `"ignored_dirs": []` it skips
nothing but hidden directories, which are a rule rather than a name and are
never listed here.

The settings are read when the shelf is opened: edit the file by hand and
restart the server (or reopen the shelf in the desktop app) for the change to
take effect.

The one exception is `scan.ignored_dirs`, which the server can also write, from
[the settings page](folders.md#choosing-the-list-for-one-shelf) or through
`GET`/`PUT /api/shelves/{id}/ignored-dirs`. A write takes effect on the next
book or folder listing, with no restart. It refuses a shelf opened read-only,
a file that changed since it was read or that it cannot parse, and a list that
would take the file past the 1 MiB it reads, rather than write any of them. It
keeps every other key, including ones this build does not know and
`schema_version`, but it rewrites the file with keys in sorted order and its
own indentation. Until something writes the file, your formatting and key order
survive.

An entry that cannot name a directory or a folder is skipped rather than fatal:
one containing a `/` where a name is expected, one whose path names no folder at
all, or one written as a bare string rather than an object. The rest of the file
still applies. A file that cannot be read as a single JSON object at all, or one
larger than 1 MiB, leaves the defaults in place. A key this build does not know
is ignored, and the keys it does know still apply. The server log says what was
dropped and why, and warns when your list
leaves out a default such as `@eaDir`, because that is how a library grows a
duplicate folder tree.

### Per-device reading data

Saved reading progress, reading history, and reading time are client state, not
shelf or server state. They are kept independently on the device that recorded
them and are not synchronized between devices:

| Client | Saved reading progress |
|---|---|
| Web | Browser `localStorage`, key `plainshelf.readingProgress` |
| Desktop | `reading_progress.json` next to `shelves.json` in the app data directory |
| Standalone reader | The desktop's `reading_progress.json` (shared): under the real shelf key when the desktop launched it, under a synthetic `book` shelf key when opened directly |
| Android | `plainshelf-cache/reading-progress.json` in the app's private storage |

Read history and reading time sit beside progress on the web (`localStorage`)
and on the desktop and standalone reader (`read_history.json`,
`reading_stats.json`). On Android both are app-private files for every shelf.
See [Which backend a document actually
gets](architecture.md#which-backend-a-document-actually-gets).

For text sources, each position is a JavaScript UTF-16 character offset. For
`images` and `pdf` sources, the same per-device integer stores the zero-based
page index.
Opening one records page index 0 right away, so a comic or PDF left on its first
page counts as started, and one with no entry for its shelf counts as not started.
The web app's view of an original EPUB keeps its own position, an EPUB CFI, in
`localStorage` under a key per shelf, book and source that starts with
`epub-position:`. It never touches the saved reading progress above.
Moving or renaming a book does not lose its position because records use the
persistent book ID rather than a filesystem path.

For text, the dashboard estimates completion by dividing the UTF-16 offset by
the source's rune count. Supplementary characters occupy two UTF-16 units but one
rune, so this estimate can reach 100% before the end of the source.
For images, the reader and dashboard divide the displayed page number by the
parsed page count, including missing pages. The last page is 100%. Empty page
lists have 0% completion.
For PDF, the same division uses the page count the reader remembered on this
device. Without one, the dashboard shows no percentage and still counts the book
as in progress; it never downloads the file to count pages.

The standalone reader writes into the desktop app's `reading_progress.json` so a
book read there shows the same position in the desktop library. Launched from the
desktop app, it receives the book's real shelf ID and reads and writes that
shelf's entry directly. Opened on its own, it has no real shelf, so it stores
progress under a synthetic `book` shelf key, which the desktop app projects onto
the book's real shelf by stable book ID. Both writers stamp each entry with its
write time, and the newer entry wins per book; see
[Reading state is not part of the
shelf](architecture.md#reading-state-is-not-part-of-the-shelf).

---

## Book folder (`.bookpkg/`)

Each book is stored as a directory whose name ends with `.bookpkg`:

```text
{book-folder}.bookpkg/
├─ book.json
├─ CURRENT_SOURCE.txt
├─ cover.(jpg|png|webp|gif)
└─ sources/
   └─ {source-id}/
      ├─ source.txt
      ├─ meta.json
      └─ assets/
         └─ img-0001.png
```

| Path | Description |
|---|---|
| `book.json` | Book metadata (title, authors, tags, language, …). Also holds `current_source`, the authoritative pointer to the active source, and `schema_version`, the on-disk format version — see [Data format versioning](data-format-versioning.md). |
| `CURRENT_SOURCE.txt` | Human-readable hint, in English, that points to the active source. The server writes it whenever the current source changes and never parses it back — `current_source` in `book.json` is the source of truth — so deleting it is safe. Shelves written by older builds carry the same hint as `CURRENT_VERSION_LOCATION.txt`; the next write replaces it with `CURRENT_SOURCE.txt` rather than leaving both. |
| `cover.(jpg\|png\|webp\|gif)` | Optional cover image |
| `sources/{source-id}/source.txt` | The content and, for Markdown, its chapter structure; for an `images` source, the ordered page list |
| `sources/{source-id}/meta.json` | Source-level metadata, including `schema_version` and authoritative `format` for new sources. The folder name is the source's ID; when `id` in this file differs, as in a source folder copied by hand, it is ignored, and the next write to the file corrects it |
| `sources/{source-id}/assets/` | Optional illustrations this source's text references; for an `images` source, its pages |

A book read through the API carries `revision`, a hash of its `book.json`
metadata as the server last read or wrote it; it is not stored on disk. A `PATCH`
of the book that sends `revision` back is refused with `409 BOOK_META_CONFLICT`,
and `book.json` is left untouched, when the metadata has changed since. A `PATCH`
without `revision` overwrites the fields it sends unconditionally. A `PATCH` that
also sets `folder` moves the book and writes its metadata as one step: when the
write is refused, for a stale `revision` or an invalid value, the book stays in
its folder.

### Source format and chapters

For schema-versioned sources, `sources/{source-id}/meta.json` records `format`
as `txt`, `md`, `images` (see [Image sources](#image-sources)), `pdf` (see
[PDF sources](#pdf-sources)), `epub` or `cbz` (see [Original
archives](#original-archives)), or `file` (see [Other original
files](#other-original-files)).
`book.json.format` is only a compatibility mirror of the current source for
older clients. Switching the current source updates it; a metadata edit cannot,
and the API refuses one with `BOOK_FORMAT_READ_ONLY` unless the current source is
a legacy source, which has no `format` of its own. Readers resolve format in this
order:

1. current source `meta.json.format`;
2. legacy `book.json.format`;
3. `txt`.

Markdown chapter structure is part of `source.txt`: every ATX H2 line
(`## Title`) outside a fenced code block begins a chapter. The H2 stays in the
body and its text is the chapter title. Meaningful content before the first H2
is an opening section, named by its first H1 when present. H3 and lower
headings, `---`, and `***` never split chapters.

TXT sources are deliberately unstructured and always read as one section. To
add chapters, the source editor creates a new Markdown source and leaves the
TXT original intact. Converting Markdown to plain text likewise creates a new
source because heading hierarchy and chapter navigation are lost.

Sources made before source-level format metadata remain legacy sources. Their
stored `split_config` is no longer interpreted: such a source reads as
`book.json.format` says, which is one plain-text section unless the book is
Markdown. To give one chapters again, convert it in the source editor, which
writes a new schema v1 source and leaves the legacy original intact — see [Data
format
versioning](data-format-versioning.md#giving-a-legacy-source-chapters-again).

### Adding and removing sources

A book always has at least one source. Creating a book creates an empty one and
points `current_source` at it, and deleting a book's only source leaves an empty
plain-text source behind rather than a book with nothing to read. That
replacement is a new source with its own ID, so `book.json.format` follows it to
`txt` and it carries no assets.

Deleting the current source hands `current_source` over to the newest surviving
source that can be read, or to a [`file` source](#other-original-files) when
none can, before the folder is removed, so the pointer is never left naming
something that is gone. Deleting any other source does not touch `book.json` at
all.

The shelf is also edited by hand and by sync tools, so `current_source` can
still end up naming a source that no longer exists. Reads tolerate this: the
server serves the newest source the book does have and logs a warning. It does
**not** rewrite `book.json` — the filesystem stays the source of truth, and only
an explicit write may change it. A book with no source at all is reported as a
missing source, not a server error.

### Source statistics

`sources/{source-id}/meta.json` also records three values measured from
`source.txt`:

| Field | Meaning |
|---|---|
| `md5_hash` | MD5 of `source.txt` |
| `line_count` | Number of lines in `source.txt` |
| `char_count` | Number of characters (runes) of text; `0` for an `images`, `pdf`, `epub`, `cbz` or `file` source |

They are a record of the last measurement, not a description that is kept
true. PlainShelf measures and writes them whenever it writes the source itself:
creating or importing it, saving it in the source editor, editing a comic's
page list. Nothing else updates them. An edit made to `source.txt` outside
PlainShelf, by hand or by a sync tool, leaves all three describing the old
content, and a scan does not notice because it reads `meta.json` rather than
measuring the text.

Until the source is measured again, what reads these values reads the old
ones: the character count on the library and detail pages, the Duplicate
Content page's grouping of identical text, and the hash an offline copy
compares to decide whether the text changed. **Update content stats** on the
book's detail page measures the current source again and writes all three.
Building [fingerprints](similarity-fingerprints.md) corrects `md5_hash` alone
when it finds the stored value wrong.

Comic duplicate detection does not depend on them: it hashes the page list
itself each time.

### Source notes

`sources/{source-id}/meta.json` carries a `comment`: a short note written
automatically at the moments that produce a source — an [EPUB
import](../importing/epub.md#what-is-recorded) that could not carry every
illustration over, or a conversion in the source editor, which records what it
converted from and how. Nothing else writes it, and it is stored as written
rather than translated, so it reads in English whatever the interface language
is.

The book detail page shows the current source's note as **Import note**. It is a
record of how the source came to be rather than a field to fill in, so the only
edit offered is **Remove**, which clears the note and touches nothing else;
removal cannot be undone. A source with no note has no row.

### Source assets

Illustrations live in an `assets/` directory beside the text that references
them, so a Markdown image link in `source.txt` is an ordinary relative path:

```markdown
![A map of the province](assets/img-0001.png)
```

That path resolves the same way in the reader as it does in any editor you open
`source.txt` with. It also means a source owns its images: deleting a source
deletes its illustrations too, so nothing is left orphaned.

The directory is flat, and file names must be a plain `.jpg`, `.jpeg`, `.png`,
`.webp`, or `.gif`. Nothing records its contents, because the filesystem is the
list, so adding or removing an image is just adding or removing a file, and
`book.json` never changes because of it.

Files get here in several ways: [EPUB import](../importing/epub.md#illustrations)
writes the illustrations it kept, the source editor [downloads external
images](../guide/library-and-reader.md#keeping-external-images-with-a-book) when you
ask it to, the API stores and removes them, and you can drop your own images in
by hand.

The reader displays these images when the current source's effective format is
Markdown. A plain-text source has no image syntax, so its illustrations are
never shown.

Only a line that is nothing but an image becomes an illustration; an `![]()`
inside a sentence stays as text. The link target must be a single file directly
inside `assets/`. `data:` targets and paths that climb out of the directory are
left as text. An `http` or `https` image is never fetched, so a book's own text
cannot make the reader reach out to the network; the reader shows a placeholder
with its alt text instead, linking to where it can be
[downloaded into the book](../guide/library-and-reader.md#keeping-external-images-with-a-book).
An image that cannot be loaded is replaced by its alt text instead of leaving a
gap.

A file name containing spaces can be written plainly, in angle brackets, or
percent-encoded; all three name the same file:

```markdown
![](assets/A Map.png)
![](<assets/A Map.png>)
![](assets/A%20Map.png)
```

Downloading a book for offline reading on Android brings its illustrations
along: the download reads the text it just fetched and stores exactly the images
that text renders. It asks for them as one zip, a single request for the whole
source's figures rather than one per image, which is what a high-latency or
metered mobile connection actually pays for. It unpacks and stores each figure
as it goes so an image-heavy book never holds them all in memory at once. When
the server is too old to offer that bundle, or the bundled request fails, the
download falls back to fetching each image on its own. A book downloaded by a
build that stored no illustrations keeps working and shows alt text where its
pictures would be; downloading it again stores them.

The bundle is a read-only endpoint beside the per-image one — a source's
`assets.zip`, taking an optional list of file names so the client packs only
what its text references. Like every asset read it is a plain `GET`, gated only
when the server sets `protect_read`; online reading still fetches each
illustration lazily and is unchanged by it.

`GET …/sources/{source_id}/download` returns a source as one file to keep, with
its name in `Content-Disposition`. The server picks the file type, so clients do
not branch on the format; see
[Downloading a book's files](../guide/library-and-reader.md#downloading-a-books-files).
A failure after the response has started closes the connection, so a cut-off file
is not mistaken for a complete one.

`GET /api/shelves/{shelf_id}/books/{book_id}/package.zip` streams the whole
`.bookpkg` folder as a zip. It leaves out PlainShelf's own unfinished temporary
files and nothing else. A symbolic link is packed as what it points to; one that
leads out of the book's folder, or back to a folder that holds it, is refused
with `409 BOOK_LINK_NOT_INSIDE`. After the last file it lists the folder again and
compares names, sizes, and modification times with the first listing; if
anything differs, it closes the connection without finishing the zip, so the
file cannot be opened. An edit that keeps a file's size and falls within the
storage's timestamp resolution is not noticed, and on pCloud neither is an edit
that keeps the size and is newer than its cached listing.

Uploading and deleting an illustration are ordinary writes: they need the same
access a metadata edit does, and a read-only server refuses them. Deleting one
leaves the text alone — a link to a removed file renders as its alt text rather
than the prose being rewritten underneath you.

The app has no screen for uploading or deleting a single illustration yet; the
routes are there for a client to use.

### Image sources

A source whose `format` is `images` is a book of pages rather than text, such as
a comic. Its pages are ordinary [source assets](#source-assets), and
`source.txt` lists them in reading order, one file name per line:

```text
p-k2v9.jpg
p-7qxm.png
p-c4hd.webp
```

```text
sources/{source-id}/
├─ meta.json      format: "images", optional page_direction: "rtl" or "ttb"
├─ source.txt     the page list
└─ assets/
   ├─ p-k2v9.jpg
   ├─ p-7qxm.png
   └─ p-c4hd.webp
```

Order lives only in that list, never in the file names. PlainShelf names a page
it adds with a stable random name and keeps its original image type, so
reordering, inserting or deleting a page rewrites one small text file and adds
or removes at most one image. Nothing is renamed, which matters to a sync tool:
to most of them a rename is a delete plus a fresh upload.

Each line names a file directly inside `assets/`, with the same rules as any
other asset name. Blank lines and surrounding spaces are ignored, as are CRLF
line endings and a leading byte order mark, so the list survives an editor. A
write through PlainShelf is refused when a line could not name an asset. A list
edited by hand is still read: a line naming a file that is not there, or that
could not be an asset at all, reads as a missing page rather than failing the
book, and an image in `assets/` that the list does not name reads as unlisted.
The `GET …/sources/{source-id}/pages` route returns that reading, so no client
parses `source.txt` itself.

That reading carries `md5_hash`, the hash of `source.txt` as it was read. Every
edit to the list sends it back, and the server refuses the edit with `409
PAGE_LIST_CONFLICT` when `source.txt` no longer matches, so a sync tool's or
another window's change is never silently overwritten:

| Route | Effect |
|---|---|
| `PUT …/pages` with `{"pages": [...], "md5_hash": "..."}` | Replaces the list; reorders, appends unlisted images, drops missing pages |
| `POST …/pages?position=N&md5_hash=...` with the image as the body | Stores one image under a random name and inserts it at index `N` |
| `DELETE …/pages/{name}?md5_hash=...` | Removes the name from the list and deletes its image; also removes a missing page or deletes an unlisted image |
| `PUT …/page-direction` with `{"page_direction": "rtl"}` | Rewrites `meta.json` only |

Each returns the new reading. An added image has the same 20 MiB limit as any
asset upload and the 100-million-pixel limit of [CBZ import](../importing/cbz.md),
read from its header; only JPEG, PNG, GIF and WebP are accepted, and the bytes
are stored unchanged.

`page_direction` is how the pages read, one of three values:

| Value | Reading |
|---|---|
| `"ltr"` | left to right; never written, so absent means this |
| `"rtl"` | right to left, as in most manga |
| `"ttb"` | top to bottom, for vertical strip comics |

Only an `images` source may carry `"rtl"` or `"ttb"`. The reader shows a `"ttb"`
source as one [vertical strip](../importing/cbz.md#vertical-strips).

An `images` source has no text, so its `char_count` stays `0`, and fingerprints
and the Similar Books page leave it out. Duplicate detection does not compare
its `md5_hash` either, because two comics can share a page list without sharing
a single image; it compares the MD5 of each page image instead, from
`app/page-hash-cache.json`. `md5_hash` and `line_count` still
describe `source.txt`, the same as for any other source.

### PDF sources

A source whose `format` is `pdf` keeps an imported PDF as the original file.
`source.txt` holds one line, the file's name inside `assets/`:

```text
sources/{source-id}/
├─ meta.json      format: "pdf"
├─ source.txt     field-notes.pdf
└─ assets/
   └─ field-notes.pdf
```

PlainShelf stores the bytes that were imported, unchanged. Its name is the imported
file name when that is portable across file systems, otherwise `book.pdf`. A
`.pdf` asset is valid only in a `pdf` source; `epub` and `cbz` sources hold their
`.epub` and `.cbz` file the same way.

A program the desktop app
[opens the file in](../guide/library-and-reader.md#opening-a-file-in-another-program)
can change it afterwards. The reader and **Download** use the changed file, but
`md5_hash` covers only `source.txt`, so a book downloaded for offline reading is
not reported as out of date.

PlainShelf never rewrites the file or `source.txt` after import: editing the
content, uploading or deleting a `.pdf` asset, and creating a `pdf` source
through `POST …/sources` are refused, the first three with `409
FILE_SOURCE_READ_ONLY`. `GET …/books/{book-id}/content` returns the original
file as `application/pdf` rather than `source.txt`, and so does `GET
…/sources/{source-id}/assets/{name}`. The source has no text, so `char_count`
stays `0`, and fingerprints, Similar Books, duplicate detection and comic page
hashing all leave it out.

### Original archives

A source whose `format` is `epub` or `cbz` keeps an imported archive exactly as
it arrived, laid out like a [PDF source](#pdf-sources): `source.txt` names the
file and `assets/` holds it. Unlike a PDF, the archive is not what **Read** opens. The
book is read from a source made from it in the same import: the converted text
or pages for an EPUB, the `images` source for a CBZ:

```text
sources/
├─ 20260402-090000/      format: "cbz"
│  ├─ source.txt         Volume 1.cbz
│  └─ assets/
│     └─ Volume 1.cbz
└─ 20260402-090000-1/    format: "images", current
   ├─ source.txt         page list
   └─ assets/            pages
```

An archive source never becomes the current source. Making it current through
`PUT …/sources/{source-id}/current` is refused with `409 ARCHIVE_NOT_CURRENT`.
When `book.json` names no usable current source, the reader falls back to the
newest source that is not an archive, and deleting the current source hands over
to the newest such source the same way. Editing the content and changing its
assets are refused as for a PDF source, and so is creating one through `POST
…/sources`.

`POST …/sources/{source-id}/derive` converts an archive source again, or a
[`file` source](#other-original-files) holding an FB2 file, and adds the result
as a new source, answering `201` with its metadata. An optional JSON
body carries `strategy`, in the same shape as the EPUB import strategy (it
applies to an `epub` or FB2 source and falls back to the configured one), and
`set_current`, which makes the new source current. Any other source is refused
with `400 NOT_ARCHIVE_SOURCE`, and the request needs write access like every
other change.

### Other original files

A source whose `format` is `file` keeps an original of any file type, laid out
like a [PDF source](#pdf-sources):

```text
sources/{source-id}/
├─ meta.json      format: "file"
├─ source.txt     book.xyz
└─ assets/
   └─ book.xyz
```

The shelf does not check the extension, and the name may have none. It must
still be a single safe file name: a path separator, `..` or a leading dot is
refused. PlainShelf cannot read or convert the file, only keep it and give it
back. The exception is a name ending in `.fb2`, `.fb2.zip` or `.fbz`, which
`derive` can convert. Import creates such a source for an
[FB2 file](../importing/fb2.md), beside the converted text, and for a fixed list of
[ebook file types that are only kept](../importing/index.md#files-that-are-only-kept).

A `file` source can be the current source only in a book with no readable one,
meaning nothing but `file`, `epub` and `cbz` sources. The reader then says the
book can only be downloaded. Otherwise `PUT …/sources/{source-id}/current` is
refused with `409 FILE_NOT_CURRENT`. The rule is checked when the pointer
changes: adding a readable source to such a book leaves the `file` source current
until you switch.

When `book.json` names no usable current source, or the current one is deleted,
the newest readable source is used, then the newest `file` source. Deleting the
last readable source of a book with a `file` source therefore leaves no blank
text source behind.

Editing the content and adding or deleting any asset are refused with `409
FILE_SOURCE_READ_ONLY`, and creating one through `POST …/sources` is refused as
well. Every response carrying the file is an `application/octet-stream`
attachment, whatever the extension, so a browser never displays it. The source
has no text, so character counts, fingerprints, Similar Books and duplicate
detection leave it out.

### Book IDs

The book ID is generated once when the book is created and then persisted in
`book.json`; it is **not** recomputed from the folder name or the display title
afterwards. This means you can rename a book's title, or move the book to a
different folder, without breaking reading progress, bookmarks, or any external
references.

The ID is a version 4 UUID, such as `9b1deb4d-3b7d-4bad-9bdd-2b0d7b3dcb6d`. It
carries no information about the book: 122 bits of randomness is what keeps two
books apart, so a book you add on one machine cannot collide with one another
machine added to the same shared shelf, or one you copied in with a file
manager, even though neither side can see the other's book yet. PlainShelf still
checks the shelf and its trash for the drawn ID before using it, but that check
is insurance, not the guarantee.

Shelves written by earlier versions carry other forms: an 8-character hex ID,
some with a `-1`-style suffix, derived from the folder path and title at
creation time, or a 16-character word of `a`–`z` and `2`–`7`. Those are kept
exactly as they are — nothing is renumbered, and old and new IDs work side by
side in the same shelf. An ID that looks derived never was reproducible in
practice, because it was only ever computed once; the random form makes that
plain.

Copying or moving a book to a **different shelf** applies the same principle
from two directions. A **move** keeps the ID: it is the same book, now living on
another shelf, so reading progress and any external reference to it carry over
unbroken. The move publishes the book on the destination in full before removing
it from the source, so an interruption never loses it from both. At worst it
ends up copied to the destination and still recoverable in the source's trash.
Because the ID is preserved, a move onto a shelf that already holds a book with
that ID is refused rather than silently overwriting it. A **copy** does the
opposite: the copy is a new, independent book, so it is minted a fresh ID drawn
from the destination shelf and the original and the copy coexist, for the same
reason a copy made within one shelf gets a new ID.

---

## Backing up a shelf

Because it is all plain files, the shelf can be inspected with any file manager
or text editor and copied with `cp -a` or `rsync`. [Backup and
restore](../backup-and-restore.md) covers what a complete backup includes, and
why [Git is not an equivalent
option](../backup-and-restore.md#git-does-not-back-up-empty-folders).
