(() => {
  const ROOT = 'plainshelf-demo';
  const DEBOUNCE_MS = 200;
  const MAX_FOLDER_BYTES = 512 << 20;

  const supported = typeof navigator !== 'undefined' && navigator.storage?.getDirectory && typeof Worker !== 'undefined';
  const writerUrl = new URL('opfs-writer.js', document.currentScript.src);

  // Names are stored percent-encoded: Chromium 141 resolves a non-ASCII OPFS
  // name to the parent directory, which flattened every CJK-titled book.
  const toOPFS = (name) => encodeURIComponent(name);
  const fromOPFS = (name) => {
    try {
      return decodeURIComponent(name);
    } catch {
      return name;
    }
  };
  const splitPath = (path) => path.split('/').filter(Boolean);
  const join = (dir, name) => `${dir === '/' ? '' : dir}/${name}`;

  async function dirAt(root, parts, create) {
    let h = root;
    for (const part of parts) h = await h.getDirectoryHandle(part, { create });
    return h;
  }

  function opfsBackend(root) {
    let writer;
    const writes = new Map();
    let nextWrite = 0;

    function writeFile(path, data) {
      if (!writer) {
        writer = new Worker(writerUrl);
        writer.onmessage = ({ data: { id, error } }) => {
          const pending = writes.get(id);
          writes.delete(id);
          if (error) pending?.reject(new Error(error));
          else pending?.resolve();
        };
      }
      return new Promise((resolve, reject) => {
        const id = nextWrite++;
        writes.set(id, { resolve, reject });
        writer.postMessage({ id, root: ROOT, parts: splitPath(path).map(toOPFS), data }, [data.buffer]);
      });
    }

    return {
      async restore(into) {
        const walk = async (h, path) => {
          for await (const [name, child] of h.entries()) {
            const p = `${path}/${fromOPFS(name)}`;
            if (child.kind === 'directory') {
              memfs.restoreDir(p);
              await walk(child, p);
            } else {
              const file = await child.getFile();
              memfs.restoreFile(p, new Uint8Array(await file.arrayBuffer()), file.lastModified);
            }
          }
        };
        await walk(root, into);
      },
      async write({ path, type, data }) {
        if (type === 'file') return writeFile(path, data);
        const h = await dirAt(root, splitPath(path).map(toOPFS), true);
        const stale = [];
        for await (const [name, child] of h.entries()) {
          const kind = memfs.kindOf(join(path, fromOPFS(name)));
          if (kind !== (child.kind === 'directory' ? 'dir' : 'file')) stale.push(name);
        }
        for (const name of stale) await h.removeEntry(name, { recursive: true });
      },
      async remove() {},
    };
  }

  function folderBackend(root) {
    return {
      async restore(into) {
        const walk = async (h, path) => {
          for await (const [name, child] of h.entries()) {
            const p = join(path, name);
            if (child.kind === 'directory') {
              memfs.restoreDir(p);
              await walk(child, p);
            } else {
              const file = await child.getFile();
              memfs.restoreFile(p, new Uint8Array(await file.arrayBuffer()), file.lastModified);
            }
          }
        };
        await walk(root, into);
      },
      async write({ path, type, data }) {
        const parts = splitPath(path);
        if (type === 'dir') {
          await dirAt(root, parts, true);
          return;
        }
        const dir = await dirAt(root, parts.slice(0, -1), true);
        const name = parts[parts.length - 1];
        const existed = await dir.getFileHandle(name).then(() => true, () => false);
        try {
          const file = await (await dir.getFileHandle(name, { create: true })).createWritable();
          try {
            await file.write(data);
          } catch (err) {
            await file.abort();
            throw err;
          }
          await file.close();
        } catch (err) {
          if (!existed) await dir.removeEntry(name).catch(() => {});
          throw err;
        }
      },
      async remove(path) {
        const parts = splitPath(path);
        try {
          const dir = await dirAt(root, parts.slice(0, -1), false);
          await dir.removeEntry(parts[parts.length - 1]);
        } catch (err) {
          if (err.name === 'NotFoundError') return;
          if (err.name === 'InvalidModificationError') {
            console.warn('plainshelf: kept a folder that holds files the demo did not write', path);
            return;
          }
          throw err;
        }
      },
    };
  }

  async function folderBytes(handle) {
    let total = 0;
    for await (const child of handle.values()) {
      total += child.kind === 'directory' ? await folderBytes(child) : (await child.getFile()).size;
      if (total > MAX_FOLDER_BYTES) break;
    }
    return total;
  }

  async function checkFolder(handle) {
    const names = new Map();
    for await (const [name, child] of handle.entries()) names.set(name, child.kind);
    const isShelf = names.get('books') === 'directory' || names.get('shelf.json') === 'file';
    if (names.size > 0 && !isShelf) return 'The folder is neither empty nor a PlainShelf shelf (no books folder or shelf.json).';
    if (await folderBytes(handle) > MAX_FOLDER_BYTES) return 'The folder is larger than 512 MiB, which the demo would have to hold in memory.';
    return null;
  }

  let opfs;
  const mounts = new Map();
  let timer;
  let queue = Promise.resolve();

  function route(path) {
    for (const [at, backend] of mounts) {
      if (path === at || path.startsWith(`${at}/`)) return { backend, path: path.slice(at.length) || '/' };
    }
    return { backend: opfs, path };
  }

  async function drain() {
    const writes = memfs.takeDirtyParentsFirst();
    const removals = memfs.takeRemovedChildrenFirst();
    let writesFailed = false;
    for (const entry of writes) {
      const { backend, path } = route(entry.path);
      try {
        await backend.write({ ...entry, path });
      } catch (err) {
        console.error('plainshelf: could not persist', entry.path, err);
        memfs.requeueDirty(entry.path);
        writesFailed = true;
      }
    }
    if (writesFailed) {
      for (const removal of removals) memfs.requeueRemoved(removal);
      return;
    }
    for (const removal of removals) {
      const { backend, path } = route(removal);
      try {
        await backend.remove(path);
      } catch (err) {
        console.error('plainshelf: could not remove', removal, err);
        memfs.requeueRemoved(removal);
      }
    }
  }

  function scheduleWriteBehind() {
    timer ??= setTimeout(flush, DEBOUNCE_MS);
  }

  function flush() {
    clearTimeout(timer);
    timer = undefined;
    if (opfs) queue = queue.then(drain);
    return queue;
  }

  window.plainshelfStorage = {
    async load() {
      if (!supported) {
        console.warn('plainshelf: OPFS or workers are unavailable; the demo will not survive a reload');
        return;
      }
      opfs = opfsBackend(await (await navigator.storage.getDirectory()).getDirectoryHandle(ROOT, { create: true }));
      await opfs.restore('');
      memfs.takeDirtyParentsFirst();
      memfs.takeRemovedChildrenFirst();
      window.plainshelfStorage.persistent = true;

      memfs.onChange(scheduleWriteBehind);
      addEventListener('pagehide', flush);
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'hidden') flush();
      });
    },
    flush,
    checkFolder,
    async mountFolder(path, handle) {
      if (!opfs) throw new Error('This browser has no storage for the demo, so it cannot open a folder.');
      for (let p = path.slice(0, path.lastIndexOf('/')); p; p = p.slice(0, p.lastIndexOf('/'))) memfs.restoreDir(p);
      memfs.restoreDir(path);
      const backend = folderBackend(handle);
      await backend.restore(path);
      mounts.set(path, backend);
    },
    async unmount(path) {
      await flush();
      mounts.delete(path);
      memfs.forget(path);
    },
  };
})();
