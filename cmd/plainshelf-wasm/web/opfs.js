(() => {
  const ROOT = 'plainshelf-demo';
  const DEBOUNCE_MS = 200;

  const supported = typeof navigator.storage?.getDirectory === 'function' &&
    typeof globalThis.FileSystemFileHandle?.prototype.createSyncAccessHandle === 'function';

  // WebKit 27.2 exposes getDirectory in an ephemeral session but rejects it with UnknownError.
  async function openStorageRoot() {
    if (!supported) return undefined;
    try {
      return await navigator.storage.getDirectory();
    } catch (err) {
      console.warn('plainshelf: the browser refused OPFS', err);
      return undefined;
    }
  }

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
    // createSyncAccessHandle exists only in workers but in every engine with
    // OPFS; createWritable only reached Safari in version 26.
    async function writeFile(path, data) {
      const parts = splitPath(path).map(toOPFS);
      const dir = await dirAt(root, parts.slice(0, -1), true);
      const file = await dir.getFileHandle(parts[parts.length - 1], { create: true });
      const handle = await file.createSyncAccessHandle();
      try {
        await handle.truncate(0);
        await handle.write(data, { at: 0 });
        await handle.flush();
      } finally {
        await handle.close();
      }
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

  self.plainshelfStorage = {
    persistent: false,
    async load() {
      const storageRoot = await openStorageRoot();
      if (!storageRoot) {
        console.warn('plainshelf: OPFS is unavailable; the demo will not survive a reload');
        return;
      }
      opfs = opfsBackend(await storageRoot.getDirectoryHandle(ROOT, { create: true }));
      await opfs.restore('');
      memfs.takeDirtyParentsFirst();
      memfs.takeRemovedChildrenFirst();
      self.plainshelfStorage.persistent = true;

      memfs.onChange(scheduleWriteBehind);
    },
    flush,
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
