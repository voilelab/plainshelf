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
  await expect(page.getByText('The book may look different here')).toBeVisible();
  return page.frameLocator('[data-testid="epub-page"] iframe');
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
  await next.click();
  await expect.poll(savedPosition).not.toBe(beforeTurn);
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
  const boxes = await Promise.all([next.boundingBox(), page.getByRole('button', { name: 'Prev', exact: true }).boundingBox()]);
  expect(boxes[0]!.x).toBeLessThan(boxes[1]!.x);
  const start = await scrollPosition();
  await page.keyboard.press('ArrowLeft');
  await expect.poll(scrollPosition).not.toEqual(start);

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
