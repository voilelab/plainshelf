# CBZ import

Choose **Import** in the library and select a `.cbz` file, or drop it onto the
import dialog. The desktop file picker also accepts CBZ files.

PlainShelf extracts the archive into an `images` source. It keeps each supported
image's original bytes and extension in `sources/{source-id}/assets/`, under a
random name. It does not convert images or create thumbnails.

The book also keeps the original CBZ, unchanged, in a second source whose format
is `cbz` (see [Original archives](../concepts/data-model.md#original-archives)). You
can [download it](../guide/library.md#downloading-a-books-files) unchanged. The
reader always reads the `images` source; the `cbz` source cannot be edited or
made current. Selecting it in the book's sources editor offers **Split the pages
again**, which unpacks the archive into a new `images` source, for example after
the pages of the first one were edited or deleted. A comic imported before this
keeps only its `images` source and reads the same as before.

## Pages and metadata

Pages follow the natural order of their full paths inside the ZIP. For example,
`chapter2/2.jpg` comes before `chapter2/10.jpg`, and `chapter2/10.jpg` comes
before `chapter10/1.jpg`. The ordered random asset names go into `source.txt`,
one per line. The first page is also copied as the book cover, unchanged.

Supported extensions are `.jpg`, `.jpeg`, `.png`, `.webp`, and `.gif`, ignoring
case. Other files, hidden files and directories, and `__MACOSX/` are skipped.
A supported image whose header cannot be decoded fails the entire import.

If the archive contains `ComicInfo.xml`, PlainShelf reads `Title` as the title
and `Writer` as the authors, separated by commas. A title entered in the import
dialog takes precedence over the metadata. Without a metadata title, the
filename without `.cbz` is the title. `Manga=YesAndRightToLeft` sets
`page_direction` to `rtl`; otherwise the source defaults to left to right.
`Series` and `Number` set the book's series; a blank series, or a number that
is missing, negative, or not a number, leaves the series unset.
Malformed ComicInfo XML fails the import.

## Reading comics

The web, desktop, standalone reader, and Android clients display one page at a
time unless you turn on [two pages](#two-pages) or the book is a
[vertical strip](#vertical-strips). Tap the left or right edge, use
the arrow keys, or swipe horizontally to turn pages. The bottom controls also let you
choose a page.

The page fills the window and the controls stay hidden. Click or tap the center of
the page to show or hide them; showing them does not resize or move the page. They
always show while a comic is loading or could not be opened. A reminder appears the
first time you open a comic.

On the Android app and narrow browser screens, turning a page with a tap or swipe
hides the controls again, while the page slider and the buttons keep them open. The
**?** button in the controls brings the reminder back. On a computer they stay until
you hide them. From the keyboard, Tab reaches a **Reading controls** button first;
Enter shows or hides the controls. Esc hides open controls, and with the controls
hidden it leaves the reader.

For left-to-right books, tap right, press Right Arrow, or swipe left for the
next page. For right-to-left books, tap left, press Left Arrow, or swipe right.
Page Down and Space go forward in either direction, and Page Up and Shift+Space go
back. When the page is taller than the window, these four keys scroll to its end
before they turn it; ↑ and ↓ only scroll.

The page size menu in the reader toolbar offers **Fit height** (the default,
which shows the whole page), **Fit width**, and **Original size**. The zoom
buttons scale any of them from 50% to 300%; `+` and `-` change the zoom and `0`
resets it to 100%. A page larger than the screen scrolls with the mouse wheel or
by dragging, and scrolling past its end does not turn the page. Each new page
starts at its top corner on the reading side. Horizontal swipes pan instead of
turning while the page is wider than the screen, and tapping or swiping does not
turn pages while the browser itself is pinch-zoomed; use the buttons or arrow
keys then. On a phone, tapping the center still shows the buttons. The size and
zoom are saved on the device for every comic, not in the shelf.

Turning one page slides the new page in from the reading side; jumping with the
page slider does not animate. **Settings → Reading → Page turns** turns the
animation off on that device, and it never plays while the system asks to reduce
motion.

The reader preloads two pages in each direction. Missing or unreadable images
show their page number, and you can continue reading.

Progress saves the zero-based page index on the current device. Completion is
based on the displayed page's number divided by the number of listed pages;
the final page is 100%, and missing pages still count.

On Android, download a book before going offline. Server connections download
listed images through asset bundles and cache the parsed page list. A failed
download of an available page does not mark the book as downloaded. pCloud
shelves remain read-only; their embedded Go backend downloads the whole book
package. Both paths preserve page order and reading direction offline.

### Returning from a jump

After you move with the page slider, the arrow buttons beside it, or Alt+← and
Alt+→, take you back to the page you left and forward again. One drag of the
slider counts as one jump, however many pages it passes. Turning pages is not
recorded, and the list of jumps is forgotten when you close the book. In a
[vertical strip](#vertical-strips) you return to the top of the page you left.

### Two pages

When the window is wider than it is tall, the reader toolbar offers **Two
pages**, which shows facing pages side by side. The earlier page is on the left
in a left-to-right book and on the right in a right-to-left book. Turning moves
to the next pair, and the page count shows a range such as `3–4 / 20`.

**First page alone**, on by default, gives the cover its own screen so the pages
after it pair up as they do in print. Turn it off when pairs come out one page
off. A last page without a partner is shown alone, and a missing page keeps its
half of the pair.

Both choices are saved on the device, not in the shelf. In a window that is
taller than it is wide the reader goes back to one page. Progress still saves
one page: the earlier page of the pair, or the last page once it is on screen.
Switching modes stays at that page. **Set as cover** uses the earlier page of
the pair, or the other one when the earlier page is missing.

A single image that already contains two facing pages is treated as one page
and is still paired; turn **Two pages** off to see it at full width.

### Vertical strips

A book whose **Reading direction** is top to bottom opens as one continuous
strip: every page has the same width, the pages touch, and you scroll down
through them. The strip fills a phone screen and is up to 800 pixels wide in a
larger window; the zoom buttons make it wider or narrower. The page size menu
and **Two pages** do not apply and are hidden.

The arrow keys → and ← and the **Prev** and **Next** buttons move almost one
screen, and Page Up, Page Down and Space scroll; **Home** and **End** go to the first
and last page. Click or tap anywhere on the page to show or hide the controls;
scrolling by touch hides them.

Only the pages on screen and two on either side are loaded. A page that has not
loaded yet holds its place with an estimated height, and a missing or unreadable
page keeps that height, so the pages after it stay where they are.

Progress saves the topmost page on screen, or the last page once its end is
visible. The book reopens at the top of that page. In a series, the card for the
next book follows the last page.

PlainShelf does not detect vertical strips when importing. Set the direction in
the sources editor, as described below.

## Editing pages

Open the book's sources editor and select an `images` source to see its pages
as a grid of thumbnails. Every change saves at once:

- Drag a page onto the left or right half of another page to place it before
  or after that page; a line marks where it lands. Each page's arrow buttons
  move it one place and appear when the pointer is over the page, it has
  keyboard focus, or it is selected (always, on a touch screen). Only
  `source.txt` is rewritten; no image is renamed.
- Choose **Add pages** to upload one or more images. They go after the selected
  page, or at the end when no page is selected, and each is stored under a new
  random name in its original format.
- Choose **×** on a page to delete it and its image file. A missing page shows
  as a placeholder and **×** only removes it from the list.
- Images in the source folder that the list does not name, such as files copied
  in by hand, appear under **Not in the page list**. Add one to the end of the
  list or delete it.
- **Reading direction** switches between left to right, right to left, and top
  to bottom, and rewrites only the source's `meta.json`. Top to bottom makes the
  book open as a [vertical strip](#vertical-strips).

If `source.txt` changed since the editor loaded it, for example through a sync
tool, the edit is refused and the editor asks you to reload the pages.

## Limits

| Limit | Maximum |
|---|---:|
| HTTP upload request, including form fields | 512 MiB |
| ZIP entries, including skipped entries and directories | 2,000 |
| Uncompressed size of any entry, including skipped files | 20 MiB |
| Total declared uncompressed size of all entries | 2 GiB |
| Pixels per image, checked from its header | 100 million |

An image added in the editor has the same 20 MiB and 100-million-pixel limits.

The importer rejects absolute paths, Windows drive paths, `..` path components,
and symbolic links. No archive entry is extracted to its original path.

If a limit, image check, or write fails, the import fails without publishing a
partial book. The import dialog says whether the file is damaged or over a limit,
and the server log identifies the failed check. Images are checked one at
a time in temporary storage before the book is published; temporary files are
removed on success or failure.

A large import needs free space in the system temporary directory of about
twice the archive's size; [Importing a large
book](../concepts/shelf-cache-and-io.md#importing-a-large-book) explains
the memory, disk and timeout behavior.

CBR, CB7 and CBT archives are
[only kept](index.md#files-that-are-only-kept), not unpacked. To read
one, extract it, pack the images into a ZIP file, change its extension to
`.cbz`, and import that.

An encrypted CBZ is not supported. A PDF is imported as its own file; see
[PDF import](pdf.md).
