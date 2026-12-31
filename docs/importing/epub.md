# EPUB import

PlainShelf can import EPUB files. The text is extracted and stored as an
ordinary book, exactly like a `.txt` or `.md` import, so every imported book
stays readable in a text editor. The original `.epub` is kept beside it,
unchanged. **Read** always opens the converted text; the web app can also show
the original's own layout.

![Swimlane diagram of the EPUB import pipeline: a client uploads an archive, the
server reads the import strategy, internal/epub parses and renders it to Markdown
or plain text, and only the final write step runs under the exclusive shelf lock,
producing a book package that holds the converted text and keeps the original
archive.](../assets/plainshelf-epub-import.svg)

Parsing and rendering happen **before** the shelf lock is taken. The exclusive
lock is held only for the write step, so converting a large EPUB does not block
readers for the length of the conversion.

## What is kept

| From the EPUB | Where it lands |
|---|---|
| Reading-order text | `sources/{source-id}/source.txt` |
| Table of contents chapter names | H2 chapter headings in the text |
| `dc:title` | Book title |
| `dc:creator` | Authors |
| `dc:language` | Language |
| `dc:description` | Book comments, and optionally the start of the text |
| `dc:identifier` | Identifiers, keyed by scheme (for example `isbn`) |
| `dc:date` | Published date |
| Series name and number | Series (see [Series](#series)) |
| Cover image | `cover.jpg` / `cover.png` / … in the book directory |
| The `.epub` file itself | An `epub` source beside the converted one (see [The original file](#the-original-file)) |
| Embedded illustrations | `sources/{source-id}/assets/`, linked from the text where they appeared |

The book's own `dc:title` is preferred over the uploaded filename. If you type a
title in the import dialog, that wins.

### Series

An EPUB 3 collection, `<meta property="belongs-to-collection" id="…">` with a
`group-position` refining it, sets the book's series name and number. A
collection whose `collection-type` is anything other than `series` is skipped.
Without one, calibre's `calibre:series` and `calibre:series_index` are used.
The series is left unset, and the import still succeeds, when the name is blank
or the number is missing, negative, or not a number. You can change it later in
the book's details.

### Illustrations

Illustrations are stored beside the converted text as `img-0001.png`,
`img-0002.jpg` and so on, and the text links to each one where it appeared:

```markdown
![A map of the province](assets/img-0001.png)
```

They are kept for the Markdown layout only. Plain text has no image syntax, so
that layout drops them. An image used in several chapters is stored once.

Not every illustration can be kept. These are dropped, and counted:

- formats the shelf does not serve — anything that is not `.jpg`, `.jpeg`,
  `.png`, `.webp`, or `.gif`, **including SVG**;
- images drawn inside an `<svg>` canvas, which has no position in flattened text;
- an image over 8 MB, or artwork past 64 MB for the whole book.

To turn this off, set `keep_images` to `false` in the EPUB import strategy — in
the config file, or through `POST /api/setting/epub_import_strategy`. It is on
by default for the Markdown layout, and there is no control for it in the
import dialog yet.

## What is dropped

- **Illustrations the shelf cannot store**, listed under
  [Illustrations](#illustrations) above. The import counts them and records the
  total on the imported source, so the loss stays visible after the fact — see
  [What is recorded](#what-is-recorded) below.
- **Ruby annotations** (`<rt>`/`<rp>`). The base text is kept; furigana is
  removed so it does not interleave into Japanese prose.
- **Links, footnotes, and page structure.**
- **Inline emphasis**, when the output is plain text. The Markdown layout keeps
  bold and italic.

## The original file

The imported `.epub` is stored byte for byte in its own source, whose format is
`epub` (see [Original archives](../concepts/data-model.md#original-archives)). The
converted text, plain text or comic pages are a second source, and that one is
the book's current source. The `epub` source cannot be edited in PlainShelf or made current,
because reading, search and progress all work on the converted source.

You can [download it](../guide/library-and-reader.md#downloading-a-books-files) unchanged
at any time. In the desktop app, **Open original EPUB** on the book page
[opens it](../guide/library-and-reader.md#opening-a-file-in-another-program) in your
computer's EPUB program, with the publisher's layout. On a shelf you can change,
edits saved there change this file. The Android app has the same button and
[opens a read-only copy](../guide/android-app.md#opening-a-file-in-another-app).

In a web browser, **View original EPUB** on the book page
[shows it with its own layout](../guide/library-and-reader.md#viewing-an-original-epub-in-the-browser).

To convert the kept original again, to pick up improvements to the converter
or to try another layout, open the book's sources editor and select the `epub`
source. Choose Markdown, plain text or comic pages, and **Convert the
original**. The result is a new source beside the existing ones, nothing is
overwritten, and by default the book reads the new source from then on. The
book's title, metadata and cover are left as they are.

Deleting the `epub` source asks for confirmation first, because the book can no
longer be converted from it afterwards. A book imported before the original was
kept has only its converted source and cannot be converted again.

## What is recorded

An EPUB whose illustrations could not all be stored gets a note on the source
the import created, in `sources/{source-id}/meta.json`:

```json
{
  "comment": "Converted from EPUB. 2 embedded images were dropped."
}
```

The book detail view shows it as **Import note**. Books that lost nothing get
no note at all, so the row only appears when there is something to report.

The note is not exclusive to imports and is never typed by hand — see [Source
notes](../concepts/data-model.md#source-notes) for what else writes one and how to
remove it.

Neither the cover nor a stored illustration is counted: both are kept rather
than lost. Images referenced more than once count once, so the number reflects
distinct artwork rather than the number of tags removed. Re-importing the same
file rewrites the note.

## Choosing the layout

An EPUB is converted with the default layout from **Settings → Import &
covers** without asking. The import dialog groups the selected files by format
and shows the layout each EPUB will get; **Advanced** under the list changes it
for that batch. The layout decides both how the content is written and the
format the book is stored as.

### Markdown (default)

```markdown
# Book Title

The book description.

## Setting Out

The first chapter.
```

Stored as a source with format `md`, so the reader renders it as Markdown.
Every H2 is the chapter structure itself; no regex, line number, or separate
chapter file is generated. An EPUB chapter without a title gets a stable
`## Part N` heading.

### Plain text

```text
Book Title

Setting Out

The first chapter.
```

Stored as an unstructured source with format `txt`. Bare title lines remain in
the text, but the reader deliberately treats the whole source as one section:
there is no chapter navigation and Markdown illustrations are not kept.

If the chapter list matters to you, use the Markdown layout.

The layout decides the text itself, not just how it is read. After a plain-text
import, use the source editor to create a chapterized Markdown source; the
original TXT source stays intact.

### Comic pages (images)

For an EPUB made of page images, such as a comic that calibre converted from a
CBZ. Each page image becomes a page of an `images` source, the same layout a
[CBZ import](cbz.md) produces, and the book opens in the comic reader.

- Pages follow the reading order. Every image a page document shows becomes a
  page, and an image shown twice is kept once.
- Cover pages are skipped: the page the `<guide>` marks as the cover, and a
  calibre title page (`<meta name="calibre:cover" content="true">`), which
  repeats the first page. A book made only of cover pages keeps them. The first
  remaining page becomes the book cover.
- `page-progression-direction="rtl"` on the spine sets right-to-left reading.
- Title, authors, language, description, identifiers, published date, and
  series are read as for the other layouts. Nothing is written into the text.
- Page images keep their original bytes and extension. They are checked with
  the [CBZ limits](cbz.md#limits): 20 MiB and 100 million pixels per
  image, and at most 2,000 pages.

The import fails, and creates no book, when any page document cannot be read
or contains text, a page image is missing or is not `.jpg`, `.jpeg`, `.png`, `.webp`, or `.gif`, or
no page has an image. The import dialog says what to do next, and the server log
names the page. Import a book with text as Markdown instead.

This layout can also be the default. An EPUB without page images is then
converted to Markdown instead of failing, so a batch of novels and comics
imports in one go. A layout picked under **Advanced** in the dialog is
followed as given: an EPUB with text fails there as described above.

### Description in the text

The book description is always saved to the book's metadata. This option
additionally writes it at the start of the text, before the first chapter.

## Setting the default

Import options chosen under **Advanced** in the dialog apply to that batch
only. To change the default, open **Settings → Import & covers**, which lists
what every format keeps and offers the EPUB layout as the one choice.

The desktop app's file picker imports the chosen files immediately, EPUBs
included, with the default layout.

The default can be seeded from the server config file:

```yaml
epub_import_strategy:
  preset: markdown        # or: plain, images
  include_description: true
```

The same default applies to [FB2 files](fb2.md), which use Markdown when it
is `images`.

A value saved from the settings page takes precedence over the config file.
Deleting the saved value reverts to the config file, and then to the built-in
default (`markdown`, description included).

## Limits

- An EPUB file is capped at 100 MiB. Other formats have
  [their own limits](index.md#what-happens-to-each-format).
- A single document inside the archive is capped at 32 MB, and the whole book's
  extracted text at 256 MB.
- DRM-protected EPUB files are not supported and are not decrypted.
