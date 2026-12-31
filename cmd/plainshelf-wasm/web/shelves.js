(() => {
  const MAX_FOLDER_BYTES = 512 << 20;
  const { savedShelf, savePick } = window.plainshelfShelvesDB;

  const LOCATIONS = {
    en: {
      browser: 'This browser’s storage',
      folder: (name) => `"${name}" on this computer`,
    },
    'zh-Hant': {
      browser: '這個瀏覽器的儲存空間',
      folder: (name) => `這台電腦上的「${name}」`,
    },
  };

  function locationOf(folder) {
    const texts = LOCATIONS[document.documentElement.lang] ?? LOCATIONS.en;
    return folder ? texts.folder(folder) : texts.browser;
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

  async function listShelfDetails() {
    const shelves = await request('GET', '/_demo/shelves');
    return shelves.map(({ folder, ...details }) => ({ ...details, path: locationOf(folder) }));
  }

  const folderPicker = typeof window.showDirectoryPicker === 'function' && typeof indexedDB !== 'undefined';
  let pick = null;

  window.plainshelfDemoPlatform = {
    shelves: {
      browserStorage: true,
      previewShelfID: (name) => request('GET', `/_demo/shelves/preview?name=${encodeURIComponent(name)}`),
      listShelfDetails,
      async getShelfDetails(id) {
        const found = (await listShelfDetails()).find((d) => d.id === id);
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
        await savePick(key, pick);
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
      const refusal = await checkFolder(handle);
      if (refusal) throw new Error(`Cannot use "${handle.name}": ${refusal}`);
      pick = handle;
      return handle.name;
    };
  }
})();
