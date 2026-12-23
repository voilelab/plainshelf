import { expect, test } from '@playwright/test';
import { useServer } from './support/server';
import { importBookAs, helloFixturePath, anotherFixturePath } from './support/books';

const getServer = useServer();

test('should filter books by search query and restore the full list after clearing', { tag: '@smoke' }, async ({
  page
}) => {
  const { baseUrl } = getServer();

  await page.goto(`${baseUrl}/books`);

  await importBookAs(page, helloFixturePath, 'search-filter-alpha');
  await importBookAs(page, anotherFixturePath, 'search-filter-beta');
  await expect(
    page.locator('.book-card-view').getByRole('heading', { name: 'search-filter-beta', exact: true })
  ).toBeVisible();

  const historyLength = await page.evaluate(() => window.history.length);
  await page.keyboard.press('/');
  await expect(page.getByRole('searchbox')).toBeFocused();
  await expect(page.getByRole('searchbox')).toHaveValue('');
  await page.keyboard.type('search-filter-alpha', { delay: 20 });
  await expect(page).toHaveURL(/search=search-filter-alpha/);
  expect(await page.evaluate(() => window.history.length)).toBe(historyLength);

  await expect(
    page.locator('.book-card-view').getByRole('heading', { name: 'search-filter-alpha', exact: true })
  ).toBeVisible();
  await expect(
    page.locator('.book-card-view').getByRole('heading', { name: 'search-filter-beta', exact: true })
  ).not.toBeVisible();

  await page.getByLabel('Clear search').click();

  await expect(
    page.locator('.book-card-view').getByRole('heading', { name: 'search-filter-alpha', exact: true })
  ).toBeVisible();
  await expect(
    page.locator('.book-card-view').getByRole('heading', { name: 'search-filter-beta', exact: true })
  ).toBeVisible();

  await page.locator('input[type="search"]').fill('search-filter-nothing');
  await expect(page.locator('.book-card-view')).toHaveCount(0);

  await page.locator('.empty-state').getByRole('button', { name: 'Clear filters', exact: true }).click();

  await expect(page.locator('input[type="search"]')).toHaveValue('');
  await expect(page).not.toHaveURL(/search=/);
  await expect(
    page.locator('.book-card-view').getByRole('heading', { name: 'search-filter-beta', exact: true })
  ).toBeVisible();
});
