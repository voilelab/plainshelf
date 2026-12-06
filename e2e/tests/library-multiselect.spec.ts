import { expect, test, type Page } from '@playwright/test';
import { useServer } from './support/server';
import { anotherFixturePath, helloFixturePath, importBookAs } from './support/books';
import { addFolder, selectAllBooks, selectFolder } from './support/folders';
import { connectMobile, reopenMobileAt } from './support/mobile';

const getServer = useServer();

async function expectNoHorizontalScroll(page: Page): Promise<void> {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow, 'page should not scroll horizontally').toBeLessThanOrEqual(0);
}

async function switchToCardView(page: Page): Promise<void> {
  await page.locator('.view-mode-trigger').click();
  await page.getByRole('menuitemradio', { name: 'Card' }).click();
}

test('selects the current page and moves the selected books through a task chain', async ({ page }) => {
  const { baseUrl } = getServer();

  await page.goto(`${baseUrl}/books`);
  await importBookAs(page, helloFixturePath, 'ms-move-hello');
  await importBookAs(page, anotherFixturePath, 'ms-move-another');
  await addFolder(page, 'ms-move-target');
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
    await page.locator('.book-list-row').getByRole('heading', { name: title, exact: true }).click();
    await expect(page.getByText(`ms-saga #${index}`, { exact: true })).toBeVisible();
  }

  await page.locator('.sidebar').getByRole('link', { name: 'Series', exact: true }).click();
  await page.getByRole('link', { name: /ms-saga/ }).click();
  await switchToCardView(page);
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
  await switchToCardView(page);
  await page.locator('.book-card-view').first().click({ button: 'right' });
  await expect(page.getByRole('menuitem', { name: 'Open Detail', exact: true })).toBeVisible();
  await expect(page.getByRole('menuitem', { name: 'Edit', exact: true })).toHaveCount(0);
  await expect(page.getByRole('menuitem', { name: 'Delete', exact: true })).toHaveCount(0);
  await page.keyboard.press('Escape');

  await page.locator('.book-card-view').filter({ hasText: 'ms-series 1' }).first().click();
  await expect(page).toHaveURL(/\/books\/[^/?]+/);
  await expectNoHorizontalScroll(page);
});
