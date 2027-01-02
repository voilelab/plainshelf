# Library

Find books, look after their details and covers, and get their files back. Adding
books is in [Importing books](../importing/index.md), folders are in
[Folders](../concepts/folders.md), and reading is in [Reader](reader.md).

## Searching the library

The library's search box matches titles, authors, tags and comments. It ignores
case, accents and full-width or half-width forms, treats katakana as hiragana,
and matches Traditional Chinese, Simplified Chinese and Japanese shinjitai or
kyujitai forms of the same character, so `红楼梦` finds `紅樓夢`. Name separators
such as `·` and `・` match a space. It does not search book contents;
to do that, open the book and [search inside it](reader.md#searching-inside-a-book).

The list narrows shortly after you stop typing; Enter applies the search at
once. On the library page, `/` moves the cursor to the search box unless you are
already typing in a field or a dialog is open.

## Choosing a view

The view menu above the books switches between **List**, **Card**, **Title** and **Spine**.
The choice is saved on the device.

**Spine** stands the books on a shelf with their titles running down. A thicker spine
means a longer text. Comics, PDFs and other books without a character count share one
default thickness. A spine has the same color as the cover PlainShelf draws for a book
without one. Its height means nothing. Point at a spine to see the full title.

Under **All books**, the spines are sorted into one row per folder that holds books, in
the order of the sidebar, with **No folder** first. Select a row's title to collapse it,
or **Collapse all** for every row; this is remembered on the device for each shelf. A row
shows its first books and scrolls sideways. **See all** opens the folder's own page, with
the current search and filters. A folder's row, like its page, leaves out the books in its
subfolders, which have rows of their own.

## The book page

Select a book to open its page. It shows the book's details, your progress, and
the buttons for reading, editing and downloading it.

- **Progress** is this device's own. It is not stored in the shelf, so a phone
  opening a book you read halfway on a computer starts at 0%. See [Reading state is
  not part of the
  shelf](../concepts/architecture.md#reading-state-is-not-part-of-the-shelf). In the
  desktop app, progress from the standalone reader, and the order of the recently read
  list, update when you return to the window.
- **Chapters** of a Markdown book are listed under the reading buttons. Select one
  to start reading there. Plain text has no chapters, so there is no list.
- **Size** counts the version you read: its text and its images, but not other
  versions or the cover. A comic shows its number of pages instead of lines and
  characters. The row is hidden when the size cannot be measured.

### Choosing a cover

Besides uploading a picture, you can use a page of the book:

- **Comics:** **Cover options → Choose from pages** shows the pages to pick from.
- **PDFs:** **Cover options → Use first page** makes a JPEG of the first page.
- **While reading** either one, **Set as cover** uses the page on screen.

The cover is a copy, so editing or deleting the pages later does not change it. For
a comic, **Settings → Import & covers → Convert uploaded covers to JPG** applies to
it as it does to an uploaded cover.

## Series

Books that belong to a series show its name and number, such as `Saga #2`.
**Series** in the side menu lists every series.

- **Find books in a series:** open **Filter** in the library and use the **Series**
  field. Pick a name, or choose **Present** for books in any series. **Unset** lists
  the books that have none.
- **Change the order:** open the series and choose **Edit order**. Drag the books,
  use the arrow buttons, or press Alt+↑ and Alt+↓ on a row, then **Save order**.

Saving renumbers every book in the series, counting up by one from the lowest number
it had. A number between two books, such as 1.5, does not survive. **Edit order** is not offered on a read-only shelf or for a single book, and
is disabled for a series of more than 200 books.

What happens at the end of a book in a series is in
[Continuing a series](reader.md#continuing-a-series).

## Downloading a book's files

**Download** on the book page opens a list: the current version, the original
files kept at import, the other sources, then
[the whole book](#downloading-a-whole-book). The sources page has the same
button for the selected source, and it downloads the saved text, so save your
edits first. **Download** in a card's context menu saves the current version.

| Source format | File you get |
|---|---|
| Text | `.txt` |
| Markdown | `.md`, or a `.zip` with the text and its `assets/` folder when it has illustrations |
| Images | `.cbz` with the pages numbered in reading order; the images are not converted |
| PDF, EPUB, CBZ, or a file kept as `file` | The original file as it is in the shelf |

A page whose image is missing is left out of the `.cbz`, and its number is
skipped. The reading direction is not part of the file.

The file is named after the book's title. When another source of the book would
get the same name, the source that is not current has its ID added.

The desktop app asks where to save the file. On Android the button is called
**Export file**; see [Android app](android-app.md).

### Downloading a whole book

**Whole book (all files)** saves `<title>.bookpkg.zip`, which holds the book's
`.bookpkg` folder exactly as it is in the shelf: every source, the cover, and
the book's details. A read-only shelf offers it too. Use it to keep a copy of
one book or to move the book to another shelf; see
[Backing up a single book](../backup-and-restore.md#backing-up-a-single-book).

If the book changes while the zip is being made, the download fails instead of
saving a mix of old and new files. Download it again.

If you put a symbolic link in the book's folder, the zip holds a copy of what it
points to, as long as that is inside the same book. A link to anywhere else, such
as another book, makes the download fail, so the zip never holds other files of
yours and is never missing one without telling you.

## Keeping external images with a book

A Markdown file often links to images on other websites. The reader never
contacts those sites. An image on its own line shows a placeholder until you
store it in the book, and the placeholder's **Download external images** link
opens the page for that. You can also open **More → Edit content** on the book
detail page. When the source has `http` or `https` images, its toolbar shows an
**External images** button with their number.

1. The button lists the sites the images come from. Nothing is downloaded until
   you press **Download**. Those sites then see the IP address of the computer
   that runs PlainShelf.
2. When every image arrives, they are stored in the book right away. Otherwise
   the images that failed are listed with their address, chapter and reason, such
   as a page that no longer exists. For each one, or for all at once, choose
   **Keep link** (the default) or **Delete**. **Try again** downloads only the
   failed ones and keeps your choices for those that still fail.
3. **Apply** stores the downloaded images in the source's
   [`assets/` directory](../concepts/data-model.md#source-assets), points the text
   at them, and removes the images you chose to delete. An image used in several
   places is removed from all of them. The button says how many images it stores
   and deletes. Cancelling before this step changes nothing.

An image in the middle of a sentence moves to its own line when it is stored,
because the reader shows only those. Deleting an image leaves the text around it
as it was; a heading that was only an image keeps the image's description as its
title. A kept link still counts on the button, so you can try it again later.

JPG, PNG, WebP and GIF images up to 20 MB are supported. Images in code blocks,
tables, HTML `<img>` tags and reference-style links are left alone. The button
is disabled while the source has unsaved changes, and it does not appear on a
read-only shelf or in the browser demo.

PlainShelf connects to the sites directly and does not use a proxy from the
environment, and it refuses addresses on a private network. See [Requests to
other websites](../deployment-and-threat-model.md#requests-to-other-websites).

## Closing the desktop app with unsaved changes

If a source in the source editor, or the details on a book's page, still have
unsaved changes when you close the desktop window or quit the app, PlainShelf
asks first. **Keep editing** leaves the window and your changes as they are;
**Discard** closes the app without saving them. If the window has stopped
responding, the app closes after about five seconds without asking.
