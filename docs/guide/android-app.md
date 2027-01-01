# Android app

Read your PlainShelf library on an Android phone, with or without a connection.
The app can open:

| Where your books are | What you need | Can you edit there? |
|---|---|---|
| [A PlainShelf server](#connect-to-a-plainshelf-server) | A server your phone can reach on the network | No |
| [A shelf on pCloud](#read-a-shelf-from-pcloud) | A pCloud account; no server | No |
| [Another device](#read-a-shelf-from-another-device) | A PlainShelf that shares its shelves, or a WebDAV server such as a NAS | No |
| [The phone itself](#local-shelves) | Nothing else | Yes |

You can add several shelves of any kind and switch between them.

The app is experimental. To install it, see
[Android APK](../installation.md#option-4-android-apk-experimental). It needs
Android 7.0 or later on a 64-bit ARM phone.

## Add and switch shelves

Everything about shelves is under **Settings → Shelves**. Each entry is one shelf,
so two shelves on the same server are two entries.

- **Add a shelf** asks where it lives, and then for its details. The sections below
  cover each kind.
- **Switch** from the shelf menu in the sidebar, or from the list. One shelf is
  in use at a time, and switching restarts the app.
- **Remove** deletes the books downloaded from that shelf. Your reading progress,
  history and reading time are kept, so adding the same shelf again picks up where
  you left off. Removing a [local shelf](#local-shelves) deletes the shelf and every
  book in it; the app asks first.

Without a shelf, the app opens with an empty library and a link to
**Settings → Shelves**.

Downloads and reading data belong to the place where the shelf lives. If you point
an entry at a different server or folder, the books downloaded from the old one
stay on the phone but no longer show. To follow a shared shelf to a new address,
use [Reconnect](sharing-shelves.md#reconnect-after-the-token-or-address-changed)
instead.

## Download and read offline

On every shelf except a local one, you download a book before you read it. If you
press **Start reading** on a book that is not on the phone, its page offers the
download.

To download several books, long-press one in the library, tap the others, and use
the bar at the bottom. Each book in the list shows whether it is *Downloaded* or
*Not downloaded*. On a local shelf, a long press opens the book's menu instead.

Downloaded books open without a connection. When the phone cannot reach the shelf,
a notice above the library says so:

- On a **server** shelf, the list shows only the downloaded books. **Retry** brings
  the full list back once the server answers.
- On a **pCloud** or **other device** shelf, the full list from the last update
  stays, but only the downloaded books open.

Reading progress, history and reading time stay on the phone. They are never sent
to the server or written to the shelf.

These shelves are read-only in the app: you cannot edit, import, move or delete
books there.

## Connect to a PlainShelf server

1. On the server, listen on an address the phone can reach instead of `127.0.0.1`.
   See [Home LAN](../deployment-and-threat-model.md#tier-b-home-lan-nas-including-vpn-remote)
   for the settings.
2. On the phone, open `http://<server-ip>:20000/health` in a browser. It should
   show `1`.
3. In the app, open **Settings → Shelves → Add a shelf → PlainShelf server** and
   enter the server's address. The app adds `http://` if you leave it out.
4. Tap **Load library**, choose a shelf, and save. After changing the address or
   the token, load the library again.

You need an access token only when the server sets `protect_read: true`. It does
not let the app edit.

If the address uses a name instead of an IP address, such as
`http://nas.local:20000`, add that name to the server's `allowed_origins`.
Otherwise the server refuses every request with `421`; see
[DNS rebinding and the `Host` check](../deployment-and-threat-model.md#dns-rebinding-and-the-host-check).

## Read a shelf from pCloud

!!! warning "Experimental"
    pCloud support is newer than the rest of the app and has seen little use. Keep
    a shelf you care about reachable another way.

The app reads the folder straight from pCloud, without a server. It only reads:
nothing is written back.

### 1. Create a pCloud application

Create an application in pCloud's developer console and copy its **app key**.
PlainShelf does not come with one. With your own key, a limit or suspension of
somebody else's application cannot disconnect you. The key is not a secret. More
on this is in
[Why there is no built-in pCloud app key](../development/android.md#why-there-is-no-built-in-pcloud-app-key).

### 2. Authorize

1. Open **Settings → Shelves → Add a shelf → pCloud** and enter the app key.
2. Tap **Authorize with pCloud** and approve it in the browser within five
   minutes.
3. Check the account the app shows. The browser may already have been signed in as
   somebody else.

The app finds out by itself whether the account is in the US or the EU.

### 3. Point it at the shelf

Tap **Browse pCloud…** and open folders until you reach the shelf: the folder that
contains `books/`, not `books/` itself. Tap **Use this folder** there.

You can also type a path, such as `/PlainShelf/default-shelf`, and tap **Check
shelf**. Either way the app says how many books it found. Then save.

### Keeping the book list current

The app keeps the book list on the phone, because reading every book's details
from pCloud is slow. How changes reach it depends on whether a PlainShelf server
or desktop app opens the same shelf:

- **If one does,** it saves its own book list in the shelf about once an hour while
  it is in use, and the phone picks that up by itself.
- **If none does,** the phone reads the whole shelf the first time it opens it.
  Changes made on pCloud later appear only when you update the list.

To see a change now, choose **Update book list** in the library's **⋯** menu. It
reads every book's details again, so on a large shelf it takes as long as the
first time. The menu also shows when the list was last updated.

When a server or desktop app opens the shelf, a quicker way is **Settings → Shelves
→ Advanced settings → Mobile book cache → Update now** on that computer. See
[The exported book cache](../concepts/exported-book-cache.md) for how this works.

### Adult content

Which books count as adult content follows the marks in the shelf. Whether they
are shown is a setting of this phone, separate from the one for local shelves. See
[A shelf read without a server](../concepts/folders.md#a-shelf-read-without-a-server).

## Read a shelf from another device

**Another device** opens a shelf that another PlainShelf shares on your network, or
a shelf folder on a WebDAV server. To scan, paste or type in a share, and to
reconnect one whose token or address changed, see
[Share shelves between devices](sharing-shelves.md#add-a-shared-shelf-on-android).

## Local shelves

A **local shelf** is kept in the app and needs no network. You can import, edit and
read books in it as on the desktop, in airplane mode too. Add one under
**Settings → Shelves → Add a shelf → Local shelf**.

!!! warning "Uninstalling the app deletes local shelves"
    Use **Export** on the shelf to save it as a zip, and do so before you uninstall.
    **Import from zip** makes a new local shelf from it. See
    [Backup and restore](../backup-and-restore.md#android-local-shelf).

The shelf list shows when each local shelf was last exported.

Another device on the same Wi-Fi can also read your local shelves; see
[Share from an Android phone](sharing-shelves.md#share-from-an-android-phone).

### Uninstalling

An exported zip is the only backup PlainShelf guarantees. What else happens to
local shelves:

| Situation | Local shelves |
|---|---|
| Uninstall on Android 10 or later, keeping the app's data when asked | Kept, and back after a reinstall |
| Any other uninstall | Deleted |
| Restoring a phone from Google's cloud backup | Not included |
| Copying to a new phone directly, Android 12 or later | Included, up to 2 GB in all. Export first if you have more |
| The same on Android 11 or earlier | Not included |

After a fresh install, **Settings → Shelves** offers **Restore from a backup zip**.
If you choose **Skip**, use **Import from zip** later.

## Export a book

**Export file** on a book's page saves the
[version you choose](library-and-reader.md#downloading-a-books-files), or the
[whole book](library-and-reader.md#downloading-a-whole-book) as a zip, to
`Documents/PlainShelf/` on the phone. You can open it there with the Files app.

- On Android 10 and earlier, the app needs access to storage for this.
- A file with the same name is replaced only when the new one is complete. Until
  then the folder needs room for both.
- On a server shelf, exporting needs the server. Without it, a downloaded book can
  still be exported as text, as Markdown without illustrations, or as its
  original PDF.

## Opening a file in another app

- **EPUB:** choose **Open original EPUB** on the page of a book that kept its
  original.
- **PDF:** set **Settings → Reading → How to open PDFs** to **Default program**.
  **Read** then opens PDFs in another app instead of the built-in reader.

Android asks which app to use, unless there is only one or you have set a default.
If no app can open the file, PlainShelf offers **Download instead**.

The other app gets a temporary, read-only copy, on local shelves too. Changes you
make there are not saved, and PlainShelf does not record how far you read.
PlainShelf deletes copies older than a week when it starts, and Android may delete
them earlier when storage runs low.

Without a connection, this works only if the original is on the phone: a
downloaded PDF from any shelf, or the EPUB original of a book downloaded from
pCloud or another device. A download from a server leaves the EPUB original out.
