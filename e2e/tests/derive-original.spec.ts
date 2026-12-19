import { expect, test } from '@playwright/test';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { startServer } from './support/server';
import { openReaderTab } from './support/reader';
import { importBookFromPath } from './support/books';
import { epubFixtureChapters, epubFixtureTitle, writeEpubFixture } from './support/epub';

let fixtureDir = '';
let epubFixturePath = '';

test.beforeAll(() => {
  fixtureDir = fs.mkdtempSync(path.join(os.tmpdir(), 'plainshelf-derive-'));
  epubFixturePath = writeEpubFixture(fixtureDir);
});

test.afterAll(() => {
  if (fixtureDir) {
    fs.rmSync(fixtureDir, { recursive: true, force: true });
  }
});

test('converts a kept EPUB original to plain text and reads the new source', async ({ page }) => {
  const server = await startServer();

  try {
    await page.goto(`${server.baseUrl}/books`);
    await importBookFromPath(page, epubFixturePath);

    await page.locator('.book-card-view').getByRole('heading', { name: epubFixtureTitle, exact: true }).click();
    await expect(page).toHaveURL(/\/books\/[^/]+$/);
    const bookUrl = page.url();
    await page.getByRole('button', { name: 'More' }).click();
    await page.getByRole('menuitem', { name: 'Manage sources' }).click();
    await expect(page).toHaveURL(/\/books\/[^/]+\/sources$/);
    await expect(page.getByText('2 total')).toBeVisible();

    await page.getByRole('button').filter({ hasText: 'EPUB' }).first().click();
    const form = page.getByTestId('archive-derive');
    await expect(form).toBeVisible();
    await form.getByLabel('Convert to').selectOption('plain');
    await form.getByRole('button', { name: 'Convert the original' }).click();

    await expect(page.getByText('3 total')).toBeVisible();
    await expect(page.getByRole('button').filter({ hasText: 'TXT' }).filter({ hasText: 'Current' })).toBeVisible();

    await page.goto(bookUrl);
    const readerPage = await openReaderTab(page, () => page.getByRole('button', { name: 'Start reading' }).click());
    const reader = readerPage.getByRole('article');
    await expect(reader.getByText('This text came from a real uploaded EPUB file.')).toBeVisible();
    await expect(reader.getByRole('heading', { name: epubFixtureChapters[0] })).toHaveCount(0);
  } finally {
    await server.dispose();
  }
});
