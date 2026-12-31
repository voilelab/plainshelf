import { expect, test, type Locator, type Page } from '@playwright/test';
import { useServer } from './support/server';
import { helloFixturePath, importBookAs } from './support/books';

const getServer = useServer();
const PHONE = { width: 360, height: 740 };
const DESKTOP = { width: 1280, height: 800 };

async function expectInsideScreen(page: Page, locator: Locator): Promise<void> {
  const { width } = page.viewportSize()!;
  for (const element of await locator.all()) {
    const box = (await element.boundingBox())!;
    expect(box.x, await element.innerText()).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width, await element.innerText()).toBeLessThanOrEqual(width);
  }
}

function toolbarRows(page: Page): Promise<number> {
  return page.locator('.bookshelf-toolbar').evaluate((toolbar) => {
    const bottoms: number[] = [];
    const controls = [...toolbar.querySelectorAll('button, input')]
      .map((control) => control.getBoundingClientRect())
      .sort((a, b) => a.top - b.top);
    for (const { top, bottom } of controls) {
      if (!bottoms.length || top >= bottoms.at(-1)!) bottoms.push(bottom);
      else bottoms[bottoms.length - 1] = Math.max(bottoms.at(-1)!, bottom);
    }
    return bottoms.length;
  });
}

test('should move a book to trash and restore it back to the library, with every control inside a phone-width screen', async ({ page }) => {
  const { baseUrl } = getServer();

  await page.setViewportSize(DESKTOP);
  await page.goto(`${baseUrl}/books`);
  await importBookAs(page, helloFixturePath, 'trash-restore-book');

  const allBooksMeta = page.locator('.all-books-meta');
  const viewModeLabel = page.locator('.view-mode-trigger-label');
  await expect(allBooksMeta).toBeVisible();
  expect((await viewModeLabel.boundingBox())!.width).toBeGreaterThan(1);
  expect(await toolbarRows(page)).toBe(1);

  await page.setViewportSize(PHONE);
  await expect(allBooksMeta).toBeHidden();
  expect(await toolbarRows(page)).toBeLessThanOrEqual(2);
  await expectInsideScreen(page, page.locator('.bookshelf-toolbar').locator('button, input'));
  await expect(page.getByRole('button', { name: 'Card', exact: true })).toBeVisible();

  await page.getByRole('button', { name: /^Import/ }).click();
  await page.getByRole('menuitem', { name: 'Import from files' }).click();
  const importDialog = page.getByRole('dialog', { name: 'Import Book' });
  await expect(importDialog).toBeVisible();
  const importPanel = importDialog.locator('.import-modal');
  await expect.poll(() => importPanel.boundingBox()).toMatchObject({ x: 16, width: PHONE.width - 32 });
  await page.keyboard.press('Escape');
  await expect(importDialog).toBeHidden();

  await page.setViewportSize(DESKTOP);

  const row = page.locator('.book-card-view').getByRole('heading', { name: 'trash-restore-book', exact: true });
  await row.click();
  await expect(page).toHaveURL(/\/books\/[^/]+$/);

  await page.getByRole('button', { name: 'More' }).click();
  await page.getByRole('menuitem', { name: 'Move to trash' }).click();
  const deleteDialog = page.getByRole('alertdialog', { name: 'Move to trash?' });
  await expect(deleteDialog).toBeVisible();
  await page.setViewportSize(PHONE);
  await expect.poll(() => deleteDialog.locator('.confirm-modal').boundingBox())
    .toMatchObject({ x: 16, width: PHONE.width - 32 });
  await page.setViewportSize(DESKTOP);
  await deleteDialog.getByRole('button', { name: 'Move to trash', exact: true }).click();

  await expect(page).toHaveURL(/\/books(\?|$)/);
  await expect(
    page.locator('.book-card-view').getByRole('heading', { name: 'trash-restore-book', exact: true })
  ).toHaveCount(0);

  await page.goto(`${baseUrl}/trash`);
  await expect(page.getByRole('heading', { name: 'Trash' })).toBeVisible();
  const trashRow = page.getByRole('row').filter({
    has: page.getByRole('cell', { name: 'trash-restore-book', exact: true })
  });
  await expect(trashRow).toBeVisible();

  await page.setViewportSize(PHONE);
  const rowActions = page.locator('.trash-table .actions .button');
  await expect(rowActions).toHaveCount(2);
  await expectInsideScreen(page, rowActions);
  await expectInsideScreen(page, page.locator('.page-size-select, .page-button, .page-summary'));
  await page.setViewportSize(DESKTOP);
  await expect(trashRow).toHaveCSS('display', 'table-row');

  await trashRow.getByRole('button', { name: 'Restore' }).click();
  await expect(page.getByRole('cell', { name: 'trash-restore-book', exact: true })).toHaveCount(0);

  await page.goto(`${baseUrl}/books`);
  await expect(
    page.locator('.book-card-view').getByRole('heading', { name: 'trash-restore-book', exact: true })
  ).toBeVisible();
});
