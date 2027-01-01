import fs from 'node:fs/promises';
import http from 'node:http';
import path from 'node:path';
import { createRequire } from 'node:module';
import { serveStatic } from './serve.mjs';

const require = createRequire(new URL('../../../e2e/package.json', import.meta.url));
const playwright = require('playwright');

const engine = process.env.SMOKE_BROWSER || 'chromium';
if (!['chromium', 'firefox', 'webkit'].includes(engine)) {
  throw new Error(`SMOKE_BROWSER: unknown browser "${engine}"; expected chromium, firefox or webkit`);
}

const dir = path.resolve(process.argv[2] ?? '.');
const srv = await serveStatic(dir);
const origin = `http://127.0.0.1:${srv.address().port}`;

const base = process.env.SMOKE_BASE || '/';
const app = origin + base;

const executablePath = engine === 'chromium' ? process.env.CHROMIUM || undefined : undefined;
const browser = await playwright[engine].launch({ executablePath });
console.log(`browser: ${engine} ${browser.version()}`);
const context = await browser.newContext();

const consoleLog = [];
let nextTab = 0;
context.on('page', (tab) => {
  const label = `tab${nextTab++}`;
  tab.on('console', (m) => {
    consoleLog.push(`[${label} ${m.type()}] ${m.text()}`);
    if (process.env.VERBOSE) console.log(`[${label}]`, m.text());
  });
  tab.on('pageerror', (e) => consoleLog.push(`[${label} pageerror] ${e.message}`));
});
const page = await context.newPage();
process.on('exit', (code) => {
  if (code !== 0) console.log(`last console lines:\n${consoleLog.slice(-40).join('\n')}`);
});

function zipEntryNames(buf) {
  const end = buf.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
  if (end < 0) return [];
  const names = [];
  let at = buf.readUInt32LE(end + 16);
  for (let i = 0; i < buf.readUInt16LE(end + 10); i++) {
    const nameLen = buf.readUInt16LE(at + 28);
    names.push(buf.subarray(at + 46, at + 46 + nameLen).toString('utf8'));
    at += 46 + nameLen + buf.readUInt16LE(at + 30) + buf.readUInt16LE(at + 32);
  }
  return names;
}

function storedZip(name, data) {
  const crcTable = Array.from({ length: 256 }, (_, n) => {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    return c >>> 0;
  });
  let crc = 0xffffffff;
  for (const b of data) crc = crcTable[(crc ^ b) & 255] ^ (crc >>> 8);
  crc = (crc ^ 0xffffffff) >>> 0;
  const fileName = Buffer.from(name);
  const local = Buffer.alloc(30);
  local.writeUInt32LE(0x04034b50, 0);
  local.writeUInt16LE(20, 4);
  local.writeUInt32LE(crc, 14);
  local.writeUInt32LE(data.length, 18);
  local.writeUInt32LE(data.length, 22);
  local.writeUInt16LE(fileName.length, 26);
  const central = Buffer.alloc(46);
  central.writeUInt32LE(0x02014b50, 0);
  central.writeUInt16LE(20, 4);
  central.writeUInt16LE(20, 6);
  central.writeUInt32LE(crc, 16);
  central.writeUInt32LE(data.length, 20);
  central.writeUInt32LE(data.length, 24);
  central.writeUInt16LE(fileName.length, 28);
  const localSize = local.length + fileName.length + data.length;
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(1, 8);
  end.writeUInt16LE(1, 10);
  end.writeUInt32LE(central.length + fileName.length, 12);
  end.writeUInt32LE(localSize, 16);
  return Buffer.concat([local, fileName, data, central, fileName, end]);
}

let failed = false;
function check(name, ok, detail = '') {
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${detail ? ` — ${detail}` : ''}`);
  if (!ok) failed = true;
}

const flushEveryTab = () => Promise.all(context.pages().map((tab) => tab.evaluate(() => window.plainshelfFlush())));
const settleStartupWrites = async (tab) => {
  await tab.waitForTimeout(1000);
  await flushEveryTab();
};
const settleWriteBehind = async (tab) => {
  await tab.waitForTimeout(500);
  await flushEveryTab();
};
const waitForImportRefusal = (tab) => tab.waitForTimeout(500);

const expectMemory = process.env.SMOKE_EXPECT_MEMORY === '1';
let persistent = true;
function persisted(name, ok, detail = '') {
  if (persistent) check(name, ok, detail);
  else console.log(`skip ${name} — this browser has no OPFS, so nothing persists`);
}

await context.addInitScript(() => {
  window.plainshelfSeed = async (serve) => {
    window.seedRan = false;
    for (let i = 0; i < 50; i++) {
      const r = await serve('/api/shelves/demo/books');
      if (r.status === 503) {
        await new Promise((ok) => setTimeout(ok, 100));
        continue;
      }
      if ((await r.json()).length > 0) return;
      const created = await serve('/api/shelves/demo/books', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title: '在瀏覽器裡建立的書', folder: [] }),
      });
      const canvas = new OffscreenCanvas(120, 180);
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#3b6ea5';
      ctx.fillRect(0, 0, 120, 180);
      const png = await canvas.convertToBlob({ type: 'image/png' });
      const { meta } = await created.json();
      await serve(`/api/shelves/demo/books/${meta.id}/cover`, {
        method: 'PUT', headers: { 'Content-Type': 'image/png' }, body: png,
      });
      window.seedRan = true;
      return;
    }
  };
});

const listBooks = () => page.evaluate(async () => {
  const r = await fetch('/api/shelves/demo/books');
  return (await r.json()).map((b) => b.meta.id);
});
const serverWorker = (tab) => tab.workers().find((w) => w.url().endsWith('/server-worker.js'));
const serverDir = (tab, dir) => serverWorker(tab).evaluate((path) => new Promise((resolve) => {
  fs.readdir(path, (err, names) => resolve(err ? [] : names));
}), dir);
const bookCaches = async () => (await serverDir(page, '/plainshelf/shelf/app')).filter((n) => n.startsWith('book-cache-'));

const coverStatus = async (tab = page) => {
  const img = tab.locator('img[src*="/cover"]').first();
  try {
    await img.waitFor({ timeout: 10000 });
    await tab.waitForFunction((el) => el.complete, await img.elementHandle(), { timeout: 10000 });
  } catch {

    const seen = await tab.evaluate(() => ({
      controlled: Boolean(navigator.serviceWorker?.controller),
      imgs: [...document.images].map((i) => i.getAttribute('src')).slice(0, 5),
    }));
    return `no cover <img>; controlled=${seen.controlled}, imgs=${JSON.stringify(seen.imgs)}`;
  }
  return img.evaluate((el) => `${el.naturalWidth}x${el.naturalHeight}`);
};
const openApp = async (reload) => {
  const t0 = Date.now();
  await (reload ? page.reload() : page.goto(app));
  await page.getByText('Total Books').first().waitFor({ timeout: 30000 });
  return Date.now() - t0;
};

const firstMs = await openApp(false);
const first = await listBooks();
check('first load seeds one book', first.length === 1 && await page.evaluate(() => window.seedRan), `${firstMs} ms`);
persistent = await page.evaluate(() => window.plainshelfDemo.hasStorage());
check('the server runs off the page thread', await page.evaluate(() => typeof window.plainshelfFetch === 'undefined') &&
  await serverWorker(page).evaluate(() => typeof self.plainshelfFetch === 'function'));
check(expectMemory ? 'runs in memory, as expected without OPFS' : 'persists to OPFS', persistent !== expectMemory,
  `persistent=${persistent}`);
const firstCover = await coverStatus();
check('cover renders on first visit', /^[1-9]\d*x[1-9]/.test(firstCover), firstCover);
await settleStartupWrites(page);

const secondMs = await openApp(true);
const second = await listBooks();
persisted('reload keeps the book', JSON.stringify(second) === JSON.stringify(first), `${secondMs} ms, ids ${second.join(',')}`);
persisted('reload does not seed again', !(await page.evaluate(() => window.seedRan)));
if (!persistent) {
  check('without OPFS it warns and a reload starts over',
    consoleLog.some((l) => l.includes('the demo will not survive a reload')) && second.length === 1 &&
      second[0] !== first[0] && await page.evaluate(() => window.seedRan),
    `ids ${first.join(',')} -> ${second.join(',')}`);
}
const secondCover = await coverStatus();
check('cover renders after reload', /^[1-9]\d*x[1-9]/.test(secondCover), secondCover);
if (engine === 'chromium') {
  const cdp = await context.newCDPSession(page);
  const loaded = page.waitForEvent('load');
  await cdp.send('Page.reload', { ignoreCache: true });
  await loaded;
  await page.getByText('Total Books').first().waitFor({ timeout: 30000 });
  const hardCover = await coverStatus();
  check('cover renders after a hard reload', /^[1-9]\d*x[1-9]/.test(hardCover), hardCover);
}
await settleWriteBehind(page);
const caches = await bookCaches();
check('one book cache across loads', caches.length === 1, caches.join(','));
console.log('app text:', (await page.innerText('body')).replace(/\s+/g, ' ').slice(0, 200));
if (process.argv[3]) await page.screenshot({ path: process.argv[3] });

await page.goto(`${app}wasm/index.html`);
await page.waitForFunction(() => document.getElementById('status').textContent !== 'loading…', null, { timeout: 60000 });
const apiCall = (method, url, body) => page.evaluate(async ([method, url, body]) => {
  const headers = body === undefined ? {} : { 'Content-Type': 'application/json' };

  for (let i = 0; ; i++) {
    const enc = body === undefined ? undefined : new TextEncoder().encode(JSON.stringify(body));
    const r = await window.plainshelfRequest({ method, url, headers, body: enc });
    if (r.status !== 503 || i > 50) {
      const text = new TextDecoder().decode(r.body);
      return { status: r.status, body: text ? JSON.parse(text) : null };
    }
    await new Promise((ok) => setTimeout(ok, 100));
  }
}, [method, url, body]);

const nsfwBefore = await apiCall('GET', '/api/setting/show_nsfw');
const nsfwSet = await apiCall('POST', '/api/setting/show_nsfw', true);
const created = await apiCall('POST', '/api/shelves/demo/books', { title: '測試書', folder: [] });
const books = await apiCall('GET', '/api/shelves/demo/books');
check('API page creates a second book', created.status === 201 && books.body.length === 2, `status ${created.status}`);

const seeded = books.body.find((b) => b.meta.id !== created.body.meta.id).meta.id;
const moved = await apiCall('PATCH', `/api/shelves/demo/books/${seeded}`, { folder: ['收藏'] });
const trashed = await apiCall('DELETE', `/api/shelves/demo/books/${created.body.meta.id}`);
check('move and trash succeed', moved.status === 200 && trashed.status < 300, `${moved.status}, ${trashed.status}`);
await page.evaluate(() => window.plainshelfFlush());
await page.reload();
await page.waitForFunction(() => document.getElementById('status').textContent === 'ready', null, { timeout: 60000 });
const after = (await apiCall('GET', '/api/shelves/demo/books')).body;
const trash = (await apiCall('GET', '/api/shelves/demo/trash/books')).body;
persisted('move survives reload', after.length === 1 && after[0].folder.join('/') === '收藏', JSON.stringify(after.map((x) => x.folder)));
persisted('trash survives reload', trash.length === 1, `${trash.length} in trash`);
const nsfwAfter = await apiCall('GET', '/api/setting/show_nsfw');
persisted('a saved setting survives reload', nsfwBefore.body?.value === false && nsfwSet.status < 300 && nsfwAfter.body?.value === true,
  `${nsfwBefore.body?.value} -> ${nsfwSet.status} -> ${nsfwAfter.body?.value}`);
const top = await serverDir(page, '/plainshelf/shelf/books');
persisted('no stale book directories', JSON.stringify(top) === '["收藏"]', JSON.stringify(top));

const tabA = page;
const tabB = await context.newPage();
await tabB.goto(`${app}wasm/index.html`);
await tabB.waitForFunction(() => document.getElementById('status').textContent === 'ready', null, { timeout: 60000 });
const callIn = (tab, method, url, body) => tab.evaluate(async ([method, url, body]) => {
  const enc = body === undefined ? undefined : new TextEncoder().encode(JSON.stringify(body));
  const r = await window.plainshelfRequest({ method, url, headers: enc ? { 'Content-Type': 'application/json' } : {}, body: enc });
  const text = new TextDecoder().decode(r.body);
  return { status: r.status, body: text ? JSON.parse(text) : null };
}, [method, url, body]);
const titles = async (tab) => (await callIn(tab, 'GET', '/api/shelves/demo/books')).body.map((x) => x.meta.title).sort();
const runsServer = (tab) => tab.evaluate(() => window.plainshelfServing === true);
check('only the first tab runs the server', await runsServer(tabA) && !(await runsServer(tabB)));
const fromB = await callIn(tabB, 'POST', '/api/shelves/demo/books', { title: '分頁B的書', folder: [] });
const fromA = await callIn(tabA, 'POST', '/api/shelves/demo/books', { title: '分頁A的書', folder: [] });
const seenA = await titles(tabA);
const seenB = await titles(tabB);
check('both tabs see both writes', fromA.status === 201 && fromB.status === 201 &&
  JSON.stringify(seenA) === JSON.stringify(seenB) && seenA.length === 3, seenB.join(','));
const tabFrozen = tabA.evaluate(() => {
  const end = performance.now() + 2500;
  while (performance.now() < end);
});
await tabB.waitForTimeout(200);
const whileFrozen = await callIn(tabB, 'POST', '/api/shelves/demo/books', { title: '伺服分頁凍結時的書', folder: [] });
await tabFrozen;
const copies = (await titles(tabB)).filter((title) => title === '伺服分頁凍結時的書').length;
check('a write resent to a frozen serving tab applies once', whileFrozen.status === 201 && copies === 1, `${copies} copies`);
await settleWriteBehind(tabA);
await tabA.close();
await tabB.waitForFunction(() => window.plainshelfServing === true, null, { timeout: 30000 });
check('the other tab takes over when it closes', true);
const fromB2 = await callIn(tabB, 'POST', '/api/shelves/demo/books', { title: '接手後的書', folder: [] });
const afterTakeover = await titles(tabB);
persisted('takeover keeps every write', fromB2.status === 201 && afterTakeover.length === 5, afterTakeover.join(','));
await tabB.evaluate(() => window.plainshelfFlush());
await tabB.reload();
await tabB.waitForFunction(() => document.getElementById('status').textContent === 'ready', null, { timeout: 60000 });
const afterReload = await titles(tabB);
persisted('and they survive a reload', JSON.stringify(afterReload) === JSON.stringify(afterTakeover), afterReload.join(','));

const tabC = await context.newPage();
await tabC.goto(app);
await tabC.getByText('Total Books').first().waitFor({ timeout: 30000 });
const forwardedCover = await coverStatus(tabC);
check('cover renders in a tab that forwards', !(await runsServer(tabC)) && /^[1-9]\d*x[1-9]/.test(forwardedCover), forwardedCover);

check('the demo bar is shown', await tabC.locator('#plainshelf-demo-bar').isVisible());

const noteState = persistent ? 'clearable' : 'unsaved';
const note = await tabC.locator(`#plainshelf-demo-note[data-state="${noteState}"]`)
  .waitFor({ timeout: 5000 }).then(() => true, () => false);
check('the demo bar warns where the shelf is kept', note,
  await tabC.locator('#plainshelf-demo-note').innerText().catch(() => 'missing'));

const persistPrompt = tabC.locator('#plainshelf-demo-persist');
const offered = await persistPrompt.isVisible();
check(persistent ? 'the demo bar offers to keep the shelf' : 'without OPFS it offers nothing to keep', offered === persistent);
let kept = false;
if (persistent && engine === 'chromium') {
  await tabC.locator('#plainshelf-demo-persist-keep').click();
  kept = await tabC.evaluate(() => navigator.storage.persisted());
  const answer = kept ? '#plainshelf-demo-note[data-state="kept"]' : '#plainshelf-demo-persist[data-declined="1"]';
  const shown = await tabC.locator(answer)
    .waitFor({ timeout: 5000 }).then(() => true, () => false);
  check('the demo bar shows the browser\'s answer', shown, `persisted=${kept}`);
}

const settingsTab = await context.newPage();
await settingsTab.goto(new URL('settings?tab=system', app).href);
const statusWanted = !persistent ? 'Not saved' : kept ? 'Kept:' : 'Not kept';
const status = await settingsTab.getByTestId('demo-storage-status').filter({ hasText: statusWanted })
  .waitFor({ timeout: 30000 }).then(() => true, () => false);
check('settings report the browser storage state', status,
  await settingsTab.getByTestId('demo-storage-status').innerText().catch(() => 'missing'));
check('settings offer to ask only while the shelf is not kept',
  await settingsTab.getByRole('button', { name: 'Ask to keep it' }).isVisible() === (persistent && !kept));
if (engine === 'chromium') {
  check('an answered prompt does not return in another tab', !(await settingsTab.locator('#plainshelf-demo-persist').isVisible()));
}

const barTexts = () => settingsTab.locator('#plainshelf-demo-bar').evaluate((bar) => ({
  label: bar.getAttribute('aria-label'),
  toggle: bar.querySelector('#plainshelf-demo-toggle span').textContent,
  parts: [...bar.querySelectorAll('#plainshelf-demo-panel button, #plainshelf-demo-panel span')].map((el) => el.textContent),
}));
const allTexts = ({ label, toggle, parts }) => [label, toggle, ...parts];
const waitForBarLanguage = (exportLabel) => settingsTab.locator('#plainshelf-demo-export')
  .filter({ hasText: exportLabel }).waitFor({ timeout: 30000 }).then(() => true, () => false);
const chooseLanguage = async (tab, current, next) => {
  await tab.getByRole('tab', { name: current.general }).click();
  await tab.getByRole('combobox', { name: current.language }).click();
  await tab.getByRole('option', { name: next }).click();
};
const englishBar = await barTexts();
await chooseLanguage(settingsTab, { general: 'General', language: 'Display language' }, '繁體中文');
const switched = await waitForBarLanguage('匯出書架');
const chineseBar = await barTexts();
check('the demo bar follows the language setting at once', switched && allTexts(chineseBar).every((text) => /\p{Script=Han}/u.test(text)),
  allTexts(chineseBar).join(' | '));
await settingsTab.reload();
check('and keeps it after a reload', await waitForBarLanguage('匯出書架'));
await settingsTab.evaluate(() => { document.documentElement.lang = ''; });
check('without a known language the demo bar is in English', await waitForBarLanguage('Export shelf') &&
  allTexts(await barTexts()).every((text) => text && !/\p{Script=Han}/u.test(text)));
await settingsTab.evaluate(() => { document.documentElement.lang = 'zh-Hant'; });
await chooseLanguage(settingsTab, { general: '一般', language: '介面語言' }, 'English');
check('switching back restores the English demo bar', await waitForBarLanguage('Export shelf') &&
  (await barTexts()).toggle === englishBar.toggle);
await settingsTab.close();

const phoneTab = await context.newPage();
await phoneTab.setViewportSize({ width: 390, height: 844 });
await phoneTab.goto(app);
const phoneToggle = phoneTab.locator('#plainshelf-demo-toggle');
await phoneToggle.waitFor({ timeout: 30000 });
await phoneTab.waitForTimeout(500);
const collapsedWidth = (await phoneTab.locator('#plainshelf-demo-bar').boundingBox())?.width ?? 0;
check('on a phone the demo bar starts collapsed',
  !(await phoneTab.locator('#plainshelf-demo-export').isVisible()) &&
  await phoneToggle.getAttribute('aria-expanded') === 'false' && collapsedWidth < 120, `width ${collapsedWidth}`);
await phoneToggle.click();
check('tapping it shows the demo tools', await phoneTab.locator('#plainshelf-demo-export').isVisible() &&
  await phoneToggle.getAttribute('aria-expanded') === 'true');
const needsAttention = await phoneTab.locator('#plainshelf-demo-persist').isVisible() ||
  await phoneTab.locator('#plainshelf-demo-note').getAttribute('data-state') === 'unsaved';
check('the collapsed bar marks what needs attention',
  await phoneTab.locator('#plainshelf-demo-alert').isVisible() === needsAttention, `needs attention: ${needsAttention}`);
if (persistent && !kept) {
  await phoneTab.evaluate(() => localStorage.removeItem('plainshelf-demo-persist-dismissed'));
  await phoneTab.reload();
  const marked = await phoneTab.locator('#plainshelf-demo-alert').waitFor({ timeout: 30000 }).then(() => true, () => false);
  check('an unanswered offer to keep the shelf marks the collapsed bar', marked &&
    await phoneToggle.getAttribute('aria-expanded') === 'false');
  await phoneTab.evaluate(() => localStorage.setItem('plainshelf-demo-persist-dismissed', '1'));
}
await phoneTab.close();
const [download] = await Promise.all([
  tabC.waitForEvent('download'),
  tabC.locator('#plainshelf-demo-export').click(),
]);
const zipBytes = await fs.readFile(await download.path());
const exportedTitles = await titles(tabB);
const zipNames = zipEntryNames(zipBytes);

check('export is a shelf zip', zipNames.length > 0 && zipNames.every((n) => /^(books|trash)\//.test(n)) &&
  exportedTitles.every((t) => zipNames.some((n) => n.endsWith(`${t.toLowerCase()}.bookpkg/book.json`))),
  `${zipNames.length} entries, ${exportedTitles.length} books`);
const extra = await callIn(tabB, 'POST', '/api/shelves/demo/books', { title: '匯入後應消失的書', folder: [] });
const dialogs = [];
tabC.on('dialog', (d) => {
  dialogs.push(`${d.type()}: ${d.message()}`);
  d.accept();
});
const [chooser] = await Promise.all([
  tabC.waitForEvent('filechooser'),
  tabC.locator('#plainshelf-demo-import').click(),
]);
if (persistent) {
  const reloaded = tabC.waitForEvent('load');
  await chooser.setFiles({ name: 'shelf.zip', mimeType: 'application/zip', buffer: zipBytes });
  await reloaded;
  await tabC.getByText('Total Books').first().waitFor({ timeout: 30000 });
  const importedTitles = await titles(tabC);
  check('import restores the exported shelf in every tab', extra.status === 201 &&
    JSON.stringify(importedTitles) === JSON.stringify(exportedTitles), importedTitles.join(','));
} else {
  await chooser.setFiles({ name: 'shelf.zip', mimeType: 'application/zip', buffer: zipBytes });
  await waitForImportRefusal(tabC);
  const after = await titles(tabC);
  check('without OPFS an import is refused, not lost', dialogs.length === 1 && dialogs[0].startsWith('alert:') &&
    after.includes('匯入後應消失的書'), dialogs.join(' | '));
}
const badImport = await tabC.evaluate(async () => (await window.plainshelfRequest({
  method: 'PUT', url: '/_demo/shelf.zip', headers: {}, body: new TextEncoder().encode('not a zip'),
})).status);
check('a file that is not a shelf zip is refused', badImport === 400, `status ${badImport}`);

const onePixelPNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
const cbz = storedZip('001.png', onePixelPNG);
const cbzImport = await tabC.evaluate(async (bytes) => {
  const form = new FormData();
  form.append('file', new File([new Uint8Array(bytes)], 'comic.cbz'));
  const r = await fetch('/api/shelves/demo/books/import', { method: 'POST', body: form });
  return { status: r.status, text: await r.text() };
}, [...cbz]);
check('a CBZ imports', cbzImport.status === 201, `status ${cbzImport.status} ${cbzImport.text.slice(0, 120)}`);
await settleWriteBehind(tabC);
const opfsTop = !persistent ? [] : await tabC.evaluate(async () => {
  const root = await (await navigator.storage.getDirectory()).getDirectoryHandle('plainshelf-demo', { create: true });
  const names = [];
  for await (const name of root.keys()) names.push(name);
  return names;
});
persisted('the CBZ import leaves no temp files in OPFS', !opfsTop.includes('tmp'), JSON.stringify(opfsTop));

const tabD = await context.newPage();
const linked = await tabD.goto(`${app}trash`);
await tabD.waitForFunction(() => document.title.startsWith('Trash'), null, { timeout: 30000 });
const landed = await tabD.evaluate(() => location.pathname + location.search);
check('a deep link opens its route', landed === `${base}trash`, `status ${linked.status()}, at ${landed}`);

if (engine === 'chromium') await folderSmoke();

async function folderSmoke() {
  const ctx = await browser.newContext();
  ctx.on('page', (tab) => tab.on('console', (m) => consoleLog.push(`[folder ${m.type()}] ${m.text()}`)));
  await ctx.addInitScript(() => {
    window.showDirectoryPicker = async () => (await navigator.storage.getDirectory())
      .getDirectoryHandle(localStorage.getItem('picked') ?? 'picked-folder', { create: true });
    FileSystemHandle.prototype.requestPermission = async () => {
      await window.grantFolderPermission();
      return 'granted';
    };
  });
  let folderPermission = 'granted';
  await ctx.exposeFunction('grantFolderPermission', () => { folderPermission = 'granted'; });
  await ctx.route('**/folder-permission', (route) => route.fulfill({ body: folderPermission }));
  const stubQueryPermission = () => {
    FileSystemHandle.prototype.queryPermission = async () => (await fetch('folder-permission')).text();
  };
  await ctx.route('**/server-worker.js', async (route) => {
    const response = await route.fetch();
    await route.fulfill({ response, body: `(${stubQueryPermission})();\n${await response.text()}` });
  });
  const tab = await ctx.newPage();
  tab.on('dialog', (d) => d.accept());
  const api = (method, url, body) => tab.evaluate(async ([method, url, body]) => {
    for (let i = 0; ; i++) {
      const r = await fetch(url, {
        method, headers: body ? { 'Content-Type': 'application/json' } : {}, body: body ? JSON.stringify(body) : undefined,
      });
      if (r.status !== 503 || i > 50) {
        const text = await r.text();
        return { status: r.status, body: text ? JSON.parse(text) : null };
      }
      await new Promise((ok) => setTimeout(ok, 100));
    }
  }, [method, url, body]);
  const shelfIDs = async () => (await api('GET', '/api/shelves')).body.map((s) => s.id).sort();
  const titlesIn = async (shelf) => (await api('GET', `/api/shelves/${shelf}/books`)).body.map((b) => b.meta.title).sort();
  const writeIn = (path, text) => tab.evaluate(async ([path, text]) => {
    const parts = path.split('/');
    let dir = await (await navigator.storage.getDirectory()).getDirectoryHandle('picked-folder', { create: true });
    for (const p of parts.slice(0, -1)) dir = await dir.getDirectoryHandle(p, { create: true });
    const w = await (await dir.getFileHandle(parts.at(-1), { create: true })).createWritable();
    await w.write(text);
    await w.close();
  }, [path, text]);
  const tree = () => tab.evaluate(async () => {
    const out = [];
    const walk = async (h, p) => {
      for await (const [name, child] of h.entries()) {
        out.push(`${p}${name}${child.kind === 'directory' ? '/' : ''}`);
        if (child.kind === 'directory') await walk(child, `${p}${name}/`);
      }
    };
    await walk(await (await navigator.storage.getDirectory()).getDirectoryHandle('picked-folder', { create: true }), '');
    return out.sort();
  });
  const openShelvesSettings = async () => {
    await tab.goto(new URL('settings?tab=shelves', app).href);
    await tab.getByRole('button', { name: 'Add a shelf' }).waitFor({ timeout: 30000 });
  };
  const startAdding = async (location, name) => {
    await tab.getByRole('button', { name: 'Add a shelf' }).click();
    await tab.getByTestId(`shelf-location-${location}`).click();
    await tab.getByTestId('shelf-name-input').fill(name);
  };
  const submitAdd = async () => {
    await tab.getByRole('button', { name: 'Add shelf', exact: true }).click();
    await tab.getByTestId('shelf-name-input').waitFor({ state: 'detached', timeout: 10000 });
  };

  await openShelvesSettings();
  check('folder: Demo Shelf offers no Modify or Delete',
    await tab.locator('tr', { hasText: 'Demo Shelf' }).getByRole('button').count() === 0);
  await startAdding('new', 'Novels');
  check('folder: the picker offers this browser and a folder, nothing remote',
    await tab.getByTestId('shelf-location-remote').count() === 0);
  await submitAdd();
  check('folder: a browser shelf is added beside the demo shelf', JSON.stringify(await shelfIDs()) === '["demo","novels"]',
    (await shelfIDs()).join(','));

  await tab.evaluate(async () => {
    localStorage.setItem('picked', 'not-a-shelf');
    const dir = await (await navigator.storage.getDirectory()).getDirectoryHandle('not-a-shelf', { create: true });
    await dir.getFileHandle('photo.jpg', { create: true });
  });
  await startAdding('existing', 'Mine');
  await tab.getByRole('button', { name: 'Browse...' }).click();
  const refused = await tab.getByText('neither empty nor a PlainShelf shelf').waitFor({ timeout: 5000 }).then(() => true, () => false);
  check('folder: a folder that is not a shelf is refused', refused);

  await tab.evaluate(() => localStorage.removeItem('picked'));
  await writeIn('books/.keep', '');
  await writeIn('notes-from-elsewhere.txt', 'keep me');
  await tab.getByRole('button', { name: 'Browse...' }).click();
  await tab.waitForFunction(() => document.querySelector('[data-testid="shelf-directory-input"]')?.value === 'picked-folder');
  await submitAdd();
  check('folder: a folder shelf is added', JSON.stringify(await shelfIDs()) === '["demo","mine","novels"]',
    (await shelfIDs()).join(','));

  const modifyLocation = async (shelf, { modify, cancel }) => {
    await tab.locator('tr', { hasText: shelf }).getByRole('button', { name: modify, exact: true }).click();
    const dialog = tab.getByRole('dialog');
    const location = dialog.locator('.shelf-modify-value').nth(1);
    await location.filter({ hasText: /\S/ }).waitFor({ timeout: 10000 });
    const text = await location.innerText();
    await dialog.getByRole('button', { name: cancel, exact: true }).click();
    await dialog.waitFor({ state: 'detached', timeout: 10000 });
    return text;
  };
  const english = { modify: 'Modify', cancel: 'Cancel' };
  const chinese = { modify: '修改', cancel: '取消' };
  const inEnglish = [await modifyLocation('Novels', english), await modifyLocation('Mine', english)];
  check('folder: shelf locations are in English', JSON.stringify(inEnglish) ===
    JSON.stringify(['This browser’s storage', '"picked-folder" on this computer']), inEnglish.join(' | '));
  await chooseLanguage(tab, { general: 'General', language: 'Display language' }, '繁體中文');
  await tab.getByRole('tab', { name: '書架' }).click();
  const inChinese = [await modifyLocation('Novels', chinese), await modifyLocation('Mine', chinese)];
  check('folder: shelf locations follow the language setting', JSON.stringify(inChinese) ===
    JSON.stringify(['這個瀏覽器的儲存空間', '這台電腦上的「picked-folder」']), inChinese.join(' | '));
  await tab.goto(app);
  const emptyShelfLocation = tab.locator('.empty-shelf-path-text');
  await emptyShelfLocation.waitFor({ timeout: 30000 });
  check('folder: so does the location on the empty shelf screen',
    await emptyShelfLocation.innerText() === '這台電腦上的「picked-folder」', await emptyShelfLocation.innerText());
  await tab.goto(new URL('settings?tab=general', app).href);
  await chooseLanguage(tab, { general: '一般', language: '介面語言' }, 'English');
  await openShelvesSettings();

  await api('POST', '/api/shelves/novels/books', { title: '瀏覽器書櫃的書', folder: [] });
  const created = await api('POST', '/api/shelves/mine/books', { title: '資料夾裡的書', folder: [] });
  await tab.evaluate(() => window.plainshelfFlush());
  const written = await tree();
  check('folder: the book is written into the folder with its raw name', created.status === 201 &&
    written.includes('books/資料夾裡的書.bookpkg/book.json'), written.join(','));
  check('folder: and not into the demo shelf', JSON.stringify(await titlesIn('demo')) === '[]');

  await writeIn('books/added-later.txt', 'added by another program');
  const id = created.body.meta.id;
  const moved = await api('PATCH', `/api/shelves/mine/books/${id}`, { folder: ['收藏'] });
  const second = (await api('POST', '/api/shelves/mine/books', { title: '要丟掉的書', folder: [] })).body.meta.id;
  const trashed = await api('DELETE', `/api/shelves/mine/books/${second}`);
  await tab.evaluate(() => window.plainshelfFlush());
  const afterMoves = await tree();
  check('folder: move and trash reach the folder', moved.status === 200 && trashed.status < 300 &&
    afterMoves.includes('books/收藏/資料夾裡的書.bookpkg/book.json') &&
    !afterMoves.includes('books/資料夾裡的書.bookpkg/') &&
    afterMoves.includes(`trash/books/${second}.bookpkg/book.json`) &&
    !afterMoves.includes('books/要丟掉的書.bookpkg/'), afterMoves.join(','));
  check('folder: files another program wrote are kept', afterMoves.includes('books/added-later.txt') &&
    afterMoves.includes('notes-from-elsewhere.txt'));

  await serverWorker(tab).evaluate(() => {
    const create = FileSystemFileHandle.prototype.createWritable;
    FileSystemFileHandle.prototype.createWritable = function (...args) {
      if (self.failWrites) return Promise.reject(new DOMException('disk full', 'QuotaExceededError'));
      return create.apply(this, args);
    };
    self.failWrites = true;
  });
  const movedBack = await api('PATCH', `/api/shelves/mine/books/${id}`, { folder: [] });
  await tab.evaluate(() => window.plainshelfFlush());
  const duringFailure = await tree();
  await serverWorker(tab).evaluate(() => { self.failWrites = false; });
  await tab.evaluate(() => window.plainshelfFlush());
  const afterRetry = await tree();
  check('folder: a failed write keeps the source until the retry succeeds', movedBack.status === 200 &&
    duringFailure.includes('books/收藏/資料夾裡的書.bookpkg/book.json') &&
    !duringFailure.includes('books/資料夾裡的書.bookpkg/book.json') &&
    afterRetry.includes('books/資料夾裡的書.bookpkg/book.json') &&
    !afterRetry.includes('books/收藏/資料夾裡的書.bookpkg/'),
  `during: ${duringFailure.filter((p) => p.endsWith('book.json')).join(',')}; after: ${afterRetry.filter((p) => p.endsWith('book.json')).join(',')}`);

  folderPermission = 'prompt';
  await openShelvesSettings();
  const asked = await tab.getByText('needs your permission').waitFor({ timeout: 10000 }).then(() => true, () => false);
  check('folder: after a reload the folder shelf waits for permission, the others open',
    asked && JSON.stringify(await shelfIDs()) === '["demo","novels"]' &&
    JSON.stringify(await titlesIn('novels')) === '["瀏覽器書櫃的書"]', (await shelfIDs()).join(','));
  await tab.locator('tr', { hasText: 'Mine' }).getByRole('button', { name: 'Retry' }).click();
  await tab.getByText('needs your permission').waitFor({ state: 'detached', timeout: 10000 });
  check('folder: Retry reopens it with its books', JSON.stringify(await titlesIn('mine')) === '["資料夾裡的書"]',
    (await titlesIn('mine')).join(','));

  const row = tab.locator('tr', { hasText: 'Mine' });
  await row.getByRole('button', { name: 'Delete' }).click();
  await tab.getByRole('button', { name: 'Delete shelf' }).click();
  await tab.waitForFunction(() => !document.body.innerText.includes('picked-folder') &&
    ![...document.querySelectorAll('td')].some((td) => td.textContent.trim() === 'Mine'), null, { timeout: 10000 });
  check('folder: removing the shelf leaves the folder as it was', JSON.stringify(await shelfIDs()) === '["demo","novels"]' &&
    JSON.stringify(await tree()) === JSON.stringify(afterRetry));
  await ctx.close();
}

{
  const wasm = await fs.readFile(path.join(dir, base, 'wasm/plainshelf.wasm'));
  const half = Math.floor(wasm.length / 2);
  let stalled;
  const front = http.createServer((req, res) => {
    if (req.url.endsWith('/plainshelf.wasm')) {
      res.writeHead(200, { 'content-type': 'application/wasm' });
      res.write(wasm.subarray(0, half));
      stalled = res;
      return;
    }
    const headScriptDelay = req.url.endsWith('/toolbar.js') ? 1500 : 0;
    setTimeout(() => http.get(origin + req.url, (upstream) => {
      res.writeHead(upstream.statusCode, upstream.headers);
      upstream.pipe(res);
    }), headScriptDelay);
  });
  await new Promise((ok) => front.listen(0, '127.0.0.1', ok));
  const slowApp = `http://127.0.0.1:${front.address().port}${base}`;

  const waitHalfway = (tab) => tab.waitForFunction(() => {
    const bar = document.querySelector('#plainshelf-demo-loading [role=progressbar]');
    return ['49', '50'].includes(bar?.getAttribute('aria-valuenow')) && document.documentElement.lang === 'zh-Hant';
  }, null, { timeout: 15000 }).then(() => true, () => false);
  const waitGone = (card) => card.waitFor({ state: 'detached', timeout: 30000 }).then(() => true, () => false);
  const openStalled = async () => {
    const ctx = await browser.newContext({ locale: 'zh-TW' });
    const tab = await ctx.newPage();
    await tab.goto(slowApp);
    const halfway = await waitHalfway(tab);
    const card = tab.locator('#plainshelf-demo-loading');
    return { ctx, tab, card, halfway, text: halfway ? (await card.innerText()).replace(/\s+/g, ' ') : '' };
  };

  const slow = await openStalled();
  check('a slow download shows its progress in the interface language', slow.halfway && slow.text.includes('正在下載'), slow.text);
  if (process.argv[3]) await slow.tab.screenshot({ path: process.argv[3].replace(/(\.\w+)?$/, '-loading$1') });
  stalled.end(wasm.subarray(half));
  const finished = await waitGone(slow.card);
  check('the progress goes away once the server runs', finished && await slow.tab.evaluate(() => window.plainshelfServing === true));
  await slow.ctx.close();

  const broken = await openStalled();
  stalled.destroy();
  const retry = broken.card.getByRole('button', { name: '再試一次' });
  const offered = await retry.waitFor({ timeout: 10000 }).then(() => true, () => false);
  const brokenText = (await broken.tab.innerText('body')).replace(/\s+/g, ' ');
  check('a failed download offers a retry instead of shelf setup',
    offered && brokenText.includes('Demo 載入失敗') && !brokenText.includes('尚未設定書架') && !brokenText.includes('請先設定至少一個書架'),
    brokenText);
  if (process.argv[3]) await broken.tab.screenshot({ path: process.argv[3].replace(/(\.\w+)?$/, '-failed$1') });
  await retry.click();
  const retried = await waitHalfway(broken.tab);

  const waiting = await broken.ctx.newPage();
  await waiting.goto(slowApp);
  stalled.destroy();
  await retry.waitFor({ timeout: 10000 });
  const tookOver = await waitHalfway(waiting);
  stalled.end(wasm.subarray(half));
  const recovered = await waitGone(broken.card);
  const shelfShown = (tab) => tab.getByText('Demo Shelf').first().waitFor({ timeout: 10000 }).then(() => true, () => false);
  check('retry downloads again, and a waiting tab takes over for one that failed',
    retried && tookOver && recovered && await shelfShown(broken.tab) && await shelfShown(waiting),
    `retried=${retried}, tookOver=${tookOver}, recovered=${recovered}`);
  await broken.ctx.close();
  front.close();
}

await browser.close();
srv.close();
process.exit(failed ? 1 : 0);
