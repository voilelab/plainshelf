import { expect, test, type FrameLocator, type Page } from '@playwright/test';
import fs from 'node:fs';
import net, { type AddressInfo } from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { useServer } from './support/server';
import {
  hostileEpubColor,
  hostileEpubTitle,
  verticalEpubTitle,
  writeHostileEpubFixture,
  writeVerticalEpubFixture
} from './support/epub';

const getServer = useServer();
let fixtureDir = '';
let outsideServer: net.Server;
let outsideConnections = 0;

test.beforeAll(async () => {
  fixtureDir = fs.mkdtempSync(path.join(os.tmpdir(), 'plainshelf-epub-original-'));
  outsideServer = net.createServer((socket) => {
    outsideConnections += 1;
    socket.destroy();
  });
  await new Promise<void>((resolve) => outsideServer.listen(0, '127.0.0.1', resolve));
});

test.afterAll(async () => {
  await new Promise((resolve) => outsideServer.close(resolve));
  fs.rmSync(fixtureDir, { recursive: true, force: true });
});

async function showControls(page: Page): Promise<void> {
  await expect(page.getByTestId('epub-page')).toBeVisible();
  const toggle = page.locator('.reader-toggle');
  if ((await toggle.getAttribute('aria-expanded')) === 'false') await toggle.press('Enter');
  await expect(toggle).toHaveAttribute('aria-expanded', 'true');
}

async function clickPage(page: Page, place: 'left' | 'middle' | 'right'): Promise<void> {
  const { width, height } = page.viewportSize()!;
  await page.mouse.click(width * { left: 0.1, middle: 0.5, right: 0.9 }[place], height / 2);
}

async function dropFrameListeners(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const { get } = Object.getOwnPropertyDescriptor(HTMLIFrameElement.prototype, 'contentDocument')!;
    Object.defineProperty(HTMLIFrameElement.prototype, 'contentDocument', {
      get() {
        const frameDocument = get!.call(this) as Document | null;
        if (frameDocument) frameDocument.addEventListener = () => {};
        return frameDocument;
      }
    });
  });
}

async function importAndView(page: Page, file: string, title: string): Promise<FrameLocator> {
  await page.goto(`${getServer().baseUrl}/books`);
  await page.getByRole('button', { name: /^Import/ }).click();
  await page.getByRole('menuitem', { name: 'Import from files' }).click();
  const dialog = page.getByRole('dialog', { name: 'Import Book' });
  await dialog.locator('input[type="file"]').setInputFiles(file);
  await dialog.getByRole('button', { name: 'Import', exact: true }).click();
  await dialog.getByRole('button', { name: 'Done' }).click();
  await page.locator('.book-card-view').getByRole('heading', { name: title, exact: true }).click();
  await page.getByTestId('view-epub-original').click();
  const book = page.frameLocator('[data-testid="epub-page"] iframe');
  await showControls(page);
  await expect(page.getByText('The book may look different here')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByText('The book may look different here')).toBeHidden();
  return book;
}

test('shows an original EPUB with its own layout, keeps its scripts and outside links inert, and reopens where it was left', async ({ page, browserName }) => {
  const outsideOrigin = `http://127.0.0.1:${(outsideServer.address() as AddressInfo).port}`;
  const libraryRequests: string[] = [];
  page.on('request', (request) => {
    if (/epubViewer|EpubOriginalView/.test(request.url())) libraryRequests.push(request.url());
  });
  const next = page.getByRole('button', { name: 'Next', exact: true });

  await page.goto(`${getServer().baseUrl}/books`);
  await expect(page.getByRole('heading', { name: 'All books' })).toBeVisible();
  expect(libraryRequests).toEqual([]);

  const book = await importAndView(page, writeHostileEpubFixture(fixtureDir, outsideOrigin), hostileEpubTitle);
  await expect(book.getByRole('heading', { name: 'Opening' })).toHaveCSS('color', hostileEpubColor);
  await expect
    .poll(() => book.getByAltText('Kept figure').evaluate((image: HTMLImageElement) => image.naturalWidth))
    .toBe(40);
  expect(libraryRequests.length).toBeGreaterThan(0);
  await expect(page.locator('[data-testid="epub-page"] iframe')).toHaveAttribute('sandbox', 'allow-same-origin');

  const jump = book.getByText('Jump ahead');
  const linkWorks = (await jump.getAttribute('href')) !== null;
  if (browserName === 'chromium') expect(linkWorks).toBe(true);
  await jump.click();
  if (!linkWorks) {
    await expect(book.getByRole('heading', { name: 'Opening' })).toBeVisible();
    await showControls(page);
    await page.getByRole('button', { name: 'Contents' }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Middle' }).click();
    await expect(book.getByRole('heading', { name: 'Middle' })).toBeInViewport();
  } else {
    await expect(book.getByText('Landed in the middle.')).toBeInViewport();
  }

  const savedPosition = () => page.evaluate(() => {
    const key = Object.keys(localStorage).find((name) => name.startsWith('epub-position:'));
    return key ? localStorage.getItem(key) : null;
  });
  const scrollPosition = () =>
    page.locator('[data-testid="epub-page"] .epub-container').evaluate((element) => [element.scrollLeft, element.scrollTop]);
  await expect.poll(savedPosition).toContain('/6/4!');
  const beforeTurn = await savedPosition();
  await showControls(page);
  await next.click();
  await expect.poll(savedPosition).not.toBe(beforeTurn);
  const afterTurn = await savedPosition();
  if (linkWorks) {
    await clickPage(page, 'middle');
    await expect(next).toBeHidden();
    await clickPage(page, 'left');
    await expect.poll(savedPosition).toBe(beforeTurn);
    await clickPage(page, 'right');
    await expect.poll(savedPosition).toBe(afterTurn);
  }
  await showControls(page);
  const slider = page.getByRole('slider', { name: 'Position in the book' });
  const beforeJump = await savedPosition();
  const bar = (await slider.boundingBox())!;
  await page.mouse.move(bar.x + bar.width / 2, bar.y + bar.height / 2);
  await page.mouse.down();
  await page.mouse.move(bar.x + bar.width, bar.y + bar.height / 2, { steps: 4 });
  await expect(page.locator('.reader-seek-preview')).toContainText('100%');
  await page.mouse.up();
  await expect(slider).toHaveAttribute('aria-valuenow', '100');
  await expect.poll(savedPosition).not.toBe(beforeJump);
  await page.keyboard.press('Alt+ArrowLeft');
  await expect.poll(savedPosition).toBe(beforeJump);
  await expect(page.getByRole('button', { name: 'Forward again' })).toBeEnabled();

  await page.keyboard.press('Control+f');
  await page.getByLabel('Text to find in this book').fill('LINE 40');
  await expect(page.locator('.reader-search-hit')).toHaveCount(3);
  await page.keyboard.press('Enter');
  await expect(book.getByText('Line 40.').first()).toBeInViewport();
  const markedText = () => page.locator('[data-testid="epub-page"] iframe').evaluate((frame: HTMLIFrameElement) => {
    const { CSS: css } = frame.contentWindow as Window & typeof globalThis;
    return [...(css.highlights?.get('reader-search-current') ?? [])].map(String);
  });
  if (browserName === 'chromium') expect(await markedText()).toEqual(['Line 40']);
  await page.getByRole('group', { name: 'Search results' }).getByRole('button').nth(2).click();
  await expect(page.getByText('2 / 3')).toBeVisible();
  await expect(book.getByText('Line 40.').first()).toBeInViewport();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('group', { name: 'Search results' })).toBeHidden();
  await expect(book.getByText('Line 40.').first()).toBeInViewport();
  expect(await markedText()).toEqual([]);
  await page.keyboard.press('Alt+ArrowLeft');
  await expect.poll(savedPosition).toBe(beforeJump);

  const left = await scrollPosition();
  const cfi = await savedPosition();
  await page.reload();
  await expect(book.getByRole('heading', { name: 'Middle' })).toBeAttached();
  await expect.poll(scrollPosition).toEqual(left);
  expect(await savedPosition()).toBe(cfi);

  expect(await page.evaluate(() => JSON.stringify(localStorage))).not.toContain('char_offset');
  expect(await page.evaluate(() => (window as { __PLAINSHELF_SECURITY__?: { token?: string } }).__PLAINSHELF_SECURITY__?.token)).toBeTruthy();
  expect(await page.evaluate(() => (window as { stolenToken?: string }).stolenToken)).toBeUndefined();
  expect(outsideConnections).toBe(0);

  const viewUrl = page.url();
  await page.route(viewUrl, async (route) => {
    const response = await route.fetch();
    const headers = response.headers();
    delete headers['content-security-policy'];
    await route.fulfill({ response, headers });
  });
  const unprotected = await page.reload();
  expect(unprotected!.headers()['content-security-policy']).toBeUndefined();
  await expect(book.getByRole('heading', { name: 'Middle' })).toBeAttached();
  await showControls(page);
  await page.getByRole('button', { name: 'Contents' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Opening' }).click();
  await expect(book.getByRole('heading', { name: 'Opening' })).toHaveCSS('color', hostileEpubColor);
  await expect
    .poll(() => book.getByAltText('Kept figure').evaluate((image: HTMLImageElement) => image.naturalWidth))
    .toBe(40);
  await page.waitForLoadState('networkidle');
  expect(outsideConnections).toBe(0);
  await page.unroute(viewUrl);

  const vertical = await importAndView(page, writeVerticalEpubFixture(fixtureDir), verticalEpubTitle);
  await expect(vertical.locator('html')).toHaveCSS('writing-mode', 'vertical-rl');
  await showControls(page);
  const boxes = await Promise.all([next.boundingBox(), page.getByRole('button', { name: 'Prev', exact: true }).boundingBox()]);
  expect(boxes[0]!.x).toBeLessThan(boxes[1]!.x);
  const start = await scrollPosition();
  await page.keyboard.press('ArrowLeft');
  await expect.poll(scrollPosition).not.toEqual(start);
  if (linkWorks) {
    await clickPage(page, 'right');
    await expect.poll(scrollPosition).toEqual(start);
  }

  await page.keyboard.press('Control+f');
  await page.getByLabel('Text to find in this book').fill('line 30.');
  await expect(page.locator('.reader-search-hit')).toHaveCount(1);
  await page.keyboard.press('Enter');
  await expect(vertical.getByText('Line 30.')).toBeInViewport();
  if (browserName === 'chromium') await expect.poll(markedText).toEqual(['Line 30.']);
  await page.keyboard.press('Escape');

  await dropFrameListeners(page);
  await page.reload();
  await expect(vertical.locator('html')).toHaveCSS('writing-mode', 'vertical-rl');
  const beforeButton = await scrollPosition();
  await next.click();
  await expect.poll(scrollPosition).not.toEqual(beforeButton);
  await page.getByRole('button', { name: 'Reading controls' }).last().click();
  await expect(page.getByRole('button', { name: 'Back', exact: true })).toBeVisible();

  await page.route('**/sources/*/download', (route) => route.fulfill({ body: 'not a zip archive' }));
  await page.reload();
  await expect(page.getByRole('alert')).toContainText('damaged or not supported');
  await page.unroute('**/sources/*/download');
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Download original' }).click()
  ]);
  expect(download.suggestedFilename()).toBe(`${verticalEpubTitle}.epub`);
});
