# Library and reader

What the library, the book detail page and the reader do once books are on a
shelf. Importing a first book is in [Getting started](getting-started.md#3-add-a-book).

## Searching the library

The library's search box matches titles, authors, tags and comments. It ignores
case, accents and full-width or half-width forms, treats katakana as hiragana,
and matches Traditional Chinese, Simplified Chinese and Japanese shinjitai or
kyujitai forms of the same character, so `红楼梦` finds `紅樓夢`. Name separators
such as `·` and `・` match a space. It does not search book contents;
to do that, open the book and [search inside it](#searching-inside-a-book).

The list narrows shortly after you stop typing; Enter applies the search at
once. On the library page, `/` moves the cursor to the search box unless you are
already typing in a field or a dialog is open.

## The book detail page

Selecting a book in the library opens its detail page. From inside the reader,
the **Book details** button in the reader's controls opens it too, and going
back returns to the reader. The standalone `.bookpkg` reader has no detail page,
so the button is absent there.

The book detail page shows the current source's size, including `source.txt`
and all files in its `assets/` directory. Other sources, metadata and the cover
are excluded. Images sources show their listed page count instead of line and
character counts. Size is measured when opening the detail page, including on
read-only shelves; if it cannot be measured, the size row is hidden.

A Markdown book's detail page also lists, right under the reading buttons, the
chapters its source splits into, the same H2 headings the reader navigates by.
Selecting one opens the reader at that chapter instead of your last position.
Plain text has no chapters, so the list is absent there.

The reading progress on the detail page is this device's own. A note under the
progress bar says so: progress is not stored in the shelf, so a phone opening a
book read halfway on a computer starts at 0%. See [Reading state is not part of
the shelf](concepts/architecture.md#reading-state-is-not-part-of-the-shelf).

Returning to the desktop window after reading in the standalone reader updates
the progress on the detail page and the order of the recently read list.

When the current source is an images source, **Cover options → Choose from
pages** shows its pages and makes the one you pick the book cover. The comic
reader's **Set as cover** button does the same for the page on screen. The page
image is copied into the book's cover file, so later edits to the pages, or
deleting the source, leave the cover as it is. **Settings → Import & covers →
Convert uploaded covers to JPG** applies here as it does to an uploaded cover.

When the current source is a PDF, **Cover options → Use first page** draws its
first page as a JPEG and makes that the cover, and **Set as cover** in the reader
does so for the page on screen.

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
[Backing up a single book](backup-and-restore.md#backing-up-a-single-book).

If the book changes while the zip is being made, the download fails instead of
saving a mix of old and new files. Download it again.

If you put a symbolic link in the book's folder, the zip holds a copy of what it
points to, as long as that is inside the same book. A link to anywhere else, such
as another book, makes the download fail, so the zip never holds other files of
yours and is never missing one without telling you.

## Viewing an original EPUB in the browser

In a web browser, a book with a kept EPUB original has **View original EPUB** on
its page. It shows the publisher's layout, fonts and pictures, including
vertical and right-to-left books. **Read** still opens the converted text.

Turn pages with **Prev** and **Next** or the arrow keys, and jump with
**Contents** or the links inside the book. The view reopens where you left it on
this browser. That position is separate from the book's reading progress, which
it does not change, and it adds nothing to read history or reading time.

The layout is not guaranteed to match an EPUB program, so **Download original**
is always there. In particular:

- Scripts in the book do not run, and nothing is loaded from other websites.
  Links to websites do nothing.
- In some versions of Safari and other WebKit browsers, links inside the book do
  nothing. Use **Contents** instead. The arrow keys may not work there after you
  click the page; the buttons always do.
- Annotations, search and read-along audio are not available.

The desktop and Android apps open the original [in another
program](#opening-a-file-in-another-program) instead. The browser demo does not
have this view.

## Opening a file in another program

The desktop app can open an EPUB or PDF in the program your computer uses for
that kind of file. A book with a kept EPUB original has **Open original EPUB**
on its page; **Read** still opens the converted text. For PDFs, choose
**Settings → Reading → How to open PDFs → Default program**, and **Read** opens
them there instead of in the built-in reader, which stays the default. The
choice is saved on the device.

The Android app has the same button and setting, but always opens a read-only
copy; see [Android app](android-app.md#opening-a-file-in-another-app). The rest
of this section is about the desktop app.

What the program opens depends on the shelf:

- **A shelf on this computer or a network folder that you can change:** the file
  in the shelf itself. Changes you save there change the book's original file,
  and PlainShelf keeps no earlier version, so back up a file you want to keep.
- **A read-only shelf, or one read from WebDAV or another PlainShelf:** a
  read-only copy. Changes do not reach the shelf.

An EPUB you edited this way does not change what **Read** shows until you
[convert the original again](epub-import.md#the-original-file). A program that
imports files into its own library, as Apple Books does with an EPUB, edits its
own copy rather than the file in the shelf. Reading progress in another program
is not recorded in PlainShelf.

Copies are kept in `PlainShelf/opened` in your user cache folder
(`~/Library/Caches` on macOS). When the app starts, it deletes those that have
not changed for a week.

If no program can open the file, or it does not start, the app says so and
offers **Download instead**.

## Continuing a series

When a book belongs to a series, the end of its last chapter shows the book's
place in the series and the next book by series number. **Continue reading**
marks the current book as read to 100% and opens the next one in its place, so
back leaves the series however many books you read. In the main window it
returns to the page you opened the first book from; in a reader opened in its
own tab or window, it opens the details of the book you are reading. In the desktop reader's controls the **Next**
button becomes **Next book** on the last chapter. Pressing → there, or swiping
left on a phone, scrolls to the end of the book instead of opening the next one.
A comic shows the same card one page past its last page, or below the last page
of a vertical strip. The last book in a
series offers **View series** instead. The standalone `.bookpkg` reader has no
shelf, so it shows no series card.

To change the order of a series, open it under **Series** and choose **Edit
order**. Drag books, use the arrow buttons, or press Alt+↑/Alt+↓ on a row, then
**Save order**. Saving renumbers every book in the series in the new order, in
steps of one from the series' lowest current number, so an in-between number
such as 1.5 does not survive. **Cancel** discards the changes. The button is absent
on read-only shelves and for a series with a single book, and disabled for a
series of more than 200 books.

Every book view in the library and under **Series** marks a book that has a
series with its name and number, such as `Saga #2`. The library's **Filter**
panel has a **Series** field: **Present** lists books with any series,
**Unset** lists books without one, and picking a name lists that series. To
find books that still need a series, choose **Unset**.

## Fonts, theme and layout

The reader's **Aa** button sets the reading font, the theme and the page layout
for text and Markdown books. Under **Layout**, choose the line spacing,
paragraph spacing, first-line indent, page margins and alignment. A sample below
the choices shows the result, the open book follows at once, and the reader
stays at the passage you were reading. **Reset layout** returns those five to
the original look and leaves the font, font size and theme alone.

- First-line indent applies to ordinary paragraphs only. Headings, lists,
  quotes, code and tables are not indented, and neither is a paragraph that the
  book already indents with full-width spaces. In a plain text file the reader
  cannot tell a chapter title from a paragraph, so titles are indented too.
- In a plain text file whose lines are paragraphs, each line is indented. When
  the line breaks fall in the middle of sentences, only the first line of the
  paragraph is.
- Paragraph spacing changes the gap where the text has a blank line. Lines that
  follow each other without one stay together.

The choices are saved on the device, and the PlainShelf desktop app and the
standalone reader share them. Comics and PDFs are unaffected.

## Shelf background beside the page

If the shelf has a background (**Shelf background** in the library page's **⋯**
menu), a text or Markdown book can show it to the left and right of the page.
Turn on **Show the shelf background beside the page** under the reader's **Aa**
button. It is off by default and saved on the device.

The text, chapter title and progress stay on plain paper in the reader theme's
color. The background shows only when the window is wider than the page, even if
the shelf background is set to show only in the sidebar or the library. Phones,
comics, PDFs and the view of an original EPUB never show it, and the standalone
reader does not offer it.

## Reading on a computer

A text or Markdown book fills the window, with the chapter title and your
progress in the bottom corners. Click the center of the page to show or hide the
controls: back, font size, **Aa**, chapters, search, book details, the progress
bar, and the previous and next chapter. They float over the text, so the page does not
move, and they stay until you hide them. A reminder appears the first time you
open a book.

From the keyboard, Tab reaches a **Reading controls** button first; Enter shows
or hides the controls. In the row of tool buttons, ← and → move between them.
Esc hides open controls, and with the controls hidden it leaves the reader.

Clicking a link or an image, or selecting text, does not show the controls. They
always show while a book is loading or could not be opened.

## Moving around in a book

Text and Markdown books have a progress bar for the whole book. It appears with
the controls when you click or tap the center of the page. Marks on the bar show
where chapters of a Markdown book begin; when chapters are very close together,
some marks are left out.

Drag along the bar to preview the chapter and the percentage, and release to go
there. Press Esc while dragging to stay where you are. With the bar focused, the
arrow keys move by 1%, Page Up and Page Down by 10%, and Home and End go to the
start and end.

After a jump from the bar or the chapter list, the arrow buttons beside the bar,
or Alt+← and Alt+→, take you back to the passage you left and forward again.
Scrolling, turning pages and moving to the next or previous chapter are not
recorded. The list of jumps is forgotten when you open another book or close the
reader.

## Searching inside a book

In a text or Markdown book, press Ctrl+F (⌘F on a Mac) or the magnifying glass
in the reader's controls, and type what you are looking for. Matches are listed
by chapter with the words around them. The search ignores the same differences
as the [library search](#searching-the-library), looks at the text as it is
shown rather than at Markdown marks, and finds a phrase within one paragraph.
Very common words stop at a limit, and the list says so.

Select a match to go there. Matches are marked in the text, and a bar shows
which one you are at, with buttons for the previous and next match. Selecting
the search words in the bar shows the list again. The return arrow beside the
progress bar, or Alt+←, takes you back to where you were before the search,
however many matches you looked at. Close the bar, or press Esc, to clear the
marks. Older browsers select the current match instead of marking them all.

The search runs on your device and changes nothing in the book. Comics and PDFs
have no text search; there, Ctrl+F stays with the browser.

## Reading on a phone or narrow screen

On the Android app and narrow browser screens, the reader uses an immersive
layout: tap the center of the page to show or hide its controls, swipe left for
the next chapter, and swipe right for the previous chapter. Vertical swipes
continue to scroll within the current chapter. These gestures are shown once the
first time you open a book; the **?** button in the reader's controls brings the
reminder back at any time.

Comics and PDFs hide their controls the same way, but swipes and edge taps turn
pages. A vertical strip comic scrolls instead. See
[Reading comics](cbz-import.md#reading-comics).

Each chapter change by swipe slides the new chapter in from the side you swiped
toward. Turn this off with **Animate page turns** under the reader's **Aa**
button, or under **Settings → Reading → Page turns**. The choice is saved on the
device, and the animation never plays while the system asks to reduce motion.

In the Android app, the back button or back gesture first closes whatever is
open on top, such as the side menu, the filters, a menu or a dialog, and keeps
you on the page. While an import or a batch download is running, it does
nothing.

In the reader, once nothing is open, the first back only shows "Press back again
to leave the reader", and a second back within two seconds leaves. This keeps a
page-turn swipe that starts at the screen edge, which Android's gesture
navigation reads as back, from closing the book. It applies to comics too.

## Turning pages instead of scrolling

For e-ink and other screens where scrolling smears, turn on **Turn pages instead
of scrolling** under the reader's **Aa** button, or under **Settings → Reading →
Page turns**. Text and Markdown books then move one screen at a time and no
longer scroll by dragging or with the mouse wheel. A line cut off at the bottom
of the screen starts the next page.

- Tap or click the right quarter of the page for the next page and the left
  quarter for the previous one. The blank area below a short chapter counts too.
  On a phone, swiping left or right also turns the page. The center still shows
  the controls.
- Page Down, Space, → and ↓ turn forward; Page Up, Shift+Space, ← and ↑ turn
  back.
- Turning forward from the last page of a chapter opens the next chapter, and
  turning back from its first page opens the end of the previous chapter.

Comics are unaffected: they already turn page by page, except vertical strips,
which always scroll. The choice is saved on the
device. On e-ink, also turn off **Animate page turns** so each page appears in
one refresh.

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
   [`assets/` directory](concepts/data-model.md#source-assets), points the text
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
other websites](deployment-and-threat-model.md#requests-to-other-websites).

## Closing the desktop app with unsaved changes

If a source in the source editor, or the details on a book's page, still have
unsaved changes when you close the desktop window or quit the app, PlainShelf
asks first. **Keep editing** leaves the window and your changes as they are;
**Discard** closes the app without saving them. If the window has stopped
responding, the app closes after about five seconds without asking.

## Importing several files on macOS

In the macOS desktop app you can select or drop several files at once, and
switch to another app while they import. When an import of two or more books, or
an import of shelves from another device's LAN share, finishes while PlainShelf
is in the background, macOS shows a notification with how many were added and
how many failed; clicking it brings PlainShelf back. macOS asks for permission
the first time, and if you decline, imports carry on without notifications. Turn
them off under **Settings → Import & covers → Notify when an import finishes**.
