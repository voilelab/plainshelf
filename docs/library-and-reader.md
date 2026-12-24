# Library and reader

What the library, the book detail page and the reader do once books are on a
shelf. Importing a first book is in [Getting started](getting-started.md#3-add-a-book).

## Searching the library

The library's search box matches titles, authors, tags and comments. It ignores
case, accents and full-width or half-width forms, treats katakana as hiragana,
and matches Traditional Chinese, Simplified Chinese and Japanese shinjitai or
kyujitai forms of the same character, so `红楼梦` finds `紅樓夢`. Name separators
such as `·` and `・` match a space. It does not search book contents.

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

A Markdown book's detail page also lists the chapters its source splits into,
the same H2 headings the reader navigates by. Selecting one opens the reader at
that chapter instead of your last position. Plain text has no chapters, so the
list is absent there.

The reading progress on the detail page is this device's own. A note under the
progress bar says so: progress is not stored in the shelf, so a phone opening a
book read halfway on a computer starts at 0%. See [Reading state is not part of
the shelf](concepts/architecture.md#reading-state-is-not-part-of-the-shelf).

When the current source is an images source, **Cover options → Choose from
pages** shows its pages and makes the one you pick the book cover. The comic
reader's **Set as cover** button does the same for the page on screen. The page
image is copied into the book's cover file, so later edits to the pages, or
deleting the source, leave the cover as it is. **Settings → Import & covers →
Convert uploaded covers to JPG** applies here as it does to an uploaded cover.

## Downloading a book's files

**Download** on the book page saves a book as a file. When the book has more
than one source, the button opens a list: the current version, the original
files kept at import, then the other sources. The sources page has the same
button for the selected source, and it downloads the saved text, so save your
edits first. **Download** in a card's context menu saves the current version.

| Source format | File you get |
|---|---|
| Text | `.txt` |
| Markdown | `.md`, or a `.zip` with the text and its `assets/` folder when it has illustrations |
| Images | `.cbz` with the pages numbered in reading order; the images are not converted |
| PDF, EPUB, CBZ | The original file, unchanged |

A page whose image is missing is left out of the `.cbz`, and its number is
skipped. The reading direction is not part of the file.

The file is named after the book's title. When another source of the book would
get the same name, the source that is not current has its ID added.

The desktop app asks where to save the file. On Android the button is called
**Export file**; see [Android app](android-app.md).

## Continuing a series

When a book belongs to a series, the end of its last chapter shows the book's
place in the series and the next book by series number. **Continue reading**
marks the current book as read to 100% and opens the next one in its place, so
back leaves the series however many books you read. In the main window it
returns to the page you opened the first book from; in a reader opened in its
own tab or window, it opens the details of the book you are reading. In the desktop reader the **Next**
button becomes **Next book** on the last chapter. Pressing → there, or swiping
left on a phone, scrolls to the end of the book instead of opening the next one.
A comic shows the same card one page past its last page. The last book in a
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

## Reading on a phone or narrow screen

On the Android app and narrow browser screens, the reader uses an immersive
layout: tap the center of the page to show or hide its controls, swipe left for
the next chapter, and swipe right for the previous chapter. Vertical swipes
continue to scroll within the current chapter. These gestures are shown once the
first time you open a book; the **?** button in the reader's controls brings the
reminder back at any time.

Each chapter change by swipe slides the new chapter in from the side you swiped
toward. Turn this off with **Animate page turns** under the reader's **Aa**
button, or under **Settings → Reading → Page turns**. The choice is saved on the
device, and the animation never plays while the system asks to reduce motion.

In the Android app, the back button or back gesture first closes an open
chapter or font dialog. Otherwise the first back only shows "Press back again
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
  quarter for the previous one. On a phone, swiping left or right also turns the
  page, and tapping the center still shows the controls.
- Page Down, Space, → and ↓ turn forward; Page Up, Shift+Space, ← and ↑ turn
  back.
- Turning forward from the last page of a chapter opens the next chapter, and
  turning back from its first page opens the end of the previous chapter.

Comics already turn page by page and are unaffected. The choice is saved on the
device. On e-ink, also turn off **Animate page turns** so each page appears in
one refresh.

## Importing several files on macOS

In the macOS desktop app you can select or drop several files at once, and
switch to another app while they import. When an import of two or more books, or
an import of shelves from another device's LAN share, finishes while PlainShelf
is in the background, macOS shows a notification with how many were added and
how many failed; clicking it brings PlainShelf back. macOS asks for permission
the first time, and if you decline, imports carry on without notifications. Turn
them off under **Settings → Import & covers → Notify when an import finishes**.
