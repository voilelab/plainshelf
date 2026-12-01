(() => {
  const ROOT = 'plainshelf-demo';
  const SHELF = '/plainshelf/shelf';
  const DEBOUNCE_MS = 200;
  const MAX_FOLDER_BYTES = 512 << 20;

  const supported = typeof navigator !== 'undefined' && navigator.storage?.getDirectory && typeof Worker !== 'undefined';
  const folderSupported = typeof window.showDirectoryPicker === 'function' && typeof indexedDB !== 'undefined';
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
      async restore(into, skip) {
        const walk = async (h, path) => {
          for await (const [name, child] of h.entries()) {
            const p = `${path}/${fromOPFS(name)}`;
            if (p === skip) continue;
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

  const db = () => new Promise((resolve, reject) => {
    const req = indexedDB.open(ROOT, 1);
    req.onupgradeneeded = () => req.result.createObjectStore('folder');
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  async function idb(mode, fn) {
    const conn = await db();
    try {
      return await new Promise((resolve, reject) => {
        const req = fn(conn.transaction('folder', mode).objectStore('folder'));
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
      });
    } finally {
      conn.close();
    }
  }
  const savedFolder = () => (folderSupported ? idb('readonly', (s) => s.get('handle')) : Promise.resolve(undefined));
  const saveFolder = (handle) => idb('readwrite', (s) => s.put(handle, 'handle'));
  const forgetFolder = () => idb('readwrite', (s) => s.delete('handle'));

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

  function askToReconnect(handle, message) {
    return new Promise((resolve) => {
      const box = document.createElement('div');
      box.id = 'plainshelf-demo-reconnect';
      box.setAttribute('role', 'dialog');
      box.style.cssText = 'position:fixed;inset:0;z-index:2147483647;display:flex;align-items:center;justify-content:center;' +
        'background:rgba(17,24,39,.5);font:14px system-ui,sans-serif;color:#1f2937';
      const panel = document.createElement('div');
      panel.style.cssText = 'max-width:min(420px,calc(100vw - 32px));padding:16px;border-radius:8px;background:#fff;display:flex;flex-wrap:wrap;gap:8px';
      const text = document.createElement('p');
      text.style.cssText = 'flex-basis:100%;margin:0 0 4px';
      text.textContent = message;
      const button = (label, onClick) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.textContent = label;
        b.style.cssText = 'font:inherit;padding:4px 10px;border-radius:6px;border:1px solid #9aa4b2;background:#fff;color:#1f2937;cursor:pointer';
        b.addEventListener('click', onClick);
        return b;
      };
      const done = (result) => {
        box.remove();
        resolve(result);
      };
      const reconnect = button(`Open "${handle.name}"`, async () => {
        if ((await handle.requestPermission({ mode: 'readwrite' }).catch(() => 'denied')) === 'granted') done(true);
      });
      panel.append(text, reconnect, button('Use browser storage', () => forgetFolder().finally(() => done(false))));
      box.append(panel);
      const mount = () => document.body.append(box);
      if (document.body) mount();
      else document.addEventListener('DOMContentLoaded', mount);
    });
  }

  async function grantedFolder() {
    const handle = await savedFolder().catch(() => undefined);
    if (!handle) return null;
    if ((await handle.queryPermission({ mode: 'readwrite' })) === 'granted') return handle;
    const ok = await askToReconnect(handle,
      `The demo shelf is the folder "${handle.name}" on this computer. The browser needs your permission to open it again.`);
    return ok ? handle : null;
  }

  let opfs;
  let folder;
  let timer;
  let queue = Promise.resolve();

  const inShelf = (path) => path === SHELF || path.startsWith(`${SHELF}/`);
  function route(path) {
    if (folder && inShelf(path)) return { backend: folder, path: path.slice(SHELF.length) || '/' };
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

  function discardRestoredMarks() {
    memfs.takeDirtyParentsFirst();
    memfs.takeRemovedChildrenFirst();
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
      const handle = await grantedFolder();
      if (handle) {
        folder = folderBackend(handle);
        await opfs.restore('', SHELF);
        memfs.restoreDir(SHELF.slice(0, SHELF.lastIndexOf('/')));
        memfs.restoreDir(SHELF);
        await folder.restore(SHELF);
        window.plainshelfStorage.folderName = handle.name;
      } else {
        await opfs.restore('');
      }
      discardRestoredMarks();
      window.plainshelfStorage.persistent = true;

      memfs.onChange(scheduleWriteBehind);
      addEventListener('pagehide', flush);
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'hidden') flush();
      });
    },
    flush,
    folder: {
      supported: folderSupported,
      async choose() {
        const handle = await window.showDirectoryPicker({ id: 'plainshelf-shelf', mode: 'readwrite' });
        const refusal = await checkFolder(handle);
        if (refusal) return { handle, refusal };
        return { handle, refusal: null, save: () => saveFolder(handle) };
      },
      forget: forgetFolder,
    },
  };
})();
