# EPUB import

When you import an EPUB, PlainShelf converts it to text that you can read in
PlainShelf or in any text editor. It also keeps the original `.epub`, unchanged.

- **Read** opens the converted copy, with its chapters, illustrations and cover.
- The [original file](#the-original-file) is there to download, to open in an EPUB
  program, or to convert again later.
- A comic that comes as an EPUB can become [comic pages](#comic-pages) instead of
  text.

You do not have to choose anything: an EPUB becomes Markdown unless you change
the layout.

## Choosing the layout

| Layout | Use it for | Chapters | Illustrations | Bold and italic |
|---|---|---|---|---|
| **Markdown** (default) | Almost every book | Yes | Yes | Yes |
| **Plain text** | Text with no markup at all | No, the book is one long section | No | No |
| **Comic pages** | An EPUB made of page images | No, it has pages | Each image is a page | Does not apply |

To use another layout for one batch, open **Advanced** under the file list in the
import dialog. To change it for every import, see
[Setting the default](#setting-the-default).

The layout decides what the text contains, not only how it looks. To change it
after the import, [convert the original again](#converting-the-original-again).

### Markdown

Each chapter starts with an H2 heading, which is also how the reader finds its
chapters. A chapter without a title is called `Part N`.

```markdown
# Book Title

The book description.

## Setting Out

The first chapter.
```

### Plain text

Chapter titles stay in the text as ordinary lines:

```text
Book Title

Setting Out

The first chapter.
```

### Comic pages

Choose this for an EPUB made of page images, such as a comic that calibre
converted from a CBZ. The book opens in the comic reader, as a
[CBZ import](cbz.md) does.

- Pages follow the book's reading order, and right-to-left books read right to
  left. An image shown twice is kept once.
- Cover pages are skipped, because they repeat the first page. The first page that
  remains becomes the book cover. A book made only of cover pages keeps them.
- The images are not converted. The size limits for each image are those of a
  [CBZ import](cbz.md#limits), and a book can have up to 2,000 pages.

The import fails, and creates no book, when a page contains text or cannot be
read, when a page image is missing or is not JPEG, PNG, WebP or GIF, or when no
page has an image. The import dialog says what to do next, and the server log
names the page. Import a book with text as Markdown instead.

As the default layout, comic pages are more forgiving: an EPUB without page images
becomes Markdown instead of failing, so you can import novels and comics in one
batch.

### Description in the text

The book's description is always saved in its details. **Description in the text**
also writes it at the start of the text, before the first chapter.

## Setting the default

Open **Settings → Import & covers** to change the layout used when you do not pick
one. The desktop app's file picker always uses it, because it imports the files
you choose at once. [FB2 files](fb2.md) use it too, with Markdown in place of comic
pages.

On a server, the config file can set the starting value:

```yaml
app_conf:
  epub_import_strategy:
    preset: markdown        # or: plain, images
    include_description: true
```

A value saved in Settings wins over the config file. Deleting the saved value goes
back to the config file, and then to the built-in default: Markdown, with the
description. See the
[Configuration reference](../reference/configuration.md#app_confepub_import_strategy)
for every key.

## The original file

The `.epub` you imported is kept exactly as it was. What you can do with it
depends on where you use PlainShelf:

| Where | What the book page offers |
|---|---|
| Everywhere | [Download it](../guide/library.md#downloading-a-books-files) |
| Web browser | **View original EPUB** [shows it with the publisher's layout](../guide/reader.md#viewing-an-original-epub) |
| Desktop app | **Open original EPUB** [opens it in your EPUB program](../guide/reader.md#opening-a-file-in-another-program). On a shelf you can change, edits saved there change this file. A setting [shows it in the app](../guide/reader.md#viewing-an-original-epub) instead |
| Android app | **Open original EPUB** [opens a read-only copy](../guide/android-app.md#opening-a-file-in-another-app) |

**Read**, search and reading progress always use the converted copy. PlainShelf
cannot edit the original or make it the version you read.

### Converting the original again

Convert the original again to try another layout, or to benefit from a newer
PlainShelf's converter:

1. Open the book's sources editor and select the `epub` source.
2. Choose Markdown, plain text or comic pages.
3. Choose **Convert the original**.

The result is added beside the versions the book already has. Nothing is
overwritten, and by default the book opens the new version from then on. Its
title, details and cover stay as they are.

If you delete the `epub` source, the book can no longer be converted from it, so
PlainShelf asks first. A book imported before PlainShelf kept originals has none to
convert.

## What is kept

| From the EPUB | In PlainShelf |
|---|---|
| The text, in reading order | The text |
| Chapter names in the table of contents | Chapter headings |
| Title, authors, language, published date | The book's details |
| Description | The book's comments, and optionally the start of the text |
| Identifiers such as the ISBN | The book's identifiers |
| Series name and number | The book's [series](#series) |
| Cover | The book's cover |
| Illustrations | Shown where they appeared, in the [Markdown layout](#illustrations) |

The title in the EPUB is used rather than the file name. A title you type in the
import dialog wins over both.

### Series

The series comes from the EPUB 3 collection or, without one, from calibre's own
fields. The series is left empty when the name is blank, or the number is missing,
negative or not a number. You can set it later in the book's details.

### Illustrations

The Markdown layout keeps illustrations. Plain text has no way to show them.
These cannot be kept:

- SVG, and any other format that is not JPEG, PNG, WebP or GIF;
- an image drawn inside an SVG, which has no place in the text;
- an image over 8 MB, or anything past 64 MB of images in one book.

To leave out illustrations altogether, set
[`keep_images`](../reference/configuration.md#app_confepub_import_strategy) to
`false` in the config file or through `POST /api/setting/epub_import_strategy`. The
app has no control for it yet.

## What is dropped

- Illustrations that cannot be kept, as listed above.
- Furigana and other ruby text. The base text is kept, and the reading is removed
  so that it does not end up in the middle of a sentence.
- Links, footnotes and page layout.
- Bold and italic, in the plain text layout.

All of it is still in the original file.

### The import note

When illustrations could not be kept, the book page shows an **Import note**, such
as "Converted from EPUB. 2 embedded images were dropped." The number counts
different images, so one used in several places counts once. A book that lost
none has no note. See
[Source notes](../concepts/data-model.md#source-notes) for what else writes one
and how to remove it.

## Limits

- An EPUB file can be up to 100 MiB. Other formats have
  [their own limits](index.md#what-happens-to-each-format).
- One document inside the EPUB can be up to 32 MB, and the whole book's text up to
  256 MB.
- An EPUB with DRM cannot be converted. PlainShelf does not decrypt it.

## Technical details

You do not need this section to import a book.

- **Files:** the converted text is `source.txt` in its own source folder, with
  format `md`, `txt` or `images`. Illustrations are in its `assets/` folder, named
  `img-0001.png` and so on, and an image used in several chapters is stored once.
  The original is a second source with format `epub`. See
  [Original archives](../concepts/data-model.md#original-archives).
- **Details:** they are read from `dc:title`, `dc:creator`, `dc:language`,
  `dc:description`, `dc:identifier` (keyed by scheme, for example `isbn`) and
  `dc:date`.
- **Series:** `<meta property="belongs-to-collection">` with a `group-position`
  that refines it. A collection whose `collection-type` is not `series` is
  skipped. The fallback is `calibre:series` and `calibre:series_index`.
- **Comic pages:** a cover page is the one the `<guide>` marks as the cover, or a
  calibre title page (`<meta name="calibre:cover" content="true">`).
  `page-progression-direction="rtl"` on the spine sets right-to-left reading.
- **Conversion and the shelf lock:** see
  [How an EPUB import uses the lock](../concepts/shelf-cache-and-io.md#how-an-epub-import-uses-the-lock).
