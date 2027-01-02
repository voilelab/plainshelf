# PDF import

Choose **Import** in the library and select a `.pdf` file, or drop it onto the
import dialog. The desktop file picker also accepts PDF files.

PlainShelf stores the PDF as it is: the original bytes go into a new book's
`pdf` source, under `sources/{source-id}/assets/`, and `source.txt` names that
file. Nothing is converted, extracted or recognized, so there is no text to
search, count or compare. [PDF sources](../concepts/data-model.md#pdf-sources)
describes the layout.

The title is the one entered in the import dialog, or the file name without
`.pdf`. No cover is generated at import; use the first page or any other page as
one [afterwards](../guide/library.md#choosing-a-cover), or add one as for any other book.

## Downloading and reading

**Download** on the book page saves the original file (see
[Downloading a book's files](../guide/library.md#downloading-a-books-files)).

The desktop app can open PDFs in
[another program](../guide/reader.md#opening-a-file-in-another-program), and
the Android app in [another app](../guide/android-app.md#opening-a-file-in-another-app),
instead of the reader described here.

The reader shows a PDF one page at a time, or
[two pages](cbz.md#two-pages) side by side, and turns pages the way the
[comic reader](cbz.md#reading-comics) does: edge taps, arrow keys,
Page Up, Page Down and Space, swipes, the page slider, the page size menu, zoom, and
the controls that stay hidden until you click or tap the center all work the same. Pages
always turn left to right, because the shelf accepts `rtl` only on an images
source. Pages are drawn at the screen's pixel density, so text stays sharp on
phone screens.

Progress saves the zero-based page index on the current device. Completion is
the displayed page's number divided by the page count, so the last page is
100%. The book page's percentage uses the page count this device saw when it
last opened the PDF. If that count is missing, for example after the app's
storage was cleared, the book page shows 0%.

The whole file is downloaded before the first page appears, so a large PDF
takes a while to open. There is no text selection or search.

**Contents** in the reader's controls lists the bookmarks stored in the PDF, in
their own order and indented by level, and marks the one you are in. Choose one to
go to its page, then [return to the page you left](cbz.md#returning-from-a-jump).
A bookmark that points to a website, or to a page the file does not have, is shown
but cannot be chosen. The button reads **No contents** when the PDF has no
bookmarks; PlainShelf does not make a list of its own.

Scanned books often store their pages as JPEG 2000 or JBIG2 images. The reader draws them with the JavaScript decoders that ship with
pdf.js, served by PlainShelf itself from `pdfjs-{version}/` next to the app and
fetched only when a page contains such an image. It does not use the
WebAssembly builds of these decoders: the app's Content Security Policy does not
allow WebAssembly, and whether a PDF worker may compile it anyway has not been
verified in every browser and WebView PlainShelf runs in.

A damaged or password-protected PDF does not open. The reader says so and
offers **Download original**, which saves the file as the book page's button
does.

The original file cannot be edited or replaced in PlainShelf, but
[another program](../guide/reader.md#opening-a-file-in-another-program) the
desktop app opens it in can change it. The sources editor shows a PDF
source without an editor, and it cannot be converted to text.

## Limits

| Limit | Maximum |
|---|---:|
| HTTP upload request, including form fields | 512 MiB |

A file whose name ends in `.pdf` but whose content does not start with `%PDF-`
is refused, and no book is created. Encrypted PDFs are stored like any other;
PlainShelf does not open them.

The Android app can download a PDF book for offline reading, as it does other
books. The download stores the original file of the book's current source and
counts it in the book's size on the downloads page. It is fetched in one request
and held in memory while it is stored, so a large PDF needs the time and memory
to match. A download that fails partway leaves no half-downloaded book behind;
download it again to finish. In the Android app, every shelf except a local one
needs the download before you can read.
