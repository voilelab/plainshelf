# Book write ordering

**Proposed on 2026-12-19 (Asia/Taipei). Not implemented.** This record maps how
a write to one book travels between the HTTP handlers, the shelf, and the book
package today, lists the defects that ordering causes, and proposes where each
guarantee should live. It follows
[the `revision` precondition (#1000)](https://github.com/voilelab/plainshelf/pull/1000),
whose review found that a refused save could still move the book (PSW-297).

## Current ordering

Three layers take part in a book write, and each holds its own locks:

| Layer | Role in a write | Locks |
|---|---|---|
| `server` handlers | Look the book up, then call the mutating methods on it in sequence | `sourceHandlers.pageEdits`, one mutex for every page-list edit on every shelf |
| `shelf.Shelf` | Book cache, moves, copies, trash, folders | `shelfLock` on `app/library.lock`; the `bookCache` RWMutex |
| `bookpkg.Book` | Reads and writes one book's `book.json`, cover and sources | `metaMu` for the in-memory metadata; `writeMu`, which makes `SetMetaAt` compare and write as one step |

`PATCH /books/{id}` with `folder` and `revision` runs as:

```text
handler
 ├─ Shelf.GetBookListing    shelfLock (shared) → *Book from the cache → release
 ├─ Book.CheckRevision      no shelf lock
 ├─ Shelf.MoveBook          shelfLock (exclusive) → rename → opens a new *Book → release
 └─ Book.SetMetaAt          the new *Book's writeMu → compare → write book.json
```

The shelf hands the handler a live `*Book`, and every later step happens
outside any shelf-held lock. Which layer guarantees that a write is consistent
therefore differs by step.

## Defects

Each item below was traced in the code; the first was reproduced.

1. **`shelfLock` does not exclude goroutines of one process.** `Shelf` keeps a
   single `flock.Flock` (`gofrs/flock` v0.13.1) for its lifetime. `Flock.Lock`
   returns at once when that instance already holds the lock, so a second
   goroutine enters a section the first still holds. Creating, moving,
   trashing and restoring books in one server are therefore not serialized,
   although `docs/known-issue.md` (Concurrent change handling) states they are.
2. **An in-process reader releases a writer's cross-process lock.** `GetBook`
   and `GetBookListing` take `shelfLock.RLock`. On the instance that holds the
   exclusive lock, `flock(LOCK_SH)` converts it to shared, and the reader's
   `Unlock` releases it entirely while the writer continues. Reproduced with a
   second `flock.Flock` on the same path, which, like another process, has its
   own open file description: it could take the write lock while the first
   writer had not finished. `internal/lockedfile` avoids both defects by opening
   a new `Flock` for every acquisition.
3. **The handler composes a multi-step write.** Check, move and write are three
   calls with no common lock, so a write between the check and the move lets a
   refused save keep its move (PSW-297).
4. **A `*Book` is not a stable identity.** The cache replaces the object after a
   move or when `book.json` changed on disk. `writeMu` belongs to the object, so
   two requests holding different objects for one book ID are not serialized
   against each other.
5. **The same precondition pattern lives in two layers.** The page-list `md5_hash`
   check is guarded by a handler mutex shared by all books on all shelves;
   the `book.json` `revision` check is guarded by `bookpkg`'s per-object mutex.
6. **A write through a `*Book` from before a move fails.** Its folder path no
   longer exists, so `WriteFileAtomic` cannot create its temporary file.
7. **The batch series edit is an unguarded read-modify-write.**
   `bookBatchTask.setSeries` reads the metadata, sets `Series` and writes it
   back with `SetMeta`, overwriting an edit made in between.

## Proposed principle

The shelf owns every invariant and every lock. A handler translates HTTP into
one shelf call and the result back into HTTP. One operation is one call. The
unit of concurrency is the book ID, not a `*Book` object.

### Locks

| Lock | Scope | Purpose |
|---|---|---|
| Structural `sync.RWMutex` on `Shelf` | One process | Serializes moves, copies, trash and folder edits within the server |
| `app/library.lock` | Across processes | Taken only by the holder of the structural lock, never re-entered, so an in-process reader cannot downgrade or release it |
| Per-book-ID lock on `Shelf` | One process | Serializes writes to one book regardless of which `*Book` a caller holds |

Acquisition order is fixed: structural, then `library.lock`, then the book ID.
`bookpkg.Book.writeMu` and `sourceHandlers.pageEdits` are removed once their
callers go through the book-ID lock.

### Writes by book ID

A write names the book by ID and carries its preconditions, for example:

```go
type BookUpdate struct {
	BaseRevision *string
	Folder       *FolderPath
	Apply        func(*BookMeta)
}

func (s *Shelf) UpdateBook(bookID string, update BookUpdate) (BookSnapshot, error)
```

Inside, the shelf takes the locks, loads the current book, checks the revision,
moves the folder, writes `book.json`, updates the cache, and releases the locks.
A refused precondition returns before anything is written. Covers, the current
source, source content, page lists and the batch series edit follow the same
shape, each with the precondition it needs.

### Reads as snapshots

Reads return a copy of the metadata, the folder and the revision instead of a
live `*Book`. A caller then has nothing to write through, which closes defects
4 and 6 by construction. This is the largest change and can come last.

### Alternative: split the composite request

Disallowing `folder` and `revision` in one `PATCH`, and moving books only
through a separate endpoint, removes the composite operation behind defect 3
without the book-ID lock. It does not address defects 1, 2, 4, 5 or 7, and it
changes the public API.

## Migration

Each step ships on its own:

1. **Fix `shelfLock`.** Put an in-process lock in front of `library.lock` and
   stop re-entering the shared `Flock`. Turn the two reproductions above into
   regression tests, and correct `docs/known-issue.md` if the guarantee it
   states still differs. Defects 1 and 2.
2. **Add the per-book-ID lock** and move the `revision` check, the move
   precondition and the `book.json` write into `Shelf.UpdateBook`. This
   supersedes PSW-297. Defect 3.
3. **Route the other book writes through the shelf by ID**: cover, current
   source, source content, page lists, batch series. Remove `writeMu` and
   `pageEdits`. Defects 5 and 7.
4. **Optionally return snapshots from reads.** Defects 4 and 6.

## Open questions

- **What `library.lock` is for.** If a second server on one shelf is only to be
  detected and refused, the lock can be held for the process lifetime and the
  per-operation locking becomes purely in-process. If it should serialize
  writes across processes, `book.json` writes, which take no shelf lock today,
  need it as well.
- **What `revision` covers.** It hashes `book.json` only, so a cover or source
  change does not invalidate an open metadata form. Widening it to the whole
  book changes when a save is refused.
- **Whether to split the composite request** as described above.

## Not in scope

Two servers on one shelf beyond what the lock decision above implies,
field-level merging of concurrent edits, and the frontend's resend of changed
fields (PSW-296).
