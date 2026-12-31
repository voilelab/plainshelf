# Android app

The Android client is experimental. It wraps the Vue frontend with Capacitor and
reads a library from a separately running PlainShelf server, a shelf folder held
on pCloud, [another device](#read-a-shelf-from-another-device) or WebDAV server,
or a [local shelf](#local-shelves) kept inside the app. Downloaded books, covers, illustrations,
reading progress, read history, and reading time are stored locally in the app's
private storage
(`Directory.Data`, no runtime permission required) and never leave the device.
The exceptions are [opening a file in another app](#opening-a-file-in-another-app)
and **Export file** on a book's page, which writes the chosen
[version of the book](library-and-reader.md#downloading-a-books-files), or the
[whole book](library-and-reader.md#downloading-a-whole-book) as a zip, into the shared `Documents/PlainShelf/` folder so it can be opened
from the Files app or handed to another app. On Android 11+ the Filesystem
plugin reaches its own files in Documents with no permission; on Android 10 and
below it needs both `READ_EXTERNAL_STORAGE` and `WRITE_EXTERNAL_STORAGE`
(declared with `maxSdkVersion="29"`).

Exporting to a name that is already there replaces the earlier file only once the
new one is complete, so a failed export keeps the earlier file. While it runs,
the folder needs room for both.

Exporting from a server shelf needs the server. While it is unreachable, a
downloaded book still exports as text, as Markdown without illustrations, or as
its original PDF; for other versions and the whole book the app says, below the buttons, that
exporting needs the server.

## Opening a file in another app

A book with a kept EPUB original has **Open original EPUB** on its page, which
opens it in an EPUB app on the device. For PDFs, choose **Settings → Reading →
How to open PDFs → Default program**, and **Read** opens them in another app
instead of the built-in reader. Android asks which app to use, or goes straight
to the only or default one.

The other app gets temporary, read-only access to a copy of that one file, on
every kind of shelf, local shelves included. Edits made there are not saved
back, and reading progress there is not recorded in PlainShelf. The copies are
in the app's cache; when PlainShelf starts, it deletes those older than a week.
Android can also clear them when storage runs low.

Opening a file needs the server, pCloud or WebDAV source unless the original is
on the device. A PDF downloaded for offline reading still opens without a
connection. So does the EPUB original of a book downloaded from pCloud or
WebDAV; a download from a server leaves that original out.
If no app can open the file, PlainShelf says so and offers **Download instead**.

## Shelf access and offline reading

On a server or pCloud shelf the app is **read-only**: it browses, reads, and
downloads books for offline use, but it never modifies the library and issues
no write requests at all. Editing pages (metadata, sources, trash, and the
maintenance views) are not reachable there, and write requests are rejected on
the device before they are sent. A local shelf is the exception: it is edited
in place, as on the desktop.

Reading a book from a server or pCloud requires it to be downloaded first.
Choosing to read one that is not opens its page, which says so under the reading
buttons and offers the download; nothing is downloaded until you press it. Every
book in the library list carries a marker saying whether it is *Not downloaded* or
*Downloaded*. Long-pressing a book starts a selection, tapping other books adds
them, and the bar at the bottom downloads everything selected in one go; the
markers update when it finishes. A shelf on the device itself has no such
selection, so long-pressing a book there opens its menu instead.

When the app cannot reach a PlainShelf server, the library lists only the books
downloaded from it and says so above the list. The downloaded books still open.
**Retry** asks the server again and brings the full list back once it answers.
A pCloud or other-device shelf keeps its full list from the last update; the
same notice says that only the downloaded books can be opened.

**Series** in the side menu lists the shelf's series and opens one to show its
books in series order, as on the desktop.

## The shelf list

The device keeps a list of shelves under **Settings → Shelves**, and each
entry carries its own source type. One list can hold a couple of PlainShelf
servers, a couple of pCloud folders and local shelves at once:

| Source type | Where the library lives | What the entry stores |
|---|---|---|
| PlainShelf server | A server you run, reachable over the network | Its URL, which shelf on it, and an access token only when the server sets `protect_read` |
| pCloud | A shelf folder in your pCloud account | Your own pCloud app key, the region learned during authorization, and the folder path |
| Local shelf | The app's own private storage | Its name and the embedded server's shelf id |
| Other device | Another PlainShelf's [LAN share](sharing-shelves.md), or any WebDAV server such as a NAS | The source kind, the shelf folder's URL and, for WebDAV, the account; the token or password is kept in Keystore-backed storage |

One entry is one shelf. Two shelves on the same server are two entries, added
the same way. Access tokens are kept in Android Keystore-backed storage, one per
entry, so two entries never share credentials.

Each entry's downloads and reading data are filed under where its library
lives, so two entries never read each other's books. For pCloud that includes
which account authorized it, since two accounts in the same region can both
hold a folder of the same name. An entry authorized by an older build has no
account recorded and keeps the filing it already had; re-authorizing it records
one, which means its existing downloads are left behind — the same thing that
happens when you point an entry at a different server or folder.

The pCloud source needs no server at all, which is the point of it: a phone
cannot mount cloud storage the way a host can, so a server keeping its shelf on
pCloud through an rclone mount is no help to the phone.

**Without a shelf.** The app opens normally with an empty list, as the desktop
client does when it has none. Every page except Settings says no shelf is
selected and links to **Settings → Shelves**. When the entry in use lacks its
token or part of its settings, the notice links to that entry's editor instead,
or to [Reconnect](sharing-shelves.md#reconnect-after-the-token-or-address-changed) for another PlainShelf's
share.

**Switching shelves.** Exactly one entry is in use at a time. Pick another from
the shelf dropdown in the sidebar, or from the list itself. Switching restarts
the app, because what the app reads from is decided once at startup.

**Removing a shelf** deletes the books downloaded from it, freeing that space
on the device. Reading progress, read history, and reading time are kept —
they are the only records that cannot be rebuilt from the library, so adding
the same shelf back picks up where you left off. Removing a *local* shelf
deletes the shelf itself with every book in it, after a confirmation that says
so.

Server, pCloud and other-device entries are read-only. The sections below
cover each source type in turn.

## Connect to a PlainShelf server

The server must listen on a LAN-reachable address instead
of `127.0.0.1`. From the phone, verify that `http://<server-ip>:20000/health`
returns `1`, then add a shelf with that server URL under
**Settings → Shelves**. An address typed without `http://` gets it added. Tap
**Load library** to list the server's shelves; after changing the URL or the
token, load them again before saving.

Browsing, reading, and refreshing the book list require no access token. The
refresh walks the shelf and writes nothing, so the server treats it as a read. A
token is needed only when the server sets `protect_read: true`, which requires
one for reads as well. The token does not enable editing, because the client
rejects write requests regardless. The app uses Capacitor's native HTTP bridge,
so plain-HTTP API requests do not require adding the app origin to
`allowed_origins`. A server URL with a host name rather than an IP address, such
as `http://nas.local:20000`, does need that name in the server's
`allowed_origins`, or every request gets `421`; see [DNS rebinding and the
`Host` check](../deployment-and-threat-model.md#dns-rebinding-and-the-host-check).
See
[what `local_token` protects](../deployment-and-threat-model.md#exactly-which-requests-need-the-token)
for the full list of what the token gates.

## Read a shelf from pCloud

!!! warning "Experimental"
    pCloud support is newer than the rest of the Android client and has seen
    little use. Keep a shelf you care about reachable another way.

For a pCloud shelf the app talks to pCloud directly; no PlainShelf server on
another machine is involved. It reads the folder through the same shelf engine
the server uses, built into the app, so it reads the on-disk shelf layout the
server writes (see the [data model](../concepts/data-model.md)), and the folder
you point it at must be a shelf directory, the one containing `books/`. The
pCloud token stays in the Keystore: the app's native code hands it to the
engine, and it never passes through the web view. Which books count as adult
content follows the shelf's own marks, and whether they are shown follows the
device setting, not the setting a local shelf uses.

### 1. Create a pCloud application

PlainShelf registers no pCloud application and ships no app key, so you supply
your own. Create an application in pCloud's developer console and copy its **app
key**.

The key is not a secret. PlainShelf uses pCloud's `poll_token` authorization
flow, which needs only the app key: there is no app secret to protect, and no
redirect URL to register.

If it is not a secret, why not ship one? Because a shared key is a shared point
of failure. Everyone using a bundled key authorizes through the same pCloud
application, so a single rate limit, suspension, or policy change at pCloud's
end disconnects every user at once, and the fix is a new build rather than a
setting. rclone bundles a pCloud key and has had exactly that happen. The
`poll_token` flow also has no registered redirect URL tying a token back to the
application that asked for it, which makes a widely known key belonging to a
recognisable app more useful to somebody forging an approval link than a key
nobody has seen before. A key you registered yourself keeps the approval page,
the revocation, and the blast radius inside your own account.

### 2. Authorize

Add a pCloud shelf under **Settings → Shelves**, enter the app key, and tap
**Authorize with pCloud**. The approval page opens in the system browser; the
app waits for you to approve it, for up to five minutes.

Sign in as the account that holds the shelf. The system browser keeps its own
session, so it may already be signed in as somebody else — after authorizing,
the app shows which account it reached, and that is worth checking.

Which pCloud region serves the account is discovered during authorization, not
configured. Nothing needs to be chosen for a US or EU account.

### 3. Point it at the shelf

Tap **Browse pCloud…** and walk to the shelf folder. The picker lists one level
at a time, where a tap opens a folder and the breadcrumb at the top jumps back
to any level above. It reads only the level on screen, so browsing costs one
folder listing per tap. **Use this folder** is offered on the folder that holds
`books/`, which is the shelf directory itself, not `books/` and not the folder
above it. Picking one fills the path in and runs the shelf check for you.

The path field stays editable if you would rather type or paste one, such as
`/PlainShelf/default-shelf`; tap **Check shelf** afterwards. Either way the
check reads the folder and reports how many books it found, skipping the
folders the shelf's `shelf.json` ignores, and it has to contain `books/` or it
is not a shelf. Save once the check passes. The picker and the check run in the
app's built-in shelf engine, so they work only in the Android app, not in the
browser preview.

### Keeping the book list current

Reading a shelf book by book means listing its folders and downloading every
`book.json`, which is slow over a phone connection. The app avoids that where it
can. How it lists the shelf depends on whether a PlainShelf server or desktop
app also opens it; see
[below](#if-a-server-or-the-desktop-app-also-uses-the-shelf).

When neither does, the app reads the whole shelf **once**, the first time it
opens it, and keeps the list on the device. Later starts use that list. A book
added, removed, or renamed on pCloud appears only after **Update book list** in
the library's **⋯** menu, which also shows when the list was last updated.

**Update book list** always reads the shelf itself: it lists the folders and
downloads every `book.json` again, changed or not. On a large shelf that takes
about as long as the first time.

When pCloud cannot be reached, the app shows the last saved list and opens the
books you have downloaded.

### If a server or the desktop app also uses the shelf

A PlainShelf server or desktop app that opens the same shelf writes a copy of
its book listing to `app/book-cache-{writer-id}.json`. The Android app reads
that one file instead of every book, and while the app is open it checks for a
newer copy about once a minute. Nothing needs to be configured on the phone.

The list is as recent as that file, which the server or desktop app refreshes
about once an hour while it is in use. If the phone should see a change now,
either press **Settings → Shelves → Advanced settings → Mobile book cache →
Update now** on that machine, or use **Update book list** on the phone, which skips the file and
reads the shelf itself. See
[The exported book cache](../concepts/exported-book-cache.md).

A shelf kept on pCloud with no PlainShelf server anywhere has no such file, and
the app reads the shelf as described above.

Book *contents* are unaffected — opening a book always reads it from pCloud
unless the book has been downloaded for offline reading.

### What this mode does not have

- **No access token and no `protect_read`.** Those are server settings, and
  there is no server here. Access is controlled by the pCloud authorization
  alone.
- **No writing, ever.** Every mutating operation is refused by the client, on
  top of the read-only rules the Android client already applies.
- **Nothing to enumerate.** A server can offer several shelves; here the folder
  you named is the shelf. The device's own shelf list is unaffected — it can
  hold as many pCloud folders as you add.

Illustrations work here too: a source's `assets/` directory is part of the same
folder listing the shelf is read through, so a Markdown book shows its pictures
without an extra lookup.

Downloads, reading progress, read history, and reading time work exactly as for
a server shelf: they are stored on the device, kept separate per shelf entry,
and never written back.

## Read a shelf from another device

**Another device** reads a shelf that another PlainShelf shares on your network,
or a shelf folder on a WebDAV server, with no server of your own. It opens
read-only, and its books can be downloaded for offline reading. To scan, paste or
type in a share, and to reconnect one whose token or address changed, see
[Share shelves between devices](sharing-shelves.md#add-a-shared-shelf-on-android).

## Local shelves

A **local shelf** needs neither a server nor a network: it lives in the app's
private storage and is served by the PlainShelf server compiled into the app,
as the desktop client does. Add one under **Settings → Shelves → Add a shelf →
Local shelf**, give it a name, and it opens empty. Books are created, imported
from EPUB or text, edited and read as on the desktop, in airplane mode too.
Reading progress, read history, and reading time are kept on the device, as for
every other shelf.

A local shelf is deleted with the app, and removing it from the shelf list
deletes its books. **Export** on the shelf saves it as a zip through the system
file picker, and **Import from zip** makes a new local shelf from one; see
[Backup and restore](../backup-and-restore.md#android-local-shelf).

### Uninstalling

Local shelves are stored in the app's private files directory (see
[How local shelves are wired](../development/android.md#how-local-shelves-are-wired)),
which Android deletes on uninstall. The app guards against that in these ways, and syncs nothing automatically:

- The manifest sets `android:hasFragileUserData="true"`, so on Android 10 and
  later the uninstall dialog offers to keep the app's data. Kept, a reinstall
  finds every local shelf and its entry in the shelf list as they were.
- While the device has a local shelf, the shelf list says local shelves are
  deleted with the app and shows each one's last export time, or "Not backed up
  yet".
- With no shelf at all (a fresh install, or a reinstall without kept data) and
  no local shelf on disk, **Settings → Shelves** offers **Restore from a backup
  zip**, the same import as above, which then opens the restored shelf. **Skip**
  stores a flag in Capacitor Preferences and the offer does not come back.
  Preferences are excluded from Android backup, so the flag goes with an
  uninstall unless the data is kept.
- Google cloud backup leaves local shelves out (`local-shelves/` is excluded
  in `backup_rules.xml` and the `cloud-backup` section of
  `data_extraction_rules.xml`): PlainShelf does no cloud sync, and a shelf
  larger than Auto Backup's 25 MB quota would stop every later backup of the
  app. A restore from Google therefore brings no local shelf back, and
  **Settings → Shelves** offers the zip restore above.
- Device-to-device transfer (Android 12 and later) keeps them: it copies
  directly between phones, with a 2 GB limit instead of 25 MB; past it the
  transfer is refused, so export first. Preferences are excluded from both, so
  a transferred app finds local shelves with no entry for them. At startup it
  adds an entry for each and opens the first, instead of offering a restore.

Neither is a backup PlainShelf guarantees, and on Android 11 and lower a
transfer follows the cloud rules and leaves local shelves out too. To back up,
export each local shelf before uninstalling; to restore, pick the zip from that
first-launch offer or from **Import from zip** later.

## Share local shelves on the local network

Another device on the same Wi-Fi can read this phone's local shelves without an
exported zip; see
[Share from an Android phone](sharing-shelves.md#share-from-an-android-phone).
