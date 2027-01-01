# Shelf layout versioning decision record

**Decision: PlainShelf does not introduce a shelf-level manifest.** There is no
`layout_version` in `app/shelf.json` or anywhere else. A layout change is
detected by looking at what is on disk, and its cross-version consequences are
communicated in the release notes, not enforced by a version guard.

What counts as a layout change, and what that means for a shelf, is in
[Data format versioning](../../concepts/data-format-versioning.md#shelf-layout-changes-are-not-versioned).

## Why

PlainShelf has made two layout changes so far, and neither used a manifest. The
earlier one, book folders changing extension from `.novl` to `.bookpkg`, was a
hard cut: no code detects `.novl` today, so an existing shelf was expected to be
renamed out-of-band rather than migrated at runtime. The later one, renaming
`.trash/` to `trash/`, is the model this policy follows: `migrateLegacyTrash`
(`shelf/trash.go`) decides entirely by whether `.trash/` exists, consulting no
marker and writing none, and it moves nothing destructively.

A manifest was rejected deliberately. It would be the first file under `app/`
that could not be thrown away and rebuilt, breaking the rule that [everything
under `app/` is disposable](../../concepts/data-model.md#app). It would have to
live outside `app/`, or carve out a documented exception with its own rebuild story, to hold a
single integer that changes very seldom. At that frequency the manifest costs
more than it saves.

## `shelf.json` is not that manifest

A shelf may carry a [`shelf.json`](../../concepts/data-model.md#shelfjson) at its
root, and it does not reverse the decision above. It holds settings the user chose (which
directories the scanners skip and which folders are adult content), and nothing
reads it as a statement about the shelf's shape:

- It is optional, and a shelf without one is not an older shelf. Absent means
  "the defaults", not "an earlier layout".
- PlainShelf writes it only when you save the skipped-directory list in
  **Settings**, never to record or migrate a layout.
- Its own `schema_version` versions *its own contents*, exactly like
  `book.json`'s — it is a file-format marker for one file, not a layout marker
  for the shelf. Renaming a top-level directory would still be detected by
  looking for that directory, not by reading a number here.

If a layout version is ever wanted, it still has to be argued for on the terms
above; the presence of a settings file at the shelf root is not that argument.

## What this costs

Presence detection instead of a manifest is not free:

- **A shelf's layout generation is not readable from its data.** You cannot open
  a shelf and learn which layout it is on; you infer it from which directories
  are present. There is no layout equivalent of the `schema_version` you can read
  off a file.
- **Each layout change grows its own bespoke detection.** Like `.trash/`, every
  future one adds a one-off condition keyed on some directory existing, and none
  is self-describing. That tax rises with the number of such changes.
- **There is no write-refusal guard for the layout.** The per-file guard that
  stops an older build from clobbering a newer `book.json` has no layout
  analogue: an older build meeting a newer directory shape has no version to
  refuse on. Downgrade and cross-version behavior can therefore only be
  *communicated*, through a pull request labelled `breaking`, never *enforced*.

What makes the trade acceptable today: layout changes are rare. There have been
two in the project's history (`.novl` to `.bookpkg`, then `.trash/` to
`trash/`), and each is a one-way startup migration that must be idempotent and
destroy nothing. Going forward this policy requires every layout change to be a
pull request labelled `breaking` whose title states its cross-version effect, as
the `Breaking (pre-1.0)` entry for renaming `.trash/` to `trash/` did. If that
frequency ever rises enough that the bespoke conditions become a burden, revisit
this decision (an `app/`-external manifest is the escape hatch), but that is a
future call made on evidence, and taking it would not retrofit any existing
shelf. A shelf carrying no layout marker is not one waiting to be upgraded; it
is the only kind there is.
