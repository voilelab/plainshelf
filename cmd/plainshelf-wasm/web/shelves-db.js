(() => {
  const DB = 'plainshelf-demo-shelves';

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
  const savePick = (key, handle) => idb('picks', 'readwrite', (s) => s.put(handle, key));
  const takePick = async (key) => {
    const handle = await idb('picks', 'readonly', (s) => s.get(key));
    await idb('picks', 'readwrite', (s) => s.delete(key));
    return handle;
  };

  globalThis.plainshelfShelvesDB = { savedShelves, savedShelf, saveShelf, forgetShelf, savePick, takePick };
})();
