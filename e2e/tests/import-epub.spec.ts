import { expect, test, type Locator, type Page } from '@playwright/test';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { startServer } from './support/server';
import { openReaderTab, showReaderControls } from './support/reader';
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

  await dialog.getByRole('button', { name: 'Done' }).click();
  await expect(dialog).not.toBeVisible();
}

async function expectOriginalDownload(page: Page, trigger: Locator): Promise<void> {
  const [download] = await Promise.all([page.waitForEvent('download'), trigger.click()]);
  expect(download.suggestedFilename()).toBe(`${illustratedEpubTitle}.epub`);
  expect(fs.readFileSync(await download.path()).equals(fs.readFileSync(illustratedEpubPath))).toBe(true);
}

async function openImportedBookInReader(page: Page, title = epubFixtureTitle): Promise<Page> {
  const bookTitle = page
    .locator('.book-card-view')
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

    const epubGroup = dialog.locator('[data-format="epub"]');
    await expect(epubGroup.getByTestId('reading-outcome')).toHaveText('Text with its chapters (Markdown)');
    await expect(dialog.getByTestId('epub-advanced')).not.toHaveAttribute('open', '');

    await runImport(dialog);

    await expect(page.getByText('1 book', { exact: true })).toBeVisible();
    const readerPage = await openImportedBookInReader(page);

    await showReaderControls(readerPage);
    const reader = readerPage.locator('.reader-stage');

    await expect(reader.getByText('Chapter 1 / 3', { exact: true })).toBeVisible();
    await expect(reader.getByText(epubFixtureDescription)).toBeVisible();

    const sectionTitle = reader.locator('.reader-nav-title');

    await reader.getByRole('button', { name: 'Next chapter', exact: true }).click();
    await expect(reader.getByText('Chapter 2 / 3', { exact: true })).toBeVisible();
    await expect(sectionTitle).toHaveText(epubFixtureChapters[0]);
    await expect(reader.getByRole('heading', { name: epubFixtureChapters[0] })).toBeVisible();
    await expect(reader.locator('.reader-chapter-title')).toHaveCount(0);
    await expect(reader.getByText('This text came from a real uploaded EPUB file.')).toBeVisible();

    await reader.getByRole('button', { name: 'Next chapter', exact: true }).click();
    await expect(reader.getByText('Chapter 3 / 3', { exact: true })).toBeVisible();
    await expect(sectionTitle).toHaveText(epubFixtureChapters[1]);
  } finally {
    await server.dispose();
  }
});

test('reopens an illustrated EPUB after its figure, then downloads its kept original and reads it as plain text', async ({ page }) => {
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
    await showReaderControls(reader);
    await reader.getByRole('button', { name: 'Next chapter', exact: true }).click();
    await expect(reader.locator('img.reader-md-image')).toBeVisible();
    await paragraph.evaluate((el) => el.scrollIntoView({ block: 'start' }));

    const progress = reader.getByText(/^Progress: \d+%$/);
    await expect.poll(async () => Number((await progress.textContent())?.match(/\d+/)?.[0]))
      .toBeGreaterThanOrEqual(afterRange[0]);
    const saved = Number((await progress.textContent())?.match(/\d+/)?.[0]);
    expect(saved, `saved ${saved}% for paragraph ${afterRange.join('-')}%`).toBeLessThan(afterRange[1]);

    await reader.reload();
    await expect(reader.locator('img.reader-md-image')).toBeVisible();
    await expect.poll(async () => {
      const [box, frame] = await Promise.all([
        paragraph.boundingBox(),
        reader.locator('.reader-content').boundingBox()
      ]);
      return box && frame ? Math.abs(box.y - frame.y) : Number.POSITIVE_INFINITY;
    }).toBeLessThan(60);
    await reader.close();

    await page.goto(`${server.baseUrl}/books/${bookID}`);
    await page.getByTestId('book-download').click();
    await expectOriginalDownload(page, page.getByRole('menuitem', { name: 'Original file: EPUB' }));
    await page.getByTestId('book-download').click();
    const [wholeBook] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('menuitem', { name: 'Whole book (all files)' }).click()
    ]);
    expect(wholeBook.suggestedFilename()).toBe(`${illustratedEpubTitle}.bookpkg.zip`);
    expect(await wholeBook.failure()).toBeNull();

    await page.goto(`${server.baseUrl}/books/${bookID}/sources`);
    await expect(page.getByText('2 total')).toBeVisible();
    await page.getByRole('button').filter({ hasText: 'EPUB' }).first().click();
    await expect(page.getByTestId('file-source-notice')).toBeVisible();
    await expectOriginalDownload(page, page.getByTestId('source-download'));
    const form = page.getByTestId('archive-derive');
    await form.getByLabel('Convert to').selectOption('plain');
    await form.getByRole('button', { name: 'Convert the original' }).click();
    await expect(page.getByText('3 total')).toBeVisible();
    await expect(page.getByRole('button').filter({ hasText: 'TXT' }).filter({ hasText: 'Current' })).toBeVisible();

    await page.goto(`${server.baseUrl}/books/${bookID}`);
    const plainReader = await openReaderTab(page, () => page.getByRole('button', { name: /^Continue reading/ }).click());
    await expect(plainReader.getByText('After the figure.', { exact: false }).first()).toBeVisible();
    await expect(plainReader.locator('img.reader-md-image')).toHaveCount(0);
  } finally {
    await server.dispose();
  }
});
