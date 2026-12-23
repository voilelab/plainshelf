# Logs

PlainShelf writes one log file per day and keeps them under the log directory
its configuration names. The desktop app writes to
`<user config dir>/PlainShelf/logs`; a server writes to the `dir` under
`log_file` in its config file.

## Reading a log

Open **Settings → Logs** in the sidebar's admin section to pick a log by name
and date.

The page shows the **end** of the file, not all of it. A log file grows for as
long as the day lasts, and every HTTP request adds a line, so a busy day can
leave a file far larger than a browser can render at once. When the page is
showing only part of a file it says so above the content, and **Load more**
reaches further back.

## Reporting a problem

A request that passes the security check gets a request number in the
`X-Request-Id` response header. An error answered with a JSON error body repeats
that number as `incident`; an error answered as plain text, such as an
unsupported cover type, has the header but no `incident`. The number is eight
characters long and avoids the characters people mix up when reading a number
aloud: no `0`, `O`, `1`, `I` or `L` appears in one.

A request the security check refuses has no number at all. That covers `401
unauthorized` for a missing or wrong token and `403 FORBIDDEN_ORIGIN` for a
request from a page the server does not trust. A refused origin is logged as a
warning once per origin, naming the origin and
`app_conf.security.allowed_origins`; a missing token is not logged. For those,
report the time, the route (the method and path, such as `GET
/api/shelves`), and the HTTP status instead; the browser's developer tools show
all three.

Include that number in a
[bug report](https://github.com/voilelab/plainshelf/issues/new?template=bug_report.yml),
which has a field for it. Searching a log file for it finds the line for that
request. For a failure the server did not expect, and for a known `503` such
as an unreachable shelf source, that line also carries the route, the shelf,
and the underlying error the response itself withholds. Background work (a batch move, emptying the trash, fingerprinting) is
logged under the number of the request that started it, so one number covers the
whole operation.

When a failure has a number, it is on screen: a small **Error reference**
notice appears in the corner of the window with a **Copy** button, so a report
can quote it without opening developer tools. A refusal (an HTTP 4xx, such as
deleting a folder that is not empty) raises no notice: the page already says
what went wrong, and the number stays in the response for anyone who looks. Nor
does a shelf source that cannot be reached or refuses its credential, such as a
WebDAV server that is switched off: that is the source's state, not a fault, and
the page says what to check. A failure the interface raised on
its own, such as a bug in a page or a pCloud shelf read, where there is no
server to ask, is given a number of the same shape with a `c-` prefix. Nothing
in a server log matches one of those, and the prefix is there to say so.

If the app fails before its first page appears, it shows **PlainShelf could
not start** with the error underneath and a **Reload** button instead of an
empty window. That error has no number; quote its text in the report.

Numbers are also only useful while the log that holds them still exists, so
report a problem before the retention window below expires, or copy the log
file aside.

## Retention

Rotated log files are deleted once they are older than the retention window.
**Nothing else deletes them**, so without a window a log directory grows for as
long as the application is installed.

The default window is **30 days**. Change it in **Settings → System → Logs**:

- A number of days: files older than that are deleted.
- `0`: no log file is ever deleted.

Deletion happens when the log rotates, the first time the application writes a
log line on a new day, so an application that is not running deletes nothing,
and one that has been idle for a while cleans up when it next writes. A change
saved from the settings page applies to the next rotation; there is no need to
restart.

Only files the log page itself lists can be deleted: a file is a log file when
it sits directly in the log directory and its name is the configured prefix, a
`YYYY-MM-DD` date and `.log`. Anything else in that directory, including
subdirectories and symbolic links, is left alone.

A server can seed the window from its config file:

```yaml
app_conf:
  logger:
    log_file:
      type: filename_rotate
      dir: ./logs
      prefix: root
      retention_days: 30   # 0 keeps every file
```

A value saved from the settings page takes precedence over the config file.
Deleting the saved value reverts to the config file, and then to the built-in
default of 30 days. The desktop app has no config file, so the settings page is
the only place its window is set.
