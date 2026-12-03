import { expect, test, type Locator, type Page } from '@playwright/test';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { startServer } from './support/server';
import { openReaderTab } from './support/reader';
import {
  epubFixtureChapters,
  epubFixtureDescription,
  epubFixtureTitle,
  illustratedEpubParagraphs,
  illustratedEpubTitle,
  writeEpubFixture,
  writeIllustratedEpubFixture
} from './support/epub';

let fixtureDir = '';
let epubFixturePath = '';
let illustratedEpubPath = '';

test.beforeAll(() => {
  fixtureDir = fs.mkdtempSync(path.join(os.tmpdir(), 'plainshelf-epub-'));
  epubFixturePath = writeEpubFixture(fixtureDir);
  illustratedEpubPath = writeIllustratedEpubFixture(fixtureDir);
});

test.afterAll(() => {
  if (fixtureDir) {
    fs.rmSync(fixtureDir, { recursive: true, force: true });
  }
});

async function openImportWithEpub(page: Page, filePath = epubFixturePath): Promise<Locator> {
  await page.getByRole('button', { name: /^Import/ }).click();
  await page.getByRole('menuitem', { name: 'Import from files' }).click();

  const dialog = page.getByRole('dialog', { name: 'Import Book' });
  await expect(dialog).toBeVisible();
  await dialog.locator('input[type="file"]').setInputFiles(filePath);
  await expect(dialog.getByText(path.basename(filePath))).toBeVisible();

  return dialog;
}

async function runImport(dialog: Locator): Promise<void> {
  const importButton = dialog.getByRole('button', { name: 'Import', exact: true });
  await importButton.click();
  await expect(importButton).toBeDisabled();

  await dialog.getByRole('button', { name: 'Cancel' }).click();
  await expect(dialog).not.toBeVisible();
}

async function openImportedBookInReader(page: Page, title = epubFixtureTitle): Promise<Page> {
  const bookTitle = page
    .locator('.book-list-row')
    .getByRole('heading', { name: title, exact: true });
  await expect(bookTitle).toBeVisible();
  await bookTitle.click();

  await expect(page).toHaveURL(/\/books\/[^/]+$/);
  return openReaderTab(page, () => page.getByRole('button', { name: 'Start reading' }).click());
}

test('should import an EPUB and name its sections after the table of contents', { tag: '@smoke' }, async ({ page }) => {
  const server = await startServer();

  try {
    await page.goto(`${server.baseUrl}/books`);
    await expect(page.getByRole('heading', { name: 'All books' })).toBeVisible();
    await expect(page.getByText('No books yet.')).toBeVisible();

    const dialog = await openImportWithEpub(page);

    await expect(dialog.getByText('EPUB Conversion')).toBeVisible();

    await runImport(dialog);

    await expect(page.getByText('1 books')).toBeVisible();
    const readerPage = await openImportedBookInReader(page);

    const reader = readerPage.getByRole('article');

    await expect(reader.getByText('1 / 3')).toBeVisible();
    await expect(reader.getByText(epubFixtureDescription)).toBeVisible();

    const sectionTitle = reader.locator('.reader-nav-title');

    await reader.getByRole('button', { name: 'Next' }).click();
    await expect(reader.getByText('2 / 3')).toBeVisible();
    await expect(sectionTitle).toHaveText(epubFixtureChapters[0]);
    await expect(reader.getByRole('heading', { name: epubFixtureChapters[0] })).toBeVisible();
    await expect(reader.locator('.reader-chapter-title')).toHaveCount(0);
    await expect(reader.getByText('This text came from a real uploaded EPUB file.')).toBeVisible();

    await reader.getByRole('button', { name: 'Next' }).click();
    await expect(reader.getByText('3 / 3')).toBeVisible();
    await expect(sectionTitle).toHaveText(epubFixtureChapters[1]);
  } finally {
    await server.dispose();
  }
});

test('reopens an illustrated EPUB on the paragraph after its figure', async ({ page }) => {
  const server = await startServer();
  const [, after, closing] = illustratedEpubParagraphs;

  try {
    await page.goto(`${server.baseUrl}/books`);
    await runImport(await openImportWithEpub(page, illustratedEpubPath));
    const reader = await openImportedBookInReader(page, illustratedEpubTitle);
    const bookID = new URL(reader.url()).pathname.split('/').pop() ?? '';
    const content = await (
      await reader.request.get(`${server.baseUrl}/api/shelves/default_shelf/books/${bookID}/content`)
    ).text();
    const percent = (offset: number) => Math.round((offset / content.length) * 100);
    const afterRange = [percent(content.indexOf(after.trim())), percent(content.indexOf(closing.trim()))];

    const paragraph = reader.locator('.reader-text-block', { hasText: 'After the figure.' });
    const figure = reader.locator('img.reader-md-image');
    await reader.getByRole('article').getByRole('button', { name: 'Next' }).click();
    await figure.evaluate((img: HTMLImageElement) => img.decode());
    await paragraph.evaluate((el) => el.scrollIntoView({ block: 'start' }));

    const progress = reader.getByText(/^Progress: \d+%$/);
    await expect.poll(async () => Number((await progress.textContent())?.match(/\d+/)?.[0]))
      .toBeGreaterThanOrEqual(afterRange[0]);
    const saved = Number((await progress.textContent())?.match(/\d+/)?.[0]);
    expect(saved, `saved ${saved}% for paragraph ${afterRange.join('-')}%`).toBeLessThan(afterRange[1]);

    await reader.reload();
    await figure.evaluate((img: HTMLImageElement) => img.decode());
    await expect.poll(async () => {
      const [box, frame] = await Promise.all([
        paragraph.boundingBox(),
        reader.locator('.reader-content').boundingBox()
      ]);
      return box && frame ? Math.abs(box.y - frame.y) : Number.POSITIVE_INFINITY;
    }).toBeLessThan(60);
  } finally {
    await server.dispose();
  }
});
