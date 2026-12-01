(() => {
  const DB = 'plainshelf-demo-shelves';
  const ROOT = '/plainshelf/shelves';
  const DEMO_ID = 'demo';
  const RESERVED_IDS = new Set([DEMO_ID, 'book']);
  const NEEDS_PERMISSION = 'permission';

  const db = () => new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => {
      req.result.createObjectStore('shelves', { keyPath: 'id' });
      req.result.createObjectStore('picks');
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  async function idb(store, mode, fn) {
    const conn = await db();
    try {
      return await new Promise((resolve, reject) => {
        const req = fn(conn.transaction(store, mode).objectStore(store));
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
      });
    } finally {
      conn.close();
    }
  }
  const savedShelves = () => idb('shelves', 'readonly', (s) => s.getAll());
  const savedShelf = (id) => idb('shelves', 'readonly', (s) => s.get(id));
  const saveShelf = (entry) => idb('shelves', 'readwrite', (s) => s.put(entry));
  const forgetShelf = (id) => idb('shelves', 'readwrite', (s) => s.delete(id));
  const takePick = async (key) => {
    const handle = await idb('picks', 'readonly', (s) => s.get(key));
    await idb('picks', 'readwrite', (s) => s.delete(key));
    return handle;
  };

  const pathOf = (id) => `${ROOT}/${id}`;
  const BROWSER_STORAGE = 'This browser’s storage';
  const describe = (entry) => (entry.kind === 'folder' ? `"${entry.handle.name}" on this computer` : BROWSER_STORAGE);

  function slug(name) {
    const base = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
    return base || 'shelf';
  }

  const open = new Map();

  function nextID(name) {
    const taken = (id) => RESERVED_IDS.has(id) || open.has(id) || memfs.kindOf(pathOf(id)) !== undefined;
    const base = slug(name);
    if (!taken(base)) return base;
    for (let i = 2; ; i++) if (!taken(`${base}-${i}`)) return `${base}-${i}`;
  }

  async function openShelf(entry) {
    const path = pathOf(entry.id);
    if (entry.kind === 'folder') {
      if ((await entry.handle.queryPermission({ mode: 'readwrite' })) !== 'granted') {
        open.set(entry.id, { entry, error: NEEDS_PERMISSION });
        return;
      }
      await window.plainshelfStorage.mountFolder(path, entry.handle);
    }
    try {
      await window.plainshelfShelves.add(entry.id, entry.name, path, entry.readOnly);
    } catch (err) {
      if (entry.kind === 'folder') await window.plainshelfStorage.unmount(path);
      throw err;
    }
    open.set(entry.id, { entry, error: '' });
  }

  async function closeShelf(id) {
    const shelf = open.get(id);
    open.delete(id);
    if (!shelf || shelf.error) return;
    await window.plainshelfShelves.remove(id);
    if (shelf.entry.kind === 'folder') await window.plainshelfStorage.unmount(pathOf(id));
  }

  function details() {
    const demo = {
      id: DEMO_ID, name: 'Demo Shelf', path: BROWSER_STORAGE, read_only: false, open_error: '', fixed: true,
    };
    const rest = [...open.values()].map(({ entry, error }) => ({
      id: entry.id, name: entry.name, path: describe(entry), read_only: entry.readOnly, open_error: error,
    }));
    return [demo, ...rest].map((d) => ({
      scan_interval: '', book_check_interval: '', source: '', url: '', username: '', ...d,
    }));
  }

  function refuseDemo(id) {
    if (id === DEMO_ID) throw new Error('The demo shelf cannot be changed or removed.');
  }

  const routes = {
    'GET /_demo/shelves': () => details(),
    'GET /_demo/shelves/preview': (_, params) => ({ id: nextID(params.get('name') ?? ''), defaultPath: '' }),
    async 'POST /_demo/shelves'(body) {
      const name = String(body.name ?? '').trim();
      if (!name) throw new Error('Shelf name cannot be empty.');
      const entry = { id: nextID(name), name, kind: body.kind === 'folder' ? 'folder' : 'browser', readOnly: body.readOnly === true };
      if (entry.kind === 'folder') {
        entry.handle = await takePick(body.pick);
        if (!entry.handle) throw new Error('Choose the folder again.');
      }
      await openShelf(entry);
      try {
        await saveShelf(entry);
      } catch (err) {
        await closeShelf(entry.id);
        throw err;
      }
      return { id: entry.id };
    },
    async 'PATCH /_demo/shelves/:id'(body, _, id) {
      refuseDemo(id);
      const shelf = open.get(id);
      if (!shelf) throw new Error(`No shelf "${id}".`);
      const entry = { ...shelf.entry, name: String(body.name ?? '').trim() || shelf.entry.name, readOnly: body.readOnly === true };
      if (!shelf.error) await window.plainshelfShelves.update(id, entry.name, pathOf(id), entry.readOnly);
      await saveShelf(entry);
      open.set(id, { ...shelf, entry });
      return {};
    },
    async 'DELETE /_demo/shelves/:id'(_, __, id) {
      refuseDemo(id);
      await forgetShelf(id);
      await closeShelf(id);
      return {};
    },
    async 'POST /_demo/shelves/:id/retry'(_, __, id) {
      const shelf = open.get(id);
      if (!shelf?.error) return {};
      await openShelf(shelf.entry);
      if (open.get(id).error) throw new Error('The browser did not allow access to the folder.');
      return {};
    },
  };

  const json = (status, value) => ({
    status,
    headers: { 'Content-Type': 'application/json' },
    body: new TextEncoder().encode(JSON.stringify(value)),
  });

  window.plainshelfDemoShelves = {
    matches: (url) => url === '/_demo/shelves' || url.startsWith('/_demo/shelves/') || url.startsWith('/_demo/shelves?'),
    async start() {
      for (const entry of await savedShelves().catch(() => [])) {
        await openShelf(entry).catch((err) => {
          console.error('plainshelf: could not open shelf', entry.id, err);
          open.set(entry.id, { entry, error: String(err.message ?? err) });
        });
      }
    },
    async handle(r) {
      const url = new URL(r.url, location.origin);
      const parts = url.pathname.split('/').filter(Boolean);
      const id = parts[2] === 'preview' ? undefined : parts[2];
      const key = `${r.method} /_demo/shelves${parts[2] === 'preview' ? '/preview' : id ? '/:id' : ''}${parts[3] ? `/${parts[3]}` : ''}`;
      const route = routes[key];
      if (!route) return json(404, { error: 'not found' });
      try {
        const body = r.body?.length ? JSON.parse(new TextDecoder().decode(r.body)) : {};
        return json(200, await route(body, url.searchParams, id && decodeURIComponent(id)));
      } catch (err) {
        return json(400, { error: String(err.message ?? err) });
      }
    },
  };

  async function request(method, url, body) {
    const res = await window.plainshelfRequest({
      method,
      url,
      headers: body ? { 'Content-Type': 'application/json' } : {},
      body: body ? new TextEncoder().encode(JSON.stringify(body)) : undefined,
    });
    const value = JSON.parse(new TextDecoder().decode(res.body));
    if (res.status !== 200) throw new Error(value.error ?? `Request failed with ${res.status}`);
    return value;
  }

  const folderPicker = typeof window.showDirectoryPicker === 'function' && typeof indexedDB !== 'undefined';
  let pick = null;

  window.plainshelfDemoPlatform = {
    shelves: {
      browserStorage: true,
      previewShelfID: (name) => request('GET', `/_demo/shelves/preview?name=${encodeURIComponent(name)}`),
      listShelfDetails: () => request('GET', '/_demo/shelves'),
      async getShelfDetails(id) {
        const found = (await request('GET', '/_demo/shelves')).find((d) => d.id === id);
        if (!found) throw new Error(`No shelf "${id}".`);
        return found;
      },
      async addShelf(params) {
        if (!params.libRoot) {
          await request('POST', '/_demo/shelves', { name: params.name, kind: 'browser' });
          return;
        }
        if (!pick || pick.name !== params.libRoot) throw new Error('Choose the folder again.');
        const key = crypto.randomUUID();
        await idb('picks', 'readwrite', (s) => s.put(pick, key));
        await request('POST', '/_demo/shelves', { name: params.name, kind: 'folder', pick: key, readOnly: params.readOnly });
        pick = null;
      },
      async checkShelfSource() {
        throw new Error('The demo cannot read remote shelves.');
      },
      async modifyShelf(params) {
        await request('PATCH', `/_demo/shelves/${encodeURIComponent(params.shelfID)}`, { name: params.name, readOnly: params.readOnly });
      },
      async removeShelf(id) {
        await request('DELETE', `/_demo/shelves/${encodeURIComponent(id)}`);
      },
      async retryShelf(id) {
        const entry = await savedShelf(id);
        if (entry?.kind === 'folder' && (await entry.handle.requestPermission({ mode: 'readwrite' })) !== 'granted') {
          throw new Error('The browser did not allow access to the folder.');
        }
        await request('POST', `/_demo/shelves/${encodeURIComponent(id)}/retry`);
      },
    },
  };
  if (folderPicker) {
    window.plainshelfDemoPlatform.chooseShelfDirectory = async () => {
      let handle;
      try {
        handle = await window.showDirectoryPicker({ id: 'plainshelf-shelf', mode: 'readwrite' });
      } catch (err) {
        if (err.name === 'AbortError') return null;
        throw err;
      }
      const refusal = await window.plainshelfStorage.checkFolder(handle);
      if (refusal) throw new Error(`Cannot use "${handle.name}": ${refusal}`);
      pick = handle;
      return handle.name;
    };
  }
})();
