# HTTP API behavior

What the book and source routes do beyond reading and writing the files in the
[data model](../concepts/data-model.md). The tests in `server/contract/` are the
specification, and the API may still change after the format freeze; this page
explains the behavior that is easy to miss.

Which requests need the token is in
[Exactly which requests need the token](../deployment-and-threat-model.md#exactly-which-requests-need-the-token).
A read-only server or shelf refuses every write below. Paths starting with `…` are
under `/api/shelves/{shelf_id}/books/{book_id}`.

## Editing book details

A book read through the API carries `revision`, a hash of its `book.json`
metadata as the server last read or wrote it. It is not stored on disk.

- A `PATCH` that sends `revision` back is refused with `409 BOOK_META_CONFLICT`,
  and `book.json` is left untouched, when the metadata has changed since.
- A `PATCH` without `revision` overwrites the fields it sends.
- A `PATCH` that also sets `folder` moves the book and writes its metadata as one
  step. When the write is refused, the book stays in its folder.
- `format` cannot be edited (`BOOK_FORMAT_READ_ONLY`) unless the current source is
  a legacy source, which has no `format` of its own.

## Editing the pages of a comic

`GET …/sources/{source_id}/pages` returns the page list of an
[`images` source](../concepts/data-model.md#image-sources), with missing and
unlisted images marked, so no client parses `source.txt` itself.

It also returns `md5_hash`, the hash of `source.txt` as it was read. Every edit to
the list sends that back, and is refused with `409 PAGE_LIST_CONFLICT` when the
file no longer matches, so a change by a sync tool or another window is never
overwritten.

| Route | Effect |
|---|---|
| `PUT …/sources/{source_id}/pages` with `{"pages": [...], "md5_hash": "..."}` | Replaces the list; reorders, appends unlisted images, drops missing pages |
| `POST …/sources/{source_id}/pages?position=N&md5_hash=...` with the image as the body | Stores one image under a random name and inserts it at index `N` |
| `DELETE …/sources/{source_id}/pages/{name}?md5_hash=...` | Removes the name from the list and deletes its image; also removes a missing page or deletes an unlisted image |
| `PUT …/sources/{source_id}/page-direction` with `{"page_direction": "rtl"}` | Rewrites `meta.json` only |

Each returns the new reading. An added image has the same size and pixel limits as
in a [CBZ import](../importing/cbz.md#limits). Only JPEG, PNG, GIF and WebP are
accepted, and the bytes are stored unchanged.

## Sources that hold an original file

`pdf`, `epub`, `cbz` and `file` sources keep a file as it was imported, so these
requests are refused:

| Request | Answer |
|---|---|
| Editing the content, or adding or deleting an asset | `409 FILE_SOURCE_READ_ONLY` |
| Creating one through `POST …/sources` | Refused; only an import creates them |
| `PUT …/sources/{source_id}/current` for an `epub` or `cbz` source | `409 ARCHIVE_NOT_CURRENT` |
| The same for a `file` source while the book has a readable source | `409 FILE_NOT_CURRENT` |

`GET …/content` of a book whose current source is a PDF returns the file as
`application/pdf` rather than `source.txt`, and so does the asset route. A `file`
source is always sent as an `application/octet-stream` attachment, whatever its
extension, so a browser never displays it.

### Converting an original again

`POST …/sources/{source_id}/derive` converts an `epub` or `cbz` source, or a
`file` source holding an FB2 file. It adds the result as a new source and answers
`201` with its metadata. Any other source is refused with
`400 NOT_ARCHIVE_SOURCE`.

The optional JSON body takes:

- `strategy`, in the shape of the EPUB import strategy. It applies to EPUB and FB2
  and falls back to the configured one.
- `set_current`, which makes the new source current.

## Downloading

**One source.** `GET …/sources/{source_id}/download` returns a source as one file,
named in `Content-Disposition`. The server picks the file type, so clients do not
branch on the format; see
[Downloading a book's files](../guide/library-and-reader.md#downloading-a-books-files).

**A whole book.** `GET …/package.zip` streams the `.bookpkg` folder as a zip,
leaving out only PlainShelf's own unfinished temporary files.

- A symbolic link is packed as what it points to. One that leads out of the book's
  folder, or back to a folder that holds it, is refused with
  `409 BOOK_LINK_NOT_INSIDE`.
- After the last file, the server lists the folder again and compares names, sizes
  and modification times with the first listing. If anything differs, it closes
  the connection without finishing the zip. An edit that keeps a file's size and
  falls within the storage's timestamp resolution is not noticed, and on pCloud
  neither is one that keeps the size and is newer than its cached listing.

For both, a failure after the response has started closes the connection, so a
cut-off file is not mistaken for a complete one.

**Illustrations in bulk.** A source's `assets.zip` packs its images into one
response, and takes an optional list of file names so that the client gets only
what the text references. The Android app uses it for offline downloads, because
one request per image is slow on a mobile connection. When the server is too old
to offer it, or the request fails, the app fetches each image on its own. Online
reading fetches images one by one as they are needed.

## Uploading an illustration

Uploading and deleting an illustration are ordinary writes. Deleting one leaves
the text alone: a link to a removed file renders as its alt text. The app has no
screen for either yet; the routes are there for a client to use.
