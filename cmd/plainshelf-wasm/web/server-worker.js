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

  const WASM_BYTES = Number('__WASM_BYTES__');

  async function downloadWasm() {
    const res = await fetch('plainshelf.wasm');
    if (!res.ok) throw new Error(`plainshelf.wasm: HTTP ${res.status}`);
    let received = 0;
    let reported = -1;
    const report = (percent) => {
      if (percent === reported) return;
      reported = percent;
      self.postMessage({ type: 'progress', percent });
    };
    report(0);
    const counted = res.body.pipeThrough(new TransformStream({
      transform(chunk, controller) {
        received += chunk.byteLength;
        report(Math.min(99, Math.floor((received / WASM_BYTES) * 100)));
        controller.enqueue(chunk);
      },
    }));
    const wasm = await new Response(counted).arrayBuffer();
    report(100);
    return wasm;
  }

  async function start() {
    const wasm = downloadWasm();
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
