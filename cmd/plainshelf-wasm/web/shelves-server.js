(() => {
  const ROOT = '/plainshelf/shelves';
  const DEMO_ID = 'demo';
  const RESERVED_IDS = new Set([DEMO_ID, 'book']);
  const NEEDS_PERMISSION = 'permission';
  const { savedShelves, saveShelf, forgetShelf, takePick } = self.plainshelfShelvesDB;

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
      await self.plainshelfStorage.mountFolder(path, entry.handle);
    }
    try {
      await self.plainshelfShelves.add(entry.id, entry.name, path, entry.readOnly);
    } catch (err) {
      if (entry.kind === 'folder') await self.plainshelfStorage.unmount(path);
      throw err;
    }
    open.set(entry.id, { entry, error: '' });
  }

  async function closeShelf(id) {
    const shelf = open.get(id);
    open.delete(id);
    if (!shelf || shelf.error) return;
    await self.plainshelfShelves.remove(id);
    if (shelf.entry.kind === 'folder') await self.plainshelfStorage.unmount(pathOf(id));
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
      if (!shelf.error) await self.plainshelfShelves.update(id, entry.name, pathOf(id), entry.readOnly);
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

  self.plainshelfDemoShelves = {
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
})();
