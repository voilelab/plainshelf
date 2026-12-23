# LAN share pairing code design record

**Decided on 2026-12-19 (Asia/Taipei), implemented in the desktop share
(`desktop/lan_share_pair.go`) and the Android import (`internal/lanshare/pair.go`).**
This record fixed the security boundary of the pairing endpoint before any code
was written, so the implementation and its review can be checked against it
line by line.

## Requirement

A phone without a camera cannot scan the desktop's share QR code. Today it can
only type the address and the token by hand, or receive the desktop's **Copy
share text** through some other channel, and that text contains the token. A
pairing code lets the phone type a short number the desktop shows and receive
the same v1 payload the QR code holds.

Every request to the read-only WebDAV export carries the bearer token. The
pairing endpoint answers a request that carries no token, and its answer is the
token. It is the first unauthenticated entry point on that listener, which is
why it is decided here first.

## Decisions

| Item | Decision | Reason |
|---|---|---|
| Who serves it | The desktop app's **Share on local network** listener only. Not the Android share, not `plainshelf-srv`'s `dav_export`. | The desktop is the sharing side in the case being solved. The Android share has no pairing UI, and `plainshelf-srv` has no screen to show a code on. |
| Listener | The same `http.Server` and port as `/dav/`. | The receiver already knows that address, from the share's mDNS listing or typed by hand. A second port would mean a second firewall prompt and a second address to type. The listener exists only while sharing is on, so the endpoint does too. |
| Path and method | `POST /pair`, outside the `/dav/` prefix. The code goes in a JSON body, `{"code":"123456"}`, limited to 1 KiB. | A body keeps the code out of the URL, and so out of history, proxies and access logs. |
| Who starts a pairing | Only a **Pair a new device** button in the desktop app, through a Wails binding. No HTTP route starts, extends or lists one. | The same rule as the share switch: nothing on the network can open the entry point. |
| Code | Six decimal digits, drawn uniformly with `crypto/rand`; shown as `123 456`. | Typed on a numeric keypad and easy to read aloud. Strength comes from the attempt limit, not the length. |
| Lifetime | Three minutes from when the button is pressed, with a countdown on the desktop. | Long enough to type an address by hand as well as the code; short enough that an unattended code does not sit open. |
| Single use | A correct code is spent at once, before the answer is written. | A replayed request finds no pairing. |
| Wrong attempts | Five wrong codes per pairing, counted together for every sender. The fifth voids the code: the endpoint returns to `404`, and the desktop shows that the code was voided after too many wrong attempts. A new pairing needs the button again. | A count per sender address is evaded by changing address on the LAN. Voiding rather than locking out tells the owner something tried, and only the owner can start a new round. |
| Codes at once | At most one. Pressing the button again replaces the current code and its attempt count. | One code, one count, so the bound below holds. |
| Cancelled by | Success, expiry, the attempt limit, turning sharing off, changing the address, **Replace token**, and quitting the app. | Each of these changes what the payload would contain or ends the share. |
| Answer | `200` with the current v1 payload (`Payload` in `internal/lanshare/payload.go`, the same JSON as the QR code and **Copy share text**), `Content-Type: application/json`, `Cache-Control: no-store`. | No new format version: the phone feeds it through the same parse, preview and import path as a scanned code. |
| Token | Pairing does not rotate the token. The phone receives the token in use at that moment. Revoking it is still **Replace token**. | Rotating on each pairing would cut off every device paired before. |
| Desktop feedback | After a success the panel shows that a device paired and its remote address. | An unexpected pairing is visible to the owner, who can then replace the token. |

### Answers on `/pair`

| State | Answer |
|---|---|
| No pairing in progress (never started, used, expired, voided, cancelled) | `404`, whatever the method, headers or body. Indistinguishable from a listener with no such route. |
| Pairing in progress, request not acceptable (see below) | `404`, and the attempt count is not touched. |
| Pairing in progress, not `POST` | `405` with `Allow: POST`. |
| Pairing in progress, wrong code | `403`. The number of attempts left is not disclosed. |
| Pairing in progress, correct code | `200` with the payload; the code is spent. |

A request is not acceptable when its `Host` is not an IP literal, when it
carries an `Origin` header, or when its body is not a JSON object with a
`code` string. The phone's request is made by Go through the `LocalShelf`
plugin, so it sends an IP address as `Host` and no `Origin`.

- **`Host`:** a DNS rebinding attack needs a domain name of its own, the same
  reasoning as `local_token`'s check (see
  [DNS rebinding and the `Host` check](../../deployment-and-threat-model.md#dns-rebinding-and-the-host-check)).
  `/dav/` now checks `Host` too and also accepts the desktop's own mDNS name;
  `/pair` stays at IP literals only, which is stricter than `/dav/`, never
  looser.
- **`Origin`:** a browser page can send a `POST` it cannot read the answer to;
  refusing any request with an `Origin` keeps browsers out entirely, and the
  endpoint sends no CORS headers.

Attempts are counted and the code compared under one lock, so parallel
requests cannot exceed the limit; the comparison is constant time.

## Guessing bound

An attacker on the LAN who knows a pairing is in progress gets five guesses at a
uniformly drawn six-digit code before it is voided:

    P(success per pairing) = 5 / 10^6 = 5 × 10⁻⁶

The attacker cannot start a pairing, so each round costs the owner a button
press, and a voided code is reported on the desktop. Even an owner who pairs a
device a hundred times under constant attack stays below 5 × 10⁻⁴ in total.

## Where the code never appears

- Not in a URL: no path segment, no query, no fragment.
- Not in a log line, on either side. The desktop may log that a pairing started,
  succeeded, expired or was voided, and the remote address, never the code or the
  request body. The phone does not log the request body or the payload.
- Not in the share's mDNS TXT record, and not in the tray menu or a notification.
- Not in the QR code or **Copy share text**.

## Threats and what is accepted

- **Sniffing.** Over plain HTTP anyone on the same network segment can read the
  code and the token in the answer. That is the same exposure the token already
  has on every `/dav/` request, and the export already belongs on a trusted
  network only.
- **Burning the code.** Anyone on the LAN can spend the five attempts and void a
  code. That is accepted: it denies a pairing, not data, and it tells the owner
  someone is trying.
- **A man in the middle.** Out of scope. Public-key exchange or comparing a
  short authentication string would defend against it, but the threat model
  already trusts the LAN, and the cost far exceeds the gain.

## Alternatives rejected

| Option | Why not |
|---|---|
| A separate pairing port | A second firewall prompt and a second address to type, for no gain in isolation: both serve the same token. |
| A longer or alphanumeric code | Harder to type on a phone; the attempt limit already bounds guessing. |
| Limiting attempts per sender address | Evaded by changing address on the LAN. |
| A new payload format for pairing | The v1 payload already carries everything, and the phone already parses it. |
| Rotating the token on each pairing | Cuts off every device paired before. |
| Bluetooth, NFC or Wi-Fi Direct | New native permissions and platform differences, while a typed code already covers the camera-less case. |

Related records: [Desktop LAN sharing](desktop-lan-sharing.md) for the export
itself, and the
[read-only WebDAV export](../../deployment-and-threat-model.md#the-read-only-webdav-export)
in the threat model.
