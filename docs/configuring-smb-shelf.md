# Configure an SMB shelf file source

PlainShelf reads and writes shelf data through the local filesystem. To store a
shelf on an SMB/CIFS share, mount the share on the host first, then point the
shelf `lib_root` at the mounted directory.

!!! warning "Use a trusted private network"
    SMB is a network filesystem, not a public application protocol. Only mount
    shares from networks and servers you trust, and do not expose PlainShelf
    itself to untrusted networks without an authentication boundary.

!!! warning "SMB/NAS support is best-effort"
    PlainShelf works with an SMB/CIFS or NAS share that is already mounted as a
    local filesystem path, but a network mount is a slower and less predictable
    filesystem than a local disk. The settings on this page reduce that cost;
    they do not turn a shared network location into a coordinated multi-writer
    store. Keep a library you cannot afford to lose an edit from on a local
    filesystem shelf, with a current backup, and read [Scope](#scope) before you
    commit a library to a share.

## Scope

An SMB or NAS shelf is a local filesystem shelf whose files happen to sit on a
network mount. PlainShelf reads and writes it exactly as it does a local shelf,
so everything the on-disk format guarantees still holds — see [Compatibility
policy](concepts/compatibility-policy.md) for what the format promises across
upgrades. What a network mount does *not* add is any coordination or
change notification on top of that filesystem, so four things are not
guaranteed, whatever you set the intervals to:

- **One PlainShelf writes a shelf at a time.** A PlainShelf holds
  `app/library.lock` for as long as it has the shelf open, and a second one
  that tries to open the shelf fails after `lock_timeout`. That only works as
  far as the mount honors file locks, and SMB locking is unreliable enough that
  two PlainShelf processes on one shelf can still corrupt it (see
  [Before you start](#before-you-start)). Within one server, saving **Edit book
  details** is refused when the book changed after the form was opened, so
  the other edit is not overwritten; other edits to the same book, such as a
  cover or source text, are still last-writer-wins. See [Concurrent change
  handling](known-issue.md#concurrent-change-handling).
- **How soon an external change is seen.** A book added, moved, or removed on
  the share by anything other than this PlainShelf (another machine, a file
  manager, a sync client) appears on a timer, not at once, because a network
  mount sends no change notification PlainShelf could wait on. **Update book
  list** in the library's **⋯** menu is what forces a walk now; shortening the
  intervals below only narrows the window, it does not close it. See [Rescanning
  on demand](concepts/shelf-cache-and-io.md#rescanning-on-demand).
- **Automatic detection of an edit that leaves size and modification time
  unchanged.** Between full scans, whether a cached book is stale is judged from
  its `book.json` size and modification time, so an external edit that leaves
  both unchanged is not picked up by that check — and a sync client that
  preserves or normalizes timestamps makes that realistic rather than rare. A
  full scan reopens every `book.json` outright, so **Update book list** (which
  forces one) does catch such an edit; what a network mount does not give you is
  automatic, timely detection without that forced rescan. See [Shelf cache
  limitations](known-issue.md#shelf-cache-limitations).
- **Behavior while the share is flaky or offline.** A multi-step change is not
  atomic against a mid-operation outage: trashing a book renames its folder and
  then writes the trash record, and a connection dropped between the two can
  leave the book moved without that record. Each individual file write is still
  atomic (a temp file renamed into place, never a half-written file), and
  PlainShelf surfaces the error rather than continuing blindly, but it cannot
  roll every structural operation back cleanly over an unreliable mount. The
  book list can also still be served from the in-memory cache while the mount is
  unreachable.

None of these is a defect being worked toward a fix: they follow from a shelf
being plain files on a filesystem with nothing coordinating access to them.
Decide whether they are acceptable for a given library before you move it to a
share.

## Before you start

You need:

- An SMB share that the PlainShelf process can read and write.
- Acceptance that SMB/NAS support is best-effort in the sense set out under
  [Scope](#scope); keep an important library on a local shelf with a current
  backup.
- A stable mount point on the machine that runs PlainShelf.
- A directory on the share dedicated to one PlainShelf shelf.
- Exclusive access from one PlainShelf server process at a time. Running
  multiple servers against the same shelf can corrupt data.

PlainShelf creates and updates regular files such as `books/`,
`app/library.lock`, book metadata, source text, and temporary files inside
`lib_root`. See the [data model](concepts/data-model.md) for the shelf layout.

## 1. Prepare the SMB mount

Mount the share outside PlainShelf using your operating system or infrastructure
tooling, then verify that the PlainShelf process sees it as a normal local
directory. PlainShelf does not mount SMB shares itself and does not accept
`smb://` URLs as shelf roots.

Keep the mount stable across restarts, and choose a mount path that is available
before PlainShelf starts. For Docker deployments, mount the SMB share on the
Docker host first, then bind-mount that host path into the container.

## 2. Create a shelf directory on the share

Create a directory that PlainShelf can own and write to:

```bash
mkdir -p /mnt/plainshelf/default-shelf
```

If you are migrating an existing shelf, stop PlainShelf first, copy the entire
shelf directory to the share, and preserve the `books/` and `app/` structure.

## 3. Configure `lib_root`

Edit your PlainShelf config file and set the shelf `lib_root` to the mounted SMB
directory:

```yaml
app_conf:
  shelves:
    - id: default_shelf
      name: Default Shelf
      lib_root: /mnt/plainshelf/default-shelf
      scan_interval: 10m
      book_check_interval: 5m
      lock_timeout: 30s
```

For the cache behavior behind these settings, see [Shelf cache and disk
I/O](concepts/shelf-cache-and-io.md).

Every shelf key, with its type and default, is in the
[Configuration reference](reference/configuration.md#shelves). The ones that
matter for an SMB shelf are:

| Field | Purpose | SMB guidance |
|---|---|---|
| `lib_root` | Path to the shelf directory. | Use the local mount path, not an `smb://` or `//server/share` URL. |
| `scan_interval` | How often PlainShelf performs a full on-disk scan. | Increase this on large or high-latency shares to reduce network I/O. |
| `book_check_interval` | How often list operations check per-book metadata freshness. | Increase this when browsing feels slow over SMB. |
| `lock_timeout` | Maximum time to wait for the shelf file lock when the shelf is opened. | Keep a finite timeout so a lock that another machine still holds, or unreliable SMB locking, fails startup with an error instead of hanging. |
| `scan_cache` | Whether a scan may skip listing folders whose modification time has not changed. | Leave it on: it turns most of a scan's directory listings into single stats, which is exactly what SMB round trips make expensive. Turn it off only if the share does not update directory times. |
| `server_conf.write_timeout` | Maximum time for the HTTP server to write a response. | Increase this when large books transfer slowly over the network. |

## 4. Tune server timeouts for slow shares

If books are large or the network is slow, increase `server_conf.write_timeout`
so responses are not cut off mid-transfer:

```yaml
server_conf:
  addr: "127.0.0.1:20000"
  read_timeout: 60s
  write_timeout: 300s
```

## 5. Run PlainShelf

Start PlainShelf with the config file that points to the mounted share:

```bash
./plainshelf-srv -conf config.yaml
```

Then open the web UI and import or browse books as usual.

## Docker notes

When running PlainShelf in Docker, mount the SMB share on the Docker host first,
then bind-mount the mounted directory into the container:

```bash
docker run --rm \
  --name plainshelf \
  -p 127.0.0.1:20000:20000 \
  -v /mnt/plainshelf/default-shelf:/data/shelf \
  -v plainshelf-store:/data/store \
  ghcr.io/voilelab/plainshelf:latest
```

Avoid mounting SMB directly from inside the application container unless you
have a specific operational reason. Host-level mounts are easier to monitor,
remount, and secure.

## Troubleshooting

### PlainShelf cannot start or says the shelf is not writable

Confirm the user running PlainShelf can create, rename, and delete files in
`lib_root`:

```bash
touch /mnt/plainshelf/default-shelf/.write-test
mv /mnt/plainshelf/default-shelf/.write-test /mnt/plainshelf/default-shelf/.write-test-renamed
rm /mnt/plainshelf/default-shelf/.write-test-renamed
```

### Browsing is slow

Increase `scan_interval` and `book_check_interval`. SMB round trips can make
frequent metadata checks expensive, especially for large shelves.

### Books copied onto the share never appear

Press **Update book list** in the library's **⋯** menu first; within
`scan_interval` PlainShelf has not looked yet.

If they still do not appear, and appear only after restarting the server, the
share may not be updating directory modification times — some gateways do not.
Set `scan_cache: off` on the shelf and delete `app/scan-cache.json`. See [Shelf
cache and disk I/O](concepts/shelf-cache-and-io.md#scan_cache).

### The book list shows directories the NAS created

Directories such as `@eaDir`, `#recycle`, `$RECYCLE.BIN` and `lost+found` are
skipped by default, together with anything whose name starts with a dot. If your
share carries another one, such as a snapshot directory or a thumbnail cache,
add it under **Settings → Shelves → Advanced settings → Skipped directories**,
which applies at once. That list is saved as `shelf.json` at the shelf root,
which you can also write by hand and then restart. The list replaces the defaults, so keep the ones
you still need:

```json
{
  "schema_version": 1,
  "scan": {
    "ignored_dirs": [
      { "name": "@eaDir" },
      { "name": "#recycle" },
      { "name": "$RECYCLE.BIN" },
      { "name": "lost+found" },
      { "name": "@Snapshot" }
    ]
  }
}
```

See [Choosing the list for one
shelf](concepts/folders.md#choosing-the-list-for-one-shelf).

### Requests time out while opening large books

Increase `server_conf.write_timeout`, and verify the SMB mount is healthy from
the host with normal file copy commands.

### Lock errors or hangs

A PlainShelf that opens a shelf for writing holds `app/library.lock` until it
closes the shelf, and records who it is in `app/library-lock-holder.json`: the
host name, process ID, and time it took the lock. A second PlainShelf that
cannot take the lock within `lock_timeout` refuses to open the shelf and says
which case it is in:

| Message starts with | What it means | What to do |
|---|---|---|
| "the shelf is open in another process", naming this computer's host name and "Close that PlainShelf" | Another PlainShelf on this computer has the shelf open. | Close that server or desktop app, then open the shelf again. |
| "the shelf is open in another process", naming another host and "Close PlainShelf on that machine" | A PlainShelf on another machine has the shelf open, or had it open and its lock outlived it. | Close PlainShelf on that machine. If it no longer runs PlainShelf, the network drive may still hold its lock: handle it as a stale lock (next row). |
| "the shelf lock is probably stale" | The recorded holder ran on this computer and has exited, but the lock is still held. A network drive can keep a lock after the client that took it is gone, for example after a crash or a dropped connection. | Wait for the drive to drop the old connection, or end that session on the NAS or file server (its list of open files or SMB sessions), then open the shelf again. |
| "the shelf is locked by another process" | The lock is held and no holder record could be read. | Close any other PlainShelf using this shelf, then open it again. |
| "the shelf is already open in this PlainShelf" | Two shelves in one configuration point at the same folder. | Remove one of them. |
| "the shelf's filesystem does not support file locks" | The mount rejected the lock request itself. | Mount the share with lock support, or set `lock_mode: none` and make sure only one PlainShelf ever writes to this shelf. |

PlainShelf never takes over a lock that another process holds, and it does not
offer a way to. Do not delete `app/library.lock` or the holder record to get
past this error: while the other process still has the shelf open, both would
then write to it.

Keep `lock_timeout` set to a finite duration such as `30s` so lock problems fail
with an error instead of hanging forever.

#### Check that the mount carries locks between machines

A lock only protects the shelf if the mount passes it to the file server, so
that another machine sees it. Some mounts keep locks on the client: on Linux,
for example, a CIFS mount with the `nobrl` option does not send byte-range locks
to the server. PlainShelf cannot detect this, so check it on your own mounts:

1. Open the shelf in PlainShelf on machine A.
2. On machine B, with the same share mounted, start a second PlainShelf with
   `lib_root` pointing at the same directory.
3. Machine B should refuse to open the shelf with "the shelf is open in another
   process". If it opens the shelf instead, the mount does not carry locks
   between the machines: never run PlainShelf on both at once.

Repeat the check after changing mount options or the NAS's SMB settings.
