import { devices, expect, test } from '@playwright/test';
import { helloFixturePath, importBookAs } from './support/books';
import { folderRow, foldersQueryRegex } from './support/folders';
import { useServer } from './support/server';

const { defaultBrowserType: _browser, ...pixel7 } = devices['Pixel 7'];
test.use(pixel7);
test.skip(({ browserName }) => browserName === 'firefox', 'Firefox does not support isMobile');

const getServer = useServer();

test('adds folders on a touch device without a context menu', async ({ page }) => {
  const { baseUrl } = getServer();

  await page.goto(`${baseUrl}/books`);
  await importBookAs(page, helloFixturePath, 'touch-folder-book');

  await page.getByRole('button', { name: 'Open menu' }).tap();
  await page.locator('.sidebar').getByRole('button', { name: 'Add folder', exact: true }).tap();
  const createDialog = page.getByRole('dialog', { name: 'New folder' });
  await createDialog.getByLabel('Folder name').fill('tf-drawer');
  await createDialog.getByRole('button', { name: 'Create', exact: true }).tap();
  await expect(createDialog).not.toBeVisible();
  await expect(page).toHaveURL(foldersQueryRegex('tf-drawer'));

  await page.goto(`${baseUrl}/books`);
  await page.locator('.book-card-view', { hasText: 'touch-folder-book' }).tap();
  await expect(page).toHaveURL(/\/books\/[^/?]+/);
  await page.getByRole('button', { name: 'More' }).tap();
  await page.getByRole('menuitem', { name: 'Move to…' }).tap();
  const moveDialog = page.getByRole('dialog', { name: 'Move book' });
  await moveDialog.getByRole('button', { name: 'New folder…' }).tap();
  await moveDialog.getByLabel('New folder in All books (top level)').fill('tf-move');
  await moveDialog.getByRole('button', { name: 'Create', exact: true }).tap();
  await expect(moveDialog.getByRole('combobox')).toHaveValue('tf-move');
  await moveDialog.getByRole('button', { name: 'Move 1 book', exact: true }).tap();
  await expect(moveDialog).not.toBeVisible();

  await page.getByRole('button', { name: 'Open menu' }).tap();
  await expect(folderRow(page, 'tf-drawer')).toBeVisible();
  await expect(folderRow(page, 'tf-move')).toBeVisible();
});
