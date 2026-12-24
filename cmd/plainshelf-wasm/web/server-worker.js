importScripts('memfs.js', 'opfs.js', 'shelves-db.js', 'shelves-server.js', 'wasm_exec.js');

(() => {
  const started = new Promise((resolve) => { self.plainshelfReady = resolve; });
  const untilWorkerEnds = () => new Promise(() => {});

  const waitForPreviousWorker = () => new Promise((resolve, reject) => {
    if (!navigator.locks) {
      resolve();
      return;
    }
    navigator.locks.request('plainshelf-demo-storage', () => {
      resolve();
      return untilWorkerEnds();
    }).catch(reject);
  });

  async function start() {
    const wasm = fetch('plainshelf.wasm').then((res) => res.arrayBuffer());
    wasm.catch(() => {});
    await waitForPreviousWorker();
    await self.plainshelfStorage.load().catch((err) => console.error('plainshelf: restore failed', err));
    const go = new Go();
    const { instance } = await WebAssembly.instantiate(await wasm, go.importObject);
    go.run(instance);
    await started;
    await self.plainshelfDemoShelves.start();
  }

  const json = (value) => ({
    status: 200,
    headers: { 'Content-Type': 'application/json' },
    body: new TextEncoder().encode(JSON.stringify(value)),
  });

  async function serve(r) {
    if (r.url === '/_demo/storage') return json({ persistent: self.plainshelfStorage.persistent });
    if (self.plainshelfDemoShelves.matches(r.url)) return self.plainshelfDemoShelves.handle(r);
    return self.plainshelfFetch(r.method, r.url, r.headers, r.body);
  }

  const handlers = {
    request: ({ r }) => serve(r),
    flush: () => self.plainshelfStorage.flush(),
  };

  self.onmessage = async ({ data }) => {
    try {
      const result = await handlers[data.type](data);
      self.postMessage({ type: 'reply', id: data.id, result }, result?.body ? [result.body.buffer] : []);
    } catch (err) {
      self.postMessage({ type: 'reply', id: data.id, error: String(err?.message ?? err) });
    }
  };

  start().then(
    () => self.postMessage({ type: 'ready' }),
    (err) => self.postMessage({ type: 'failed', error: String(err?.message ?? err) }),
  );
})();
