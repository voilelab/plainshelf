# PDF import

Choose **Import** in the library and select a `.pdf` file, or drop it onto the
import dialog. The desktop file picker also accepts PDF files.

PlainShelf stores the PDF as it is: the original bytes go into a new book's
`pdf` source, under `sources/{source-id}/assets/`, and `source.txt` names that
file. Nothing is converted, extracted or recognized, so there is no text to
search, count or compare. [PDF sources](concepts/data-model.md#pdf-sources)
describes the layout.

The title is the one entered in the import dialog, or the file name without
`.pdf`. No cover is generated; add one from the book page as for any other
book.

## Downloading and reading

The book page offers **Download PDF**, which saves the original file. The
desktop app asks where to save it.

PlainShelf has no PDF reader yet. Opening the reader for a PDF book shows that
the format can only be downloaded for now, with a link back to the book page.
The standalone reader app has no book page, so it shows the message alone.

The original file cannot be edited or replaced. The sources editor shows a PDF
source without an editor, and it cannot be converted to text.

## Limits

| Limit | Maximum |
|---|---:|
| HTTP upload request, including form fields | 512 MiB |

A file whose name ends in `.pdf` but whose content does not start with `%PDF-`
is refused, and no book is created. Encrypted PDFs are stored like any other;
PlainShelf does not open them.

The Android app does not download PDF books for offline reading yet.
