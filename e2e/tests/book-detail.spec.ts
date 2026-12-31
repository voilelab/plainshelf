import { expect, test } from '@playwright/test';
import { promises as fs } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { useServer } from './support/server';
import { chaptersMarkdownFixturePath, helloFixturePath, importBookAs, importBookFromPath } from './support/books';
import { openReaderTab, showReaderControls } from './support/reader';

const getServer = useServer();

async function openBookDetail(
  page: import('@playwright/test').Page,
  baseUrl: string,
  title: string
): Promise<void> {
  await page.goto(`${baseUrl}/books`);
  await importBookAs(page, helloFixturePath, title);
  await page.locator('.book-card-view').getByRole('heading', { name: title, exact: true }).click();
  await expect(page).toHaveURL(/\/books\/[^/?]+$/);
}

test('opens the reader from the detail page after resetting a completed bookmark, at a picked chapter it can jump back to, and from a text search', async ({ page }) => {
  const { baseUrl } = getServer();
  const markRequests: string[] = [];
  page.context().on('request', (request) => {
    if (request.url().includes('/marks/')) markRequests.push(request.url());
  });

  await openBookDetail(page, baseUrl, 'detail-reset-bookmark');
  const bookID = new URL(page.url()).pathname.split('/').pop()!;
  await page.evaluate(
    ({ id }) => {
      localStorage.setItem(
        'plainshelf.readingProgress',
        JSON.stringify({
          version: 2,
          shelves: { default_shelf: { [id]: { offset: 74, at: Date.now() } } }
        })
      );
    },
    { id: bookID }
  );
  await page.reload();
  await expect(page.getByRole('button', { name: 'Read again' })).toBeVisible();

  const reader = await openReaderTab(
    page,
    () => page.getByRole('button', { name: 'Read again' }).click(),
    /\/reader\/[^/?]+$/
  );

  await expect.poll(() => page.evaluate(
    ({ id }) => {
      const stored = JSON.parse(localStorage.getItem('plainshelf.readingProgress') ?? '{}');
      return stored.shelves?.default_shelf?.[id]?.offset ?? 0;
    },
    { id: bookID }
  )).toBe(0);
  await expect(reader.getByText('Progress: 0%', { exact: true })).toBeVisible();
  expect(markRequests).toEqual([]);
  await reader.close();

  await page.goto(`${baseUrl}/books`);
  await importBookFromPath(page, chaptersMarkdownFixturePath);
  await page.locator('.book-card-view').getByRole('heading', { name: 'chapters', exact: true }).click();
  await expect(page).toHaveURL(/\/books\/[^/?]+$/);

  const chapterCard = page.locator('.detail-card-chapters');
  await expect(page.locator('.detail-sections > section').first()).toHaveClass(
    /detail-card-chapters/
  );
  await expect(chapterCard.locator('.chapter-item-title')).toHaveText([
    'Chapter Sampler',
    'First Light',
    'Second Wind',
    'Third Rail'
  ]);

  const chapterReader = await openReaderTab(
    page,
    () => chapterCard.getByRole('button', { name: 'Second Wind' }).click(),
    /\/reader\/[^/?]+\?section=2$/
  );
  await expect(chapterReader.locator('.reader-text')).toContainText('Text of the second chapter.');

  await showReaderControls(chapterReader);
  await chapterReader.getByRole('button', { name: 'Show chapters' }).click();
  await expect(chapterReader.locator('.chapter-modal-item.active')).toContainText('Second Wind');
  await chapterReader.close();

  const longDir = await fs.mkdtemp(path.join(os.tmpdir(), 'plainshelf-e2e-long-'));
  const longPath = path.join(longDir, 'long.md');
  await fs.writeFile(longPath, [1, 2, 3, 4].map((chapter) => [
    `## Chapter ${chapter}`,
    ...Array.from({ length: 40 }, (_, index) => `Passage ${chapter}-${index} ${'goes on for a while. '.repeat(12)}${index === 25 && chapter > 2 ? '一間臺灣**書店**。' : ''}`)
  ].join('\n\n')).join('\n\n'));
  await page.goto(`${baseUrl}/books`);
  await importBookFromPath(page, longPath);
  await fs.rm(longDir, { recursive: true, force: true });
  await page.locator('.book-card-view').getByRole('heading', { name: 'long', exact: true }).click();
  const longReader = await openReaderTab(
    page,
    () => page.locator('.detail-card-chapters').getByRole('button', { name: 'Chapter 2' }).click(),
    /\/reader\/[^/?]+\?section=1$/
  );
  const readerUrl = longReader.url();
  const content = longReader.locator('.reader-content');
  await expect(longReader.getByText('Passage 2-0 ')).toBeInViewport();
  await content.evaluate((element) => {
    element.scrollTop = element.scrollHeight / 2;
  });
  await longReader.waitForTimeout(300);
  const firstVisiblePassage = () => content.evaluate((element) => {
    const top = element.getBoundingClientRect().top;
    const visible = [...element.querySelectorAll('.reader-text-block')].find(
      (block) => block.getBoundingClientRect().bottom > top
    );
    return visible?.textContent?.match(/^Passage \d-\d+ /)?.[0] ?? '';
  });
  const readingAt = await firstVisiblePassage();
  expect(readingAt).toMatch(/^Passage 2-\d\d /);
  const target = longReader.getByText(readingAt);
  await expect(target).toBeInViewport();

  await showReaderControls(longReader);
  await longReader.getByRole('button', { name: 'Show chapters' }).click();
  await longReader.locator('.chapter-modal-item').filter({ hasText: 'Chapter 4' }).click();
  await expect(longReader.getByRole('dialog')).toHaveCount(0);
  await expect(longReader.getByText('Passage 4-0 ')).toBeInViewport();
  await longReader.keyboard.press('Alt+ArrowLeft');
  await expect(target).toBeInViewport();
  await longReader.keyboard.press('Alt+ArrowRight');
  await expect(longReader.getByText('Passage 4-0 ')).toBeInViewport();
  await longReader.getByRole('button', { name: 'Return to where you were' }).click();
  await expect(target).toBeInViewport();

  const bar = longReader.getByRole('slider', { name: 'Position in the book' });
  const box = (await bar.boundingBox())!;
  const dragTo = async (fraction: number) => {
    await longReader.mouse.move(box.x + box.width * 0.4, box.y + box.height / 2);
    await longReader.mouse.down();
    await longReader.mouse.move(box.x + box.width * fraction, box.y + box.height / 2, { steps: 4 });
    await expect(longReader.locator('.reader-seek-preview')).toContainText(/^Chapter 1 · \d+%$/);
    await expect(target).toBeInViewport();
  };
  await dragTo(0.1);
  await longReader.keyboard.press('Escape');
  await longReader.mouse.up();
  await expect(longReader.locator('.reader-seek-preview')).toHaveCount(0);
  await expect(target).toBeInViewport();
  await dragTo(0.1);
  await longReader.mouse.up();
  await expect.poll(firstVisiblePassage).toMatch(/^Passage 1-1\d /);
  await longReader.getByRole('button', { name: 'Return to where you were' }).click();
  await expect(target).toBeInViewport();

  await longReader.keyboard.press('ControlOrMeta+f');
  const search = longReader.getByRole('dialog', { name: 'Search in this book' });
  await search.getByLabel('Text to find in this book').fill('台湾书店');
  await expect(search.getByRole('status')).toHaveText('Matches: 2');
  await expect(search.getByRole('heading', { level: 3 })).toHaveText(['Chapter 3', 'Chapter 4']);
  await search.getByRole('button').filter({ hasText: '臺灣書店' }).first().click();
  const highlighted = () => longReader.evaluate(() => {
    const ranges = [...(CSS.highlights.get('reader-search-current') ?? [])] as Range[];
    return ranges.map((range) => {
      const { top, bottom } = range.getBoundingClientRect();
      const view = document.querySelector('.reader-content')!.getBoundingClientRect();
      const inView = top >= view.top && bottom <= view.bottom;
      return `${range.startContainer.textContent?.slice(0, 11)}|${range.toString()}|${inView}`;
    });
  });
  await expect.poll(highlighted).toEqual(['Passage 3-2|臺灣書店|true']);
  await longReader.getByRole('button', { name: 'Next match' }).click();
  await expect.poll(highlighted).toEqual(['Passage 4-2|臺灣書店|true']);
  await showReaderControls(longReader);
  await longReader.getByRole('button', { name: 'Return to where you were' }).click();
  await expect(target).toBeInViewport();
  await longReader.getByRole('button', { name: 'Close search' }).click();
  expect(await longReader.evaluate(() => CSS.highlights.size)).toBe(0);
  expect(longReader.url()).toBe(readerUrl);
});
