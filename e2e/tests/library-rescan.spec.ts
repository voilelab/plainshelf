import { promises as fs } from 'node:fs';
import path from 'node:path';
import { expect, test, type Locator, type Page } from '@playwright/test';
import { startServer } from './support/server';
import { importBookAs, importHelloBook } from './support/books';
import { failNextScan } from './support/incident';
import { openReaderTab, showReaderControls } from './support/reader';

async function writeBookIntoShelf(
  shelfDir: string,
  dirName: string,
  bookID: string,
  title: string
): Promise<void> {
  const bookDir = path.join(shelfDir, 'books', `${dirName}.bookpkg`);
  await fs.mkdir(bookDir, { recursive: true });
  await fs.writeFile(
    path.join(bookDir, 'book.json'),
    JSON.stringify({ schema_version: 1, id: bookID, title })
  );
}

async function lineCount(locator: Locator): Promise<number> {
  return locator.evaluate((element) => {
    const range = document.createRange();
    range.selectNodeContents(element);
    return new Set([...range.getClientRects()].map((rect) => Math.round(rect.top))).size;
  });
}

async function expectToolbarOnOneRow(page: Page, message: string): Promise<void> {
  const heights = await page.locator('.bookshelf-toolbar').evaluate((toolbar) => ({
    toolbar: toolbar.getBoundingClientRect().height,
    tallestChild: Math.max(...[...toolbar.children].map((child) => child.getBoundingClientRect().height))
  }));
  expect(heights.toolbar, message).toBeLessThanOrEqual(heights.tallestChild + 1);
}

async function expectLibraryHeaderFits1024(page: Page): Promise<void> {
  await page.setViewportSize({ width: 1024, height: 768 });
  const title = page.locator('.bookshelf-title');
  await expect(title).toBeVisible();
  expect(await lineCount(title), 'title should stay on one line').toBe(1);
  await expectToolbarOnOneRow(page, 'toolbar should not wrap at 1024px');

  await page.getByRole('searchbox').fill('hello');
  await expect(page.locator('.search-clear-btn')).toBeVisible();
  await expectToolbarOnOneRow(page, 'the search clear button should not wrap the toolbar');
  await page.getByRole('searchbox').fill('');
}

async function openLongBook(page: Page, dir: string): Promise<Page> {
  const longBook = path.join(dir, 'long.txt');
  await fs.mkdir(dir, { recursive: true });
  await fs.writeFile(longBook, Array.from({ length: 200 }, (_, i) => `Paragraph ${i + 1}.`).join('\n\n'));
  await importBookAs(page, longBook, 'margin-book');
  await page.locator('.book-card-view').getByRole('heading', { name: 'margin-book', exact: true }).click();
  const reader = await openReaderTab(page, () => page.getByRole('button', { name: 'Start reading' }).click());
  await reader.setViewportSize({ width: 1440, height: 900 });
  await expect(reader.getByText('Paragraph 1.', { exact: true })).toBeVisible();
  return reader;
}

async function expectBackdropBesidePage(reader: Page): Promise<void> {
  const margin = { x: 60, y: 450 };
  const none = 'rgba(0, 0, 0, 0)';
  const sage = 'rgb(223, 233, 223)';
  const fill = () => reader.locator('.reader-stage').evaluate((stage) => getComputedStyle(stage).backgroundColor);
  const scrollTop = () => reader.locator('.reader-content').evaluate((content) => content.scrollTop);

  await reader.mouse.move(margin.x, margin.y);
  await reader.mouse.wheel(0, 600);
  await expect.poll(scrollTop).toBeGreaterThan(300);
  const before = await scrollTop();

  await showReaderControls(reader);
  await reader.getByRole('button', { name: 'Choose reading font, theme and layout' }).click();
  const toggle = reader.getByRole('switch', { name: 'Show the shelf background beside the page' });
  await expect(toggle).not.toBeChecked();
  expect(await fill()).toBe(none);
  await toggle.click();
  await expect(toggle).toBeChecked();
  expect(await fill()).toBe(sage);
  await reader.getByRole('button', { name: 'Done' }).click();
  expect(await scrollTop(), 'switching keeps the reading position').toBe(before);

  await reader.mouse.move(margin.x, margin.y);
  await reader.mouse.wheel(0, 600);
  await expect.poll(scrollTop, 'the wheel works over the margin').toBeGreaterThan(before + 300);

  await reader.evaluate(() => {
    localStorage.setItem('reader-reading-mode', 'pages');
    localStorage.setItem('reader-desktop-controls-hint-seen', '1');
  });
  await reader.reload();
  await expect(reader.locator('.reader-content--paged')).toBeVisible();
  expect(await fill()).toBe(sage);
  await expect.poll(scrollTop).toBeGreaterThan(300);
  const paged = await scrollTop();
  await reader.mouse.click(margin.x, margin.y);
  await expect.poll(scrollTop, 'a click on the margin turns the page').toBeLessThan(paged);

  await reader.setViewportSize({ width: 960, height: 900 });
  expect(await fill()).toBe(none);
}

test('library toolbar menu rescans the shelf and picks a background the reader shows beside the page', async ({ page }, testInfo) => {
  const server = await startServer();

  try {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(`${server.baseUrl}/books`);
    await importHelloBook(page);
    await expect(page.getByText('1 book', { exact: true })).toBeVisible();

    const toolbar = page.locator('.bookshelf-toolbar');
    await expect(toolbar.getByRole('button', { name: 'Shelf background' })).toHaveCount(0);
    await expect(toolbar.getByRole('button', { name: 'Update book list' })).toHaveCount(0);
    await expect(toolbar.getByRole('button', { name: /^Filter/ })).toBeVisible();
    await expect(toolbar.getByRole('searchbox')).toBeVisible();
    await expect(toolbar.getByRole('button', { name: /^Import/ })).toBeVisible();

    await expectLibraryHeaderFits1024(page);
    await page.evaluate(() => window.localStorage.setItem('plainshelf.locale', 'zh-Hant'));
    await page.reload();
    await expectLibraryHeaderFits1024(page);
    await page.evaluate(() => window.localStorage.setItem('plainshelf.locale', 'en'));
    await page.setViewportSize({ width: 1440, height: 900 });

    await writeBookIntoShelf(server.shelfDir, 'dropped-in', 'drop1nkb', 'Dropped In');

    await page.reload();
    await expect(page.getByText('1 book', { exact: true })).toBeVisible();

    const moreActions = page.getByRole('button', { name: 'More library actions' });
    const menu = page.getByRole('menu');
    const rescan = menu.getByRole('menuitem', { name: 'Update book list' });

    await failNextScan(page, 'K7MQ4XZB');
    await moreActions.click();
    await rescan.click();
    const incident = page.locator('.error-incident');
    await expect(incident).toContainText('K7MQ4XZB');
    await page.keyboard.press('Escape');
    await expect(menu).toHaveCount(0);

    let releaseScan!: () => void;
    const scanReleased = new Promise<void>((resolve) => { releaseScan = resolve; });
    await page.route('**/scans', async (route) => {
      await scanReleased;
      await route.continue();
    });

    await moreActions.click();
    await expect(rescan).toBeEnabled();
    await rescan.click();
    await expect(menu.getByRole('menuitem', { name: 'Updating…' })).toBeDisabled();
    releaseScan();

    await expect(
      page.locator('.book-card-view').getByRole('heading', { name: 'Dropped In', exact: true })
    ).toBeVisible();
    await expect(page.getByText('2 books', { exact: true })).toBeVisible();

    // Reka UI 2.10.5 duplicates toast text in a visually hidden alert; the visible body is teleported into ToastViewport.
    const toast = page.locator('.reka-toast-viewport .reka-toast');
    await expect(toast).toHaveText(/Found 2 books in 1 folder\b/);
    const toastBox = await toast.boundingBox();
    expect(900 - (toastBox!.y + toastBox!.height), 'toast gap without a tab bar').toBeCloseTo(16, 0);
    expect(1440 - (toastBox!.x + toastBox!.width), 'toast gap to the right edge').toBeCloseTo(16, 0);
    const incidentBox = await incident.boundingBox();
    expect(900 - (incidentBox!.y + incidentBox!.height), 'incident gap without a tab bar').toBeCloseTo(16, 0);
    expect(incidentBox!.x, 'incident gap to the left edge').toBeCloseTo(16, 0);
    await toast.getByRole('button', { name: 'Dismiss notification' }).click();
    await expect(toast).toHaveCount(0);

    await expect(menu).toHaveCount(0);
    await moreActions.click();
    await expect(rescan).toBeEnabled();
    await expect(menu).not.toContainText('Found');
    await expect(menu.getByRole('menuitem')).toHaveText(['Update book list', 'Shelf background']);

    await menu.getByRole('menuitem', { name: 'Shelf background' }).click();
    const picker = page.getByRole('dialog', { name: 'Shelf background' });
    await picker.getByRole('radio', { name: 'Sage' }).click();
    await expect(picker.getByRole('radio', { name: 'Sage' })).toBeChecked();
    await picker.getByRole('button', { name: 'Done' }).click();
    await expect(picker).toHaveCount(0);

    await expectBackdropBesidePage(await openLongBook(page, testInfo.outputDir));
  } finally {
    await server.dispose();
  }
});
