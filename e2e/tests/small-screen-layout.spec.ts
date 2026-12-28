import { expect, test, type Locator, type Page } from '@playwright/test';
import { helloFixturePath, importBookAs } from './support/books';
import { useServer } from './support/server';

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

test('a phone-width screen keeps the library, dialogs and trash inside the screen', async ({ page }) => {
  const { baseUrl } = getServer();
  await page.setViewportSize(DESKTOP);
  await page.goto(`${baseUrl}/books`);
  await importBookAs(page, helloFixturePath, 'small-screen-book');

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

  await page.locator('.book-card-view').getByRole('heading', { name: 'small-screen-book', exact: true }).click();
  await page.getByRole('button', { name: 'More' }).click();
  await page.getByRole('menuitem', { name: 'Move to trash' }).click();
  const trashDialog = page.getByRole('alertdialog', { name: 'Move to trash?' });
  await expect(trashDialog).toBeVisible();
  await expect.poll(() => trashDialog.locator('.confirm-modal').boundingBox())
    .toMatchObject({ x: 16, width: PHONE.width - 32 });
  await trashDialog.getByRole('button', { name: 'Move to trash', exact: true }).click();
  await expect(page).toHaveURL(/\/books(\?|$)/);

  await page.goto(`${baseUrl}/trash`);
  const rowActions = page.locator('.trash-table .actions .button');
  await expect(rowActions).toHaveCount(2);
  await expectInsideScreen(page, rowActions);
  await expectInsideScreen(page, page.locator('.page-size-select, .page-button, .page-summary'));

  await page.setViewportSize(DESKTOP);
  await expect(page.getByRole('columnheader', { name: 'Original folder' })).toBeVisible();
  await expect(page.locator('.trash-table tbody tr')).toHaveCSS('display', 'table-row');
});
