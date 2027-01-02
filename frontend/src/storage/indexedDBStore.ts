export interface IndexedDBStore {
  get(key: string): Promise<unknown>;
  set(key: string, value: unknown): Promise<void>;
  delete(key: string): Promise<void>;
}

function requestResult<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

function transactionDone(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error ?? new DOMException('Transaction aborted', 'AbortError'));
  });
}

export function createIndexedDBStore(factory: IDBFactory, database: string, storeName: string): IndexedDBStore {
  let opening: Promise<IDBDatabase> | null = null;

  function open(): Promise<IDBDatabase> {
    opening ??= new Promise<IDBDatabase>((resolve, reject) => {
      const request = factory.open(database, 1);
      request.onupgradeneeded = () => request.result.createObjectStore(storeName);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    }).catch((err: unknown) => {
      opening = null;
      throw err;
    });
    return opening;
  }

  async function write(apply: (store: IDBObjectStore) => void): Promise<void> {
    const tx = (await open()).transaction(storeName, 'readwrite');
    apply(tx.objectStore(storeName));
    await transactionDone(tx);
  }

  return {
    async get(key) {
      const tx = (await open()).transaction(storeName, 'readonly');
      return requestResult(tx.objectStore(storeName).get(key));
    },
    set: (key, value) => write((store) => store.put(value, key)),
    delete: (key) => write((store) => store.delete(key))
  };
}
