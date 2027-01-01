# Try the demo

The demo at <https://plainshelf.org/demo/> is the full PlainShelf web app,
running entirely in your browser. You can try it without installing anything.
The PlainShelf server is compiled to WebAssembly and runs in the page itself,
and the library is kept in your browser's storage. The site only serves the
app's files. Books you import are converted in the browser and are never
uploaded.

The first visit downloads the whole app, which can take a while on a slow
connection; a progress bar shows how far it is, and **Try again** appears if the
download fails. Later visits are faster while the browser keeps the download.

The demo is rebuilt with every release, so it matches the latest
[release](installation.md).

## What you can do

The demo starts with an empty shelf named **Demo Shelf**. You can import TXT,
Markdown and EPUB files ([EPUB import](importing/epub.md)), read them, sort them
into folders, and use the trash, just as with the server.

A **Demo** bar in the corner adds two buttons that the regular app does not
have:

- **Export shelf** downloads the whole shelf as a zip.
- **Import shelf…** replaces the whole shelf with a zip.

The bar uses the interface language chosen in **Settings → General**.

The bar also reminds you that the shelf is kept only in this browser, and warns
when the browser cannot keep it at all. On a first visit it offers to ask the
browser to keep the shelf ([below](#ask-the-browser-to-keep-it)).

On a narrow screen such as a phone, the bar starts collapsed to a small
**Demo** button so it does not cover the app. Tap it to show or hide the
buttons. An orange dot on it means something there needs your attention: the
browser cannot keep the shelf, or the offer to keep it is still unanswered.

Do not confuse **Import shelf…** with the app's own **Import** menu, which adds
individual books.

## Where your library is kept

The shelf is stored in the browser's
[Origin Private File System](https://developer.mozilla.org/docs/Web/API/File_System_API/Origin_private_file_system),
so it normally survives a reload or closing the browser. It is kept separately
for each browser and each device. Nothing syncs it between them.

**Browser storage is not guaranteed.** Export the shelf regularly if you want
to keep it.

- **Clearing site data** for plainshelf.org deletes the library.
- **The browser can clear it on its own.** Unless it has agreed to keep it,
  a browser may delete the demo's storage when the device runs low on space,
  and Safari deletes a site's storage after some days without a visit.
- **Several tabs** share one library. One tab runs the server and the others
  pass their requests to it. When that tab closes, another one takes over.
- **Closing the tab** right after a change can lose the last moment of edits.
  A change is written to storage within a fraction of a second, and a closing
  tab cannot wait for that write to finish.
- **Reading progress, history and stats** are kept in the browser's local
  storage, as in the regular web app
  ([Architecture](concepts/architecture.md#reading-state-is-not-part-of-the-shelf)).
  They are not part of an export.

If the browser offers no such storage, the demo still runs, but only in memory:
a reload starts over with an empty shelf, and **Import shelf…** is refused
because the reload that follows an import would lose it. This can happen in
some private windows. Even where a private window has storage, the browser
discards it when the window closes.

### Ask the browser to keep it

The browser can be asked not to clear the demo's storage on its own. The
**Demo** bar offers this on a first visit with **Keep this shelf**, and
**Settings → System → Browser storage** shows whether the browser has agreed and can
ask again. That tab exists only in the demo.

The browser decides. Some agree only for a site that is bookmarked, installed
or visited often, and Firefox asks you first. Even when it agrees, clearing
site data still deletes the library, so keep exporting it.

## Move a library between the demo and a real install

An export is an ordinary shelf. The zip holds `books/`, `trash/` and, when the
shelf has one, `shelf.json`, the same layout as a shelf directory's `lib_root`
([Data model](concepts/data-model.md)).

**From the demo to PlainShelf:**

1. Click **Export shelf**.
2. Unzip the file into an empty shelf directory.
3. Point a [local shelf](configuring-local-shelf.md) at that directory.

Book IDs, folders, covers and the trash come along.

**From PlainShelf to the demo:**

1. Stop PlainShelf, as for a [backup](backup-and-restore.md#stop-plainshelf-first).
2. Zip the shelf directory. The zip may have the directory itself at the top.
3. Click **Import shelf…** and choose the zip.

`books/`, `trash/` and [`shelf.json`](concepts/data-model.md#shelfjson), the
shelf's own settings such as ignored directories and NSFW folders, travel in
either direction. `app/` holds an install's caches and is left behind; it is
rebuilt.

An import replaces the demo's books, trash and `shelf.json` (a zip without one
removes the demo's), and every open tab reloads onto
the imported shelf. A file that is not a shelf zip is refused and changes nothing.
The zip may be at most 512 MiB.

## Add more shelves

**Settings → Shelves → Add a shelf** adds shelves beside **Demo Shelf** and
switches to the new one. Change shelves with the menu at the top of the sidebar.
Choose where the new shelf lives:

- **In this browser** keeps it in the browser's storage, like Demo Shelf, with
  the [same limits](#where-your-library-is-kept).
- **Folder on this computer** (experimental) keeps it in a folder you choose.
  Only Chrome and Edge on a computer offer it.

### Use a folder on your computer

The folder is an ordinary shelf directory, the same layout a
[local shelf](configuring-local-shelf.md) uses, so its books stay where you can
see and back them up.

1. Choose **Folder on this computer** and give the shelf a name.
2. Click **Browse...** and pick an empty folder or an existing shelf directory
   (one with a `books/` folder or a `shelf.json`). Any other folder, or one
   larger than 512 MiB, is refused.
3. Click **Add shelf**.

On a later visit the browser may need your permission again. The shelf is then
listed in **Settings → Shelves** with a note, and stays closed until you click
**Retry** and allow it. The other shelves open as usual.

**Delete** removes the shelf from the demo only; the folder keeps its books.

Keep in mind:

- **Do not open the same folder in the PlainShelf app or server while the demo
  uses it.** The demo cannot see the lock they take, and two programs writing
  one shelf can lose changes.
- **The folder is read once, when the demo opens.** Changes another program
  makes afterwards appear only after a reload, and a file the demo later
  rewrites replaces them. Files the demo did not write are never deleted.
- **The last moment of edits can be lost** when the tab closes, as with browser
  storage, and a change that touches several files can be left half written.
- **Export shelf** and **Import shelf…** work on Demo Shelf only.

## Limits

- **The whole shelf is held in memory** while the demo runs, so a large library
  is slow to open and costs memory in proportion to its size. Your browser's
  storage quota also applies.
- **No network shelves.** The demo cannot use an
  [SMB shelf](configuring-smb-shelf.md) or read another PlainShelf.
- **The demo needs HTTPS and a service worker.** Covers are loaded through the
  service worker. If the browser blocks service workers, the demo still works
  without covers.
- **Not every browser is tested.** Chromium runs the demo's automated check on
  every change, and Firefox runs it nightly. Safari's storage has not been
  verified, because the automated WebKit check runs without persistent storage.

For daily use, [install PlainShelf](installation.md). Your files then live in a
folder you control and can back up, rather than inside a browser.
