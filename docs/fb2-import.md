# FB2 import

PlainShelf imports `.fb2`, `.fb2.zip` and `.fbz` files. The text is converted and
stored as an ordinary Markdown or plain text source, which is what **Read** opens.
The imported file is kept beside it, unchanged, and can be downloaded at any time.

## What is kept

| From the FB2 | Where it lands |
|---|---|
| Section titles | H2 chapter headings; nested sections become chapters of their own |
| Paragraphs, poems, quotations, bold and italic | The text |
| Embedded illustrations | The source's `assets/` folder, linked from the text where they appeared |
| Notes | A last chapter |
| Title, authors, language, annotation, and series with a number | The book's details |
| Cover | The book's cover |

A title you give at import wins over the one in the file. The text encoding the
file declares, such as `windows-1251`, is followed.

Table layout, styles and links, including the jump from a note number to its
note, are not reproduced. Illustrations that are not JPEG, PNG, GIF or WebP, or
that exceed the [EPUB illustration limits](epub-import.md#illustrations), are
dropped and counted in the **Import note** on the book page.

## Choosing the layout

FB2 follows the [default EPUB layout](epub-import.md#setting-the-default), and
**Advanced** in the import dialog changes it for one batch. There are no comic
pages for FB2: when they are the default, FB2 is converted to Markdown. Plain text
has no chapter navigation, bold, italic or illustrations.

## When a file cannot be converted

A damaged file, or one that is too large once unpacked, is still imported, with
only the original. The import dialog names such files, and the **Import note** on
the book page gives the reason. The same happens to a zip that holds no FB2 file or
more than one.

## Converting a kept original

A book imported before PlainShelf could read FB2 has only its original. Open the
book's sources editor, select the original, and choose **Convert the original**.
The result is a new source, and by default the book reads it from then on. The
book's ID, details and cover are left as they are. Convert again the same way to
try another layout.

## Limits

- An imported file is capped at 512 MiB.
- The unpacked FB2 document is capped at 128 MiB, illustrations included.
