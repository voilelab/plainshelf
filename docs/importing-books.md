# Importing books

Choose **Import** in the library, or drop files onto the import dialog. The
dialog names the shelf the books go to and groups the files by format.

## What happens to each format

| Format | Files | What **Read** opens | Original file kept | Largest file |
|---|---|---|---|---|
| Text | `.txt` | The text, without chapters | No, the text is saved as UTF-8 | 100 MiB |
| Markdown | `.md` | The text, with a chapter for each H2 heading | No, the text is saved as UTF-8 | 100 MiB |
| [EPUB](epub-import.md) | `.epub` | A copy converted to Markdown, plain text or comic pages | Yes | 100 MiB |
| [FB2](fb2-import.md) | `.fb2`, `.fb2.zip`, `.fbz` | A copy converted to Markdown or plain text | Yes | 512 MiB |
| [CBZ](cbz-import.md) | `.cbz` | The comic's pages, unpacked but not converted | Yes | 512 MiB |
| [PDF](pdf-import.md) | `.pdf` | The PDF itself | Yes, it is what you read | 512 MiB |
| [Other ebook files](#files-that-are-only-kept) | `.mobi`, `.azw3`, `.cbr`, `.docx` and more | Nothing: download only | Yes | 512 MiB |

A text file in GB18030, Big5 or UTF-16 is converted to UTF-8; see
[Text encoding detection](known-issue.md#text-encoding-detection) for when the
encoding is guessed wrong. PlainShelf does not decrypt files with DRM.

The default layout for EPUB and FB2 is in **Settings → Import & covers**.
**Advanced** in the import dialog changes it for one batch; see
[Choosing the layout](epub-import.md#choosing-the-layout).

The formats of the files you get back are in
[Downloading a book's files](library-and-reader.md#downloading-a-books-files).

## Files that are only kept

PlainShelf also takes ebook files it cannot read, so you can organize them with
the rest of your books and get them back later:

| Kind | Extensions |
|---|---|
| Kindle | `.mobi`, `.prc`, `.azw`, `.azw3`, `.azw4`, `.kfx` |
| Kobo | `.kepub` (a `.kepub.epub` file is imported as an EPUB) |
| Comic archives | `.cbr`, `.cb7`, `.cbt` |
| Other | `.djvu`, `.docx` |

The import dialog marks these files before you import them. The file is stored
unchanged and its content is not checked. The title comes from the file name;
authors, series and a cover are not read from the file.

The book page offers **Download** instead of **Start reading**. It returns the
same file, named after the book's title.

## Files the picker shows but PlainShelf cannot import

The file picker also shows ordinary `.zip` files, because `.fb2.zip` ends the
same way. On Android it also shows files whose type Android does not know,
because `.azw3`, `.kfx`, `.fb2` and similar books are among them.

The dialog marks any file it cannot import as not supported, lists the supported
types, and skips it. The summary names the skipped files.

## Importing from the desktop app's file picker

The desktop app imports the files you pick at once, with the default layout. It
waits for you to choose **Import** when one of them is a file that is only kept
or is not supported.

On macOS you can select or drop several files at once, and switch to another app
while they import. When an import of two or more books, or an import of shelves
from another device's [LAN share](sharing-shelves.md), finishes while PlainShelf
is in the background, macOS shows a notification with how many were added and
how many failed; clicking it brings PlainShelf back. macOS asks for permission
the first time, and if you decline, imports carry on without notifications. Turn
them off under **Settings → Import & covers → Notify when an import finishes**.

## After the import

After a single readable book is imported, **Start reading** opens it, following
the same **Settings** choice of where the reader opens as the book page. If
supported files fail, **Retry unfinished files** imports only those again.

PlainShelf creates a `.bookpkg` directory in the shelf and assigns a stable book
ID. Renaming the title or moving the book between folders does not change that
ID. See [Data model](concepts/data-model.md) for the on-disk layout.
