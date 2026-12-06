import { expect, test, type Page } from '@playwright/test';
import { useServer } from './support/server';
import { anotherFixturePath, helloFixturePath, importBookAs } from './support/books';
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

test('opens series from the mobile drawer and browses them read-only at phone width', async ({ page }) => {
  const { baseUrl } = getServer();

  await page.goto(`${baseUrl}/books`);
  await importBookAs(page, helloFixturePath, 'mob-series 1');
  await importBookAs(page, anotherFixturePath, 'mob-series 2');
  for (const title of ['mob-series 1', 'mob-series 2']) {
    await page.getByLabel(`Select ${title}`, { exact: true }).check({ force: true });
  }
  const selectionToolbar = page.getByRole('toolbar', { name: 'Selected books actions' });
  await selectionToolbar.getByRole('button', { name: 'Set series', exact: true }).click();
  const seriesDialog = page.getByRole('dialog', { name: 'Set series for selected books' });
  await seriesDialog.getByLabel('Series name').fill('mob-saga');
  await seriesDialog.getByRole('button', { name: 'Apply to 2 books', exact: true }).click();
  await expect(seriesDialog.getByText('2 books completed.')).toBeVisible();
  await seriesDialog.getByRole('button', { name: 'Close', exact: true }).click();

  const desktopSeriesLink = page.locator('.sidebar').getByRole('link', { name: 'Series', exact: true });
  await expect(desktopSeriesLink).toBeVisible();
  await desktopSeriesLink.click();
  await page.getByRole('link', { name: /mob-saga/ }).click();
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
  await expect(page.getByRole('heading', { name: 'Series', exact: true })).toBeVisible();
  await expectNoHorizontalScroll(page);

  await page.getByRole('link', { name: /mob-saga/ }).click();
  await expect(page).toHaveURL(/\/series\/mob-saga/);
  await expect(page.locator('.bookshelf-title')).toHaveText('mob-saga');
  await expectNoHorizontalScroll(page);

  await switchToCardView(page);
  await page.locator('.book-card-view').first().click({ button: 'right' });
  await expect(page.getByRole('menuitem', { name: 'Open Detail', exact: true })).toBeVisible();
  await expect(page.getByRole('menuitem', { name: 'Edit', exact: true })).toHaveCount(0);
  await expect(page.getByRole('menuitem', { name: 'Delete', exact: true })).toHaveCount(0);
  await page.keyboard.press('Escape');

  await page.locator('.book-card-view').filter({ hasText: 'mob-series 1' }).click();
  await expect(page).toHaveURL(/\/books\/[^/?]+/);
  await expectNoHorizontalScroll(page);
});
