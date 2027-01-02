# Reader

Everything about reading a book once it is open. Most of this page is about text and
Markdown books, which include converted EPUB and FB2 files. Comics and PDFs turn page
by page: see [Reading comics](../importing/cbz.md#reading-comics) and
[PDF import](../importing/pdf.md#downloading-and-reading).

## Quick reference

For text and Markdown books:

| To | On a computer | On a phone |
|---|---|---|
| Show or hide the controls | Click the center of the page | Tap the center of the page |
| Go to the next or previous chapter | The buttons in the controls | Swipe left or right |
| Jump anywhere | Drag the progress bar, or open the chapter list | The same |
| Return from a jump | Alt+← | The arrow beside the progress bar |
| Search in the book | Ctrl+F, or ⌘F on a Mac | The magnifying glass |
| Change font, theme or layout | **Aa** | **Aa** |
| Leave the reader | Esc, with the controls hidden | Back, twice in the Android app |

## Reading on a computer

A text or Markdown book fills the window, with the chapter title and your
progress in the bottom corners. Click the center of the page to show or hide the
controls: back, font size, **Aa**, chapters, search, **Book details**, the progress
bar, and the previous and next chapter. They float over the text, so the page does not
move, and they stay until you hide them. A reminder appears the first time you
open a book.

**Book details** opens the book's page, and going back from there returns to the
reader. The standalone `.bookpkg` reader has no such page, so it has no button.

From the keyboard, Tab reaches a **Reading controls** button first; Enter shows
or hides the controls. In the row of tool buttons, ← and → move between them.
Esc hides open controls, and with the controls hidden it leaves the reader.

Clicking a link or an image, or selecting text, does not show the controls. They
always show while a book is loading or could not be opened.

## Reading on a phone or narrow screen

On the Android app and narrow browser screens, the reader uses an immersive
layout: tap the center of the page to show or hide its controls, swipe left for
the next chapter, and swipe right for the previous chapter. Vertical swipes
continue to scroll within the current chapter. These gestures are shown once the
first time you open a book; the **?** button in the reader's controls brings the
reminder back at any time.

Comics and PDFs hide their controls the same way, but swipes and edge taps turn
pages. A vertical strip comic scrolls instead. See
[Reading comics](../importing/cbz.md#reading-comics).

Each chapter change by swipe slides the new chapter in from the side you swiped
toward. Turn this off with **Animate page turns** under the reader's **Aa**
button, or under **Settings → Reading → Page turns**. The choice is saved on the
device, and the animation never plays while the system asks to reduce motion.

### The Android back button

In the Android app, the back button or back gesture first closes whatever is
open on top, such as the side menu, the filters, a menu or a dialog, and keeps
you on the page. While an import or a batch download is running, it does
nothing.

In the reader, once nothing is open, the first back only shows "Press back again
to leave the reader", and a second back within two seconds leaves. This keeps a
page-turn swipe that starts at the screen edge, which Android's gesture
navigation reads as back, from closing the book. It applies to comics too.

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
reader. Comics and PDFs [return from a jump](../importing/cbz.md#returning-from-a-jump)
the same way.

## Searching inside a book

In a text or Markdown book, press Ctrl+F (⌘F on a Mac) or the magnifying glass
in the reader's controls, and type what you are looking for. Matches are listed
by chapter with the words around them. The search ignores the same differences
as the [library search](library.md#searching-the-library), looks at the text as it is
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

## Continuing a series

At the end of a book in a series, a card shows the book's place in the series and the
next book. **Continue reading** marks this book as read to 100% and opens the next
one. The last book offers **View series** instead.

- In the desktop controls, **Next** becomes **Next book** on the last chapter.
  Pressing → there, or swiping left on a phone, scrolls to the end of the book
  rather than opening the next one.
- A comic shows the card one page after its last page, or below the last page of a
  vertical strip.
- Going back leaves the series, however many books you read. In the main window it
  returns to the page you opened the first book from. In a reader in its own tab or
  window, it opens the page of the book you are reading.

The standalone `.bookpkg` reader has no shelf, so it shows no card. To change the order
of a series, see [Series](library.md#series).

## Viewing an original EPUB

In a web browser, a book with a kept EPUB original has **View original EPUB** on
its page. The desktop app has it too once you choose **Settings → Reading → How to
open original EPUBs → Built-in viewer**. It shows the publisher's layout, fonts
and pictures, including vertical and right-to-left books. **Read** still opens the converted text.

It works like the text reader [one screen at a time](#turning-pages-instead-of-scrolling):

- Click or tap the middle of the page to show or hide the controls: **Back**,
  **Contents**, **Search in this book**, **Book details**, **Download original**, the
  progress bar, **Prev**
  and **Next**.
- Click or tap the left or right side, or swipe, to turn the page. The arrow
  keys, Page Up and Page Down, and Space and Shift+Space turn it too. In
  vertical and right-to-left books, left and right are swapped.
- Esc hides the controls, and leaves the book when they are already hidden.
- Links inside the book jump to their target.
- The [progress bar](#moving-around-in-a-book) works as it does for a text book. After a
  jump from the bar, the contents or a link, the arrow buttons beside the bar, or
  Alt+← and Alt+→, take you back and forward again.
- Ctrl+F (⌘F on a Mac) or the magnifying glass [searches the book](#searching-inside-a-book)
  with the same matching as a text book. Small readings printed over characters
  (ruby) are left out, and so are parts of the book that cannot be read. Going
  back after a search returns to where you were before it.

The first time you open a book, its positions are worked out in the background.
You can read meanwhile, and the bar appears when they are ready. They are kept on this browser
or computer, and worked out again only if the file changes. If part of the book
cannot be read, the bar says that the position is not available; the pages,
contents and links still work.

The controls follow the [reader theme](#fonts-theme-and-layout); the page keeps the book's own colors.

The view reopens where you left it on this browser or computer. That position is
separate from the book's reading progress, which it does not change, and it adds
nothing to read history or reading time.

The layout is not guaranteed to match an EPUB program, so **Download original**
is always among the controls. In particular:

- Scripts in the book do not run, and nothing is loaded from other websites.
  Links to websites do nothing.
- In some versions of Safari and other WebKit browsers, and in the desktop app on
  some systems, the page does not respond to clicks, taps or links, and keys may
  stop working after you click it. **Prev**, **Reading controls** and **Next**
  then stay below the page; use **Contents** instead of links.
- Annotations and read-along audio are not available.

The desktop app opens the original [in another
program](#opening-a-file-in-another-program) unless you choose the built-in
viewer, and the Android app always does. The browser demo does not have this view.

## Opening a file in another program

The desktop app can open an EPUB or PDF in the program your computer uses for
that kind of file. A book with a kept EPUB original has **Open original EPUB**
on its page, unless you chose the [built-in viewer](#viewing-an-original-epub);
**Read** still opens the converted text. For PDFs, choose
**Settings → Reading → How to open PDFs → Default program**, and **Read** opens
them there instead of in the built-in reader, which stays the default. The
choice is saved on the device.

The Android app has the same button and the PDF setting, but always opens a
read-only copy; see [Android app](android-app.md#opening-a-file-in-another-app). The rest
of this section is about the desktop app.

What the program opens depends on the shelf:

- **A shelf on this computer or a network folder that you can change:** the file
  in the shelf itself. Changes you save there change the book's original file,
  and PlainShelf keeps no earlier version, so back up a file you want to keep.
- **A read-only shelf, or one read from WebDAV or another PlainShelf:** a
  read-only copy. Changes do not reach the shelf.

An EPUB you edited this way does not change what **Read** shows until you
[convert the original again](../importing/epub.md#converting-the-original-again). A program that
imports files into its own library, as Apple Books does with an EPUB, edits its
own copy rather than the file in the shelf. Reading progress in another program
is not recorded in PlainShelf.

Copies are kept in `PlainShelf/opened` in your user cache folder
(`~/Library/Caches` on macOS). When the app starts, it deletes those that have
not changed for a week.

If no program can open the file, or it does not start, the app says so and
offers **Download instead**.
