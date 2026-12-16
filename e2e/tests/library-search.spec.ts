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

  await page.locator('input[type="search"]').fill('search-filter-alpha');
  await page.getByRole('button', { name: 'Search', exact: true }).click();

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
});
