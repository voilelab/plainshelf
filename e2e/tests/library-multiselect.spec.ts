import { expect, test, type Page } from '@playwright/test';
import { useServer } from './support/server';
import { anotherFixturePath, helloFixturePath, importBookAs } from './support/books';
import { addFolder, allBooksRow, selectAllBooks, selectFolder } from './support/folders';
import { connectMobile, reopenMobileAt } from './support/mobile';

const getServer = useServer();

async function expectNoHorizontalScroll(page: Page): Promise<void> {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow, 'page should not scroll horizontally').toBeLessThanOrEqual(0);
}

test('moves the selected books from the toolbar in card view and the right-click menu in list, title and spine views', async ({ page }) => {
  const { baseUrl } = getServer();

  await page.goto(`${baseUrl}/books`);
  await importBookAs(page, helloFixturePath, 'ms-move-hello');
  await importBookAs(page, anotherFixturePath, 'ms-move-another');
  await addFolder(page, 'ms-move-target');
  await selectAllBooks(page);
  await addFolder(page, 'ms-move-list');
  await selectAllBooks(page);
  await addFolder(page, 'ms-move-title');
  await selectAllBooks(page);
  await addFolder(page, 'ms-move-spine');
  await selectAllBooks(page);

  await page.getByLabel('Select ms-move-hello', { exact: true }).check({ force: true });
  await page.getByLabel('Select ms-move-another', { exact: true }).check({ force: true });
  const selectionToolbar = page.getByRole('toolbar', { name: 'Selected books actions' });
  await expect(selectionToolbar.getByText('2 selected')).toBeVisible();

  await selectionToolbar.getByRole('button', { name: 'Move', exact: true }).click();
  const moveDialog = page.getByRole('dialog', { name: 'Move selected books' });
  await moveDialog.getByLabel('Destination').selectOption('ms-move-target');
  await moveDialog.getByRole('button', { name: 'Move 2 books', exact: true }).click();

  const progressDialog = page.getByRole('dialog', { name: 'Move selected books' });
  await expect(progressDialog.getByText('2 books completed.')).toBeVisible();
  await progressDialog.getByRole('button', { name: 'Close', exact: true }).click();
  await expect(selectionToolbar).not.toBeVisible();

  await selectFolder(page, 'ms-move-target');
  await expect(page.getByRole('heading', { name: 'ms-move-hello', exact: true })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'ms-move-another', exact: true })).toBeVisible();

  for (const { mode, row, target } of [
    { mode: 'List', row: '.book-list-row', target: 'ms-move-list' },
    { mode: 'Spine', row: '.book-spine', target: 'ms-move-spine' },
    { mode: 'Title', row: '.book-title-row', target: 'ms-move-title' }
  ]) {
    await page.locator('.view-mode-trigger').click();
    await page.getByRole('menuitemradio', { name: mode, exact: true }).click();
    const hello = page.locator(row, { hasText: 'ms-move-hello' });
    const another = page.locator(row, { hasText: 'ms-move-another' });
    await hello.click({ modifiers: ['ControlOrMeta'] });
    await another.click({ modifiers: ['ControlOrMeta'] });
    await expect(selectionToolbar.getByText('2 selected')).toBeVisible();

    await hello.click({ button: 'right' });
    await expect(page.getByRole('menuitem')).toHaveText(['Move', 'Move to trash']);
    await page.keyboard.press('Escape');
    await expect(page.getByRole('menuitem')).toHaveCount(0);
    await expect(selectionToolbar.getByText('2 selected')).toBeVisible();

    await hello.click({ button: 'right' });
    await page.getByRole('menuitem', { name: 'Move', exact: true }).click();
    await moveDialog.getByLabel('Destination').selectOption(target);
    await moveDialog.getByRole('button', { name: 'Move 2 books', exact: true }).click();
    await expect(progressDialog.getByText('2 books completed.')).toBeVisible();
    await progressDialog.getByRole('button', { name: 'Close', exact: true }).click();

    await selectFolder(page, target);
    await expect(hello).toBeVisible();
    await expect(another).toBeVisible();
  }

  const titleRows = page.locator('.book-title-row');
  await titleRows.filter({ hasText: 'ms-move-hello' })
    .dragTo(allBooksRow(page));
  await expect(titleRows).toHaveCount(1);
  await expect(titleRows).toContainText('ms-move-another');
});

test('sets one series on the selected books, then browses it from the mobile drawer', async ({ page }) => {
  const { baseUrl } = getServer();

  await page.goto(`${baseUrl}/books`);
  await importBookAs(page, helloFixturePath, 'ms-series 10');
  await importBookAs(page, anotherFixturePath, 'ms-series 2');
  await importBookAs(page, helloFixturePath, 'ms-series 1');

  for (const title of ['ms-series 10', 'ms-series 2', 'ms-series 1']) {
    await page.getByLabel(`Select ${title}`, { exact: true }).check({ force: true });
  }
  const selectionToolbar = page.getByRole('toolbar', { name: 'Selected books actions' });
  await selectionToolbar.getByRole('button', { name: 'Set series', exact: true }).click();

  const seriesDialog = page.getByRole('dialog', { name: 'Set series for selected books' });
  await seriesDialog.getByLabel('Series name').fill('ms-saga');
  await seriesDialog.getByLabel('Starting number').fill('5');
  await seriesDialog.getByRole('button', { name: 'Apply to 3 books', exact: true }).click();

  const progressDialog = page.getByRole('dialog', { name: 'Set series for selected books' });
  await expect(progressDialog.getByText('3 books completed.')).toBeVisible();
  await progressDialog.getByRole('button', { name: 'Close', exact: true }).click();

  for (const [title, index] of [['ms-series 1', 5], ['ms-series 2', 6], ['ms-series 10', 7]] as const) {
    await page.goto(`${baseUrl}/books`);
    await page.locator('.book-card-view').getByRole('heading', { name: title, exact: true }).click();
    await expect(page.getByText(`ms-saga #${index}`, { exact: true })).toBeVisible();
  }

  await page.locator('.sidebar').getByRole('link', { name: 'Series', exact: true }).click();
  await page.getByRole('link', { name: /ms-saga/ }).click();
  await page.locator('.book-card-view').first().click({ button: 'right' });
  await expect(page.getByRole('menuitem', { name: 'Edit', exact: true })).toBeVisible();
  await page.keyboard.press('Escape');

  await page.setViewportSize({ width: 390, height: 844 });
  await connectMobile(page, baseUrl);
  await reopenMobileAt(page, baseUrl, '/books');
  await page.getByRole('button', { name: 'Open menu' }).click();
  await page.locator('.sidebar').getByRole('link', { name: 'Series', exact: true }).click();
  await expect(page).toHaveURL(/\/series(\?|$)/);
  await expectNoHorizontalScroll(page);

  await page.getByRole('link', { name: /ms-saga/ }).click();
  await expect(page.locator('.bookshelf-title')).toHaveText('ms-saga');
  await expectNoHorizontalScroll(page);
  await page.locator('.book-card-view').first().click({ button: 'right' });
  await expect(page.getByRole('menuitem', { name: 'Open Detail', exact: true })).toBeVisible();
  await expect(page.getByRole('menuitem', { name: 'Edit', exact: true })).toHaveCount(0);
  await expect(page.getByRole('menuitem', { name: 'Delete', exact: true })).toHaveCount(0);
  await page.keyboard.press('Escape');

  await page.locator('.book-card-view').filter({ hasText: 'ms-series 1' }).first().click();
  await expect(page).toHaveURL(/\/books\/[^/?]+/);
  await expectNoHorizontalScroll(page);
});
