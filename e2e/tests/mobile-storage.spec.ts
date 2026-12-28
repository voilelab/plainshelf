import { expect, test, type Page } from '@playwright/test';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { useServer } from './support/server';
import { importBookAs, importBookFromPath, helloFixturePath, anotherFixturePath } from './support/books';
import { writePdfFixture } from './support/pdf';
import {
  connectMobile,
  reopenMobileAt,
  getBookIdByTitle,
  downloadBookViaHook,
  removeDownloadViaHook,
  getDownloadStateViaHook,
  getReadProgressViaHook,
  getCurrentSourceIdViaHook,
  getBookContentViaHook,
  getSourceContentViaHook,
  goOffline,
  goOnline,
  showMobileReaderControls
} from './support/mobile';


const getServer = useServer();

async function scrollReaderToMiddle(page: Page): Promise<void> {
  await page.locator('.reader-content').evaluate((element) => {
    Object.defineProperty(element, 'scrollHeight', { configurable: true, value: 1_000 });
    Object.defineProperty(element, 'clientHeight', { configurable: true, value: 100 });
    Object.defineProperty(element, 'scrollTop', { configurable: true, value: 450, writable: true });
    element.dispatchEvent(new Event('scroll'));
  });
}

test('downloads books for offline reading and isolates removal between books', async ({ page }) => {
  const { baseUrl } = getServer();

  await page.goto(`${baseUrl}/books`);
  await importBookAs(page, helloFixturePath, 'storage-offline-hello');
  await importBookAs(page, anotherFixturePath, 'storage-offline-another');
  await importBookAs(page, anotherFixturePath, 'storage-online-only');

  await connectMobile(page, baseUrl);
  const onlineOnlyRow = page.getByRole('heading', { name: 'storage-online-only', exact: true });
  const offlineNotice = page.locator('.downloaded-only-notice');
  await expect(onlineOnlyRow).toBeVisible();
  await expect(offlineNotice).toHaveCount(0);

  const helloId = await getBookIdByTitle(page, 'storage-offline-hello');
  const anotherId = await getBookIdByTitle(page, 'storage-offline-another');
  expect(helloId).not.toBe(anotherId);

  await downloadBookViaHook(page, helloId);
  await downloadBookViaHook(page, anotherId);

  expect(await getDownloadStateViaHook(page, helloId)).toBe('downloaded');
  expect(await getDownloadStateViaHook(page, anotherId)).toBe('downloaded');

  const helloSourceId = await getCurrentSourceIdViaHook(page, helloId);
  const anotherSourceId = await getCurrentSourceIdViaHook(page, anotherId);

  await goOffline(page);
  await reopenMobileAt(page, baseUrl, '/books');
  const helloRow = page
    .locator('.book-card-view')
    .getByRole('heading', { name: 'storage-offline-hello', exact: true });
  await expect(helloRow).toBeVisible();
  await expect(offlineNotice).toContainText('Only downloaded books are listed');
  await expect(onlineOnlyRow).toHaveCount(0);
  await helloRow.click();
  await expect(page).toHaveURL(/\/books\/[^/]+$/);
  await expect(page.getByRole('button', { name: 'Start reading' })).toBeVisible();
  await reopenMobileAt(page, baseUrl, `/reader/${helloId}`);
  await expect(page.getByText('Hello from PlainShelf E2E.')).toBeVisible();

  await reopenMobileAt(page, baseUrl, '/books');
  await expect(offlineNotice).toBeVisible();
  await goOnline(page);
  await offlineNotice.getByRole('button', { name: 'Retry' }).click();
  await expect(offlineNotice).toHaveCount(0);
  await expect(onlineOnlyRow).toBeVisible();
  await removeDownloadViaHook(page, helloId);

  await goOffline(page);

  expect(await getDownloadStateViaHook(page, helloId)).toBe('not_downloaded');
  expect(await getDownloadStateViaHook(page, anotherId)).toBe('downloaded');

  expect(await getBookContentViaHook(page, helloId)).toBeNull();
  expect(await getSourceContentViaHook(page, helloId, helloSourceId)).toBeNull();

  expect(await getBookContentViaHook(page, anotherId)).toContain('Another book for PlainShelf E2E.');
  expect(await getSourceContentViaHook(page, anotherId, anotherSourceId)).toContain(
    'Another book for PlainShelf E2E.'
  );
});

test('automatically persists reading progress across app restarts', async ({ page }) => {
  const { baseUrl } = getServer();

  await page.goto(`${baseUrl}/books`);
  await importBookAs(page, helloFixturePath, 'storage-progress');

  await connectMobile(page, baseUrl);
  const helloId = await getBookIdByTitle(page, 'storage-progress');
  await downloadBookViaHook(page, helloId);

  await reopenMobileAt(page, baseUrl, `/reader/${helloId}`);
  await expect(page.getByText('Hello from PlainShelf E2E.')).toBeVisible();

  await showMobileReaderControls(page);
  await expect(page.getByRole('button', { name: /bookmark/i })).toHaveCount(0);

  await scrollReaderToMiddle(page);
  await page.getByRole('button', { name: 'Back' }).click();
  await expect(page).toHaveURL(new RegExp(`/books/${helloId}$`));

  const savedProgress = await getReadProgressViaHook(page, helloId);
  expect(savedProgress.char_offset).toBeGreaterThan(0);

  await goOffline(page);
  await reopenMobileAt(page, baseUrl, `/reader/${helloId}`);
  await expect(page.getByText('Hello from PlainShelf E2E.')).toBeVisible();

  const reloadedProgress = await getReadProgressViaHook(page, helloId);
  expect(reloadedProgress.char_offset).toBe(savedProgress.char_offset);

  await removeDownloadViaHook(page, helloId);
  await goOnline(page);
  await reopenMobileAt(page, baseUrl, '/books');
  expect((await getReadProgressViaHook(page, helloId)).char_offset).toBe(savedProgress.char_offset);
});

test('reads a downloaded PDF offline, turning pages and keeping the page it left', async ({ page }) => {
  const { baseUrl } = getServer();
  const fixtureDir = fs.mkdtempSync(path.join(os.tmpdir(), 'plainshelf-mobile-pdf-'));
  try {
    await page.goto(`${baseUrl}/books`);
    await importBookFromPath(page, writePdfFixture(fixtureDir, 'offline-manual.pdf'));
  } finally {
    fs.rmSync(fixtureDir, { recursive: true, force: true });
  }

  await connectMobile(page, baseUrl);
  const pdfId = await getBookIdByTitle(page, 'offline-manual');
  await downloadBookViaHook(page, pdfId);
  expect(await getDownloadStateViaHook(page, pdfId)).toBe('downloaded');

  await goOffline(page);
  await reopenMobileAt(page, baseUrl, `/reader/${pdfId}`);
  const counter = page.locator('.comic-count');
  await expect(counter).toHaveText('1 / 3');
  await expect(page.locator('canvas[aria-label="Page 1"]')).toBeVisible();

  await page.keyboard.press('ArrowRight');
  await expect(counter).toHaveText('2 / 3');
  await expect(page.locator('canvas[aria-label="Page 2"]')).toBeVisible();
  await expect.poll(async () => (await getReadProgressViaHook(page, pdfId)).char_offset).toBe(1);

  await reopenMobileAt(page, baseUrl, `/reader/${pdfId}`);
  await expect(counter).toHaveText('2 / 3');
  await expect(page.locator('canvas[aria-label="Page 2"]')).toBeVisible();
});
