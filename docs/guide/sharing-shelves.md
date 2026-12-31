# Share shelves between devices

One PlainShelf can let another read its shelves over your home network, with no
server to set up. The reading device can browse, read and download books. It can
never change them.

| Device | Can share its shelves | Can read a shared shelf |
|---|---|---|
| Desktop app | [Yes](#share-from-the-desktop-app) | [Yes](#add-a-shared-shelf-on-a-desktop) |
| Android app | [Its local shelves](#share-from-an-android-phone) | [Yes](#add-a-shared-shelf-on-android) |
| Server or Docker | Yes, with [`dav_export`](../reference/configuration.md#dav_export) in the config file | Yes, with a [`source` block](../concepts/shelf-sources.md#the-source-block) |

The desktop and Android apps can also read a shelf folder from any WebDAV
server, such as a NAS.

!!! warning "Share only on a network you trust"
    The connection is plain HTTP, so anyone who can watch the network can read
    the token and the books. The token, the QR code and the copied text each let
    whoever has them read the shared shelves: keep them out of public
    screenshots, logs and messages. If one gets out, press **Replace token** or
    turn sharing off. See
    [the threat model](../deployment-and-threat-model.md#the-read-only-webdav-export).

## Share from the desktop app

1. Open **Settings → Shelves → Share on local network** and turn on **Share
   selected shelves read-only**. The first time, your operating system may ask
   whether PlainShelf may accept incoming connections; allow it on private
   networks only.
2. Tick the shelves to share. Until you tick one, nothing is shared.
3. If the computer is on more than one network, choose the address to use.
4. Connect the other device in one of these ways:

    | Way | When to use it |
    |---|---|
    | QR code | The other device is a phone with a camera |
    | **Copy share text** | Another desktop, or a phone without a camera. Send the text to it any way you like |
    | **Pair a new device** | A phone without a camera. It shows a six-digit code to type there |
    | Address and token | Typing them in by hand. Click the token to show it |

Then follow [Add a shared shelf on a desktop](#add-a-shared-shelf-on-a-desktop)
or [on Android](#add-a-shared-shelf-on-android).

A pairing code works once and expires after three minutes. Five wrong attempts
void it, and so does turning sharing off, changing the address, replacing the
token or quitting the app. Press **Pair a new device** again for a new one. The
panel shows the address of a device that paired.

Ticking other shelves, replacing the token or changing the address changes the
QR code and the text, so scan or copy them again afterwards.

### When sharing runs

Sharing stays on until you turn it off, and starts again with the app. Turn it
off when you are finished. Turning it off cuts transfers in progress. If the
chosen address is gone at the next start, the page says why sharing is not
running.

On macOS:

- A PlainShelf icon sits in the menu bar while sharing runs. Its menu lists the
  shared shelves and the address, and offers **Copy URL**, **Stop Sharing** and
  **Open PlainShelf**. Closing the last window still quits the app and stops
  sharing.
- **Keep this Mac awake while sharing**, off by default, stops the Mac from
  sleeping when idle. The display can still turn off, and closing a laptop's lid
  still puts it to sleep unless it is on power with an external display.
- macOS may ask to let PlainShelf find devices on the local network. If you
  refuse, sharing still works, but other devices do not find it by themselves.

## Share from an Android phone

Only [local shelves](android-app.md#local-shelves), the ones kept in the app, can
be shared.

1. Connect the phone to Wi-Fi. Sharing does not start on mobile data or while
   the phone is a hotspot.
2. Open **Settings → Shelves → Share on local network**, tick the shelves, and
   tap **Start sharing**.
3. On the other device, scan the QR code, or enter the address and token. Tap
   the token to show it.

A notification with a **Stop** button stays while sharing runs. Sharing stops by
itself after 30 minutes without a read, or when the Wi-Fi network changes or
drops; the notification says why. It does not start again by itself, and the
ticks are not remembered. The token is, so a device that saved it keeps working
the next time you share.

## Add a shared shelf on a desktop

To add every shared shelf at once:

1. In **Settings → Shelves → Add a shelf**, choose **Paste QR content to add them
   all**.
2. Paste the text from **Copy share text** and click **Preview shelves**. The box
   takes text, not a picture of the QR code.
3. Check the names and addresses, then click **Import shelves**.

To add one shelf by hand, or a shelf on a WebDAV server, choose **Another
device** instead:

1. Pick **Another PlainShelf** or **WebDAV**.
2. Enter the address of the shelf folder, the one that holds `books/`. For
   another PlainShelf it is `http://<address>:20001/dav/<shelf id>/`, as its share
   page shows.
3. Enter the token. A WebDAV server takes an account and a password or token,
   if it needs them.
4. The dialog shows how many books it found. Choose **Add shelf**.

The sidebar's shelf menu marks the shelf **Remote**, with the host it comes from.

## Add a shared shelf on Android

To add every shared shelf at once, choose **Scan or paste a LAN share to add them
all** under **Settings → Shelves → Add a shelf**. Then do one of these:

- **Scan:** tap **Scan a LAN share QR code** and allow camera access.
- **Paste:** paste the text from **Copy share text** and tap **Preview shelves**.
  The text holds the token, so delete the message you sent it in afterwards.
- **Pair:** press **Pair a new device** on the desktop. On the phone, under **Or
  pair with a code**, choose the share from the list or type its address, enter
  the six-digit code, and tap **Pair**. If the app says nothing is waiting, the
  code expired, was used or was voided: ask the desktop for a new one.

Check the names and addresses, then confirm **Import shelves**. **Open imported
shelf** opens the last one added.

To add one shelf by hand, or a shelf on a WebDAV server, choose **Another
device** and fill in the form as [on a desktop](#add-a-shared-shelf-on-a-desktop).
For another PlainShelf, the form also lists shares it finds on the same Wi-Fi.
Choosing one fills in the address up to `/dav/`; add the shelf ID that the
sharing device shows.

## What importing does

- Previewing scanned or pasted text saves nothing and does not connect. The
  exception is [reconnecting](#reconnect-after-the-token-or-address-changed) at a
  new address, which contacts it to compare books.
- Each shelf is checked before it is saved. One that fails is not saved, and the
  others are still added. Import again to retry the failed ones.
- A PlainShelf shelf already on the list at the same address is not added twice.
  It keeps its name and downloads and gets the new token, once the check accepts
  it. The preview marks it as replacing the token.
- A share at a different address is added as another shelf. To move the shelf you
  already have, [reconnect](#reconnect-after-the-token-or-address-changed) it
  instead.
- Tokens and passwords are kept in the device's secure storage, never in the
  shelf list. See
  [Where credentials live](../deployment-and-threat-model.md#where-credentials-live).

## Read while the other device is off

A book you download stays readable when the other device is off or you are on
another network. On the desktop, use **Download to device** on the book's page,
and **Remove download** to delete the copy. On Android, see
[Shelf access and offline reading](android-app.md#shelf-access-and-offline-reading).

Books you have not downloaded stay in the list, but cannot be opened until the
other device is back.

Removing a shared shelf from the list deletes its downloaded books from this
device, unless another shelf on the list has the same address and account.
Nothing changes on the sharing device.

## Reconnect after the token or address changed

When the sharing device replaces its token or gets a new address, the shelf stops
updating. Choose **Reconnect** next to it in **Settings → Shelves**. If the token
was refused, the library shows the same button. Restarting the sharing desktop
app does not change the token.

Then give the new details as when adding: paste the share text or enter them by
hand on the desktop; scan, paste or pair on Android. A WebDAV shelf takes its
address, account and password instead.

The shelf keeps its name, reading positions and history. The new connection is
checked first; if the check fails, nothing changes.

At a new address, PlainShelf compares the books there with those last seen on
the shelf, so that you do not connect to a different one by mistake:

| What the new address shows | Result |
|---|---|
| The same token and shelf ID (PlainShelf shares only) | The same shelf. The desktop updates it; Android asks you to confirm the address |
| A new token, and at least half of the books | Asks you to confirm |
| No books to compare, on either side | Asks you to confirm |
| A new token, and fewer of the books | Refused as another shelf. Add it as a new one |

A shelf copied whole to another computer holds the same books, so PlainShelf
cannot tell the copy from the original.

On the desktop, an address that another shelf on the list already uses is
refused.

On Android:

- One share text updates every saved shelf that the share lists at the same
  address. At a new address, reconnect the shelves one by one.
- Reading positions and statistics already kept for the new address are merged:
  each book keeps its later position, and reading time on the same day adds up.
- Nothing changes when the phone already has downloaded books for the new
  address. Open that shelf, or remove its downloads, and try again.
- Editing a shelf's address by hand moves neither downloads nor reading data. Use
  **Reconnect** instead.

## When it does not connect

| What you see | What to check |
|---|---|
| The other device cannot connect at all | Both are on the same network, sharing is on, and the firewall allows PlainShelf |
| The share is not in the list on Android | Some networks stop devices from finding each other. Type the address, or scan or paste the share |
| The token is refused | It was replaced. [Reconnect](#reconnect-after-the-token-or-address-changed) the shelf |
| `421` with a host name in the address | Use the IP address. A desktop share also answers to `<computer name>.local`; an Android share answers only to its address |
| No QR code, but a message that it is too large | A QR code holds only so much, and many shelves or long names exceed it. On the desktop, use **Copy share text**, or share fewer shelves |
| A desktop shelf was skipped at startup | Its keychain was locked or the source was unreachable. Fix that and choose **Retry** in **Settings → Shelves**. If the secret is gone, choose **Reconnect** |

## Technical details

You do not need this section to share a shelf. The reasons behind the design are
in the [desktop LAN sharing](../development/design/desktop-lan-sharing.md) and
[pairing code](../development/design/lan-share-pairing.md) design records.

### What the share serves

Both apps open the server's read-only WebDAV export,
[`dav_export`](../reference/configuration.md#dav_export), for the ticked shelves
only. Each shelf is at `http://<address>:20001/dav/<shelf id>/`, and every
request must send `Authorization: Bearer <token>`.

| Request | Answer |
|---|---|
| Missing or wrong token | `401` |
| A shelf that is not ticked or does not exist | `404` |
| Any write | `405` |
| A host name that is not the share's own | `421` |
| `POST /pair` on a desktop share while no pairing code is waiting | `404` |

The share binds one local IPv4 address, never `0.0.0.0`.

### Finding shares on the network

While it runs, a share is announced over mDNS as `_webdav._tcp`, with the TXT
records `app=plainshelf` and `path=/dav/`. The desktop's announcement is named
`PlainShelf (<computer name>)`. It carries no token and no shelf. The Android
form searches only while it is open.

### Where the settings are kept

| Client | Files |
|---|---|
| Desktop | `lan_share.json` (the switch, the ticked shelves, `keep_awake`, and an optional `port`) and `lan_share.token`, in the app data directory |
| Android | `<files dir>/local-shelves/lan_share.token`, excluded from Android backup |

These hold the token this device gives out. Tokens for shelves it reads are
stored separately, in the keychain or Android Keystore.

### The QR code format

The QR code and **Copy share text** hold the same JSON, and its shape is a promise
between devices:

```json
{
  "v": 1,
  "url": "http://192.168.1.20:20001/dav/",
  "token": "…",
  "shelves": [
    {"id": "default_shelf", "name": "Default Shelf", "url": "http://192.168.1.20:20001/dav/default_shelf/"}
  ]
}
```

- `v` is the format version. A reader must refuse any value other than `1`
  instead of guessing at the fields.
- `shelves` lists the ticked shelves in the order of the shelf list, and is `[]`
  when none is ticked. Each `url` opens that shelf on its own. The root `url`
  lists nothing and answers `404`.
- `token` is the only place the token appears; it is never in a URL.

Both apps read it with the same parser (`internal/lanshare`). It refuses the
whole text on an unknown version, a missing field, or an address that is not
HTTP(S), carries user info, a query or a fragment, or has a different origin from
the root `url`.
