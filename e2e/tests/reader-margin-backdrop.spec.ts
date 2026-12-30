import { expect, test, type Locator, type Page } from '@playwright/test';
import { promises as fs } from 'node:fs';
import path from 'node:path';
import { useServer } from './support/server';
import { importBookAs } from './support/books';
import { openReaderTab, showReaderControls } from './support/reader';

const getServer = useServer();
const MARGIN = { x: 60, y: 450 };

function marginFill(reader: Page): Promise<string> {
  return reader.locator('.reader-stage').evaluate((stage) => getComputedStyle(stage).backgroundColor);
}

function scrollTop(reader: Page): Promise<number> {
  return reader.locator('.reader-content').evaluate((content) => content.scrollTop);
}

function backdropSwitch(reader: Page): Locator {
  return reader.getByRole('switch', { name: 'Show the shelf background beside the page' });
}

test('shows the shelf background beside the page, where the wheel and page turns still work', async ({ page }, testInfo) => {
  const { baseUrl } = getServer();
  await page.context().addInitScript(() => localStorage.setItem('reader-desktop-controls-hint-seen', '1'));
  const longBook = path.join(testInfo.outputDir, 'long.txt');
  await fs.mkdir(testInfo.outputDir, { recursive: true });
  await fs.writeFile(longBook, Array.from({ length: 200 }, (_, i) => `Paragraph ${i + 1}.`).join('\n\n'));

  await page.goto(`${baseUrl}/books`);
  await importBookAs(page, longBook, 'margin-book');
  await page.locator('.book-card-view').getByRole('heading', { name: 'margin-book', exact: true }).click();
  const start = page.getByRole('button', { name: 'Start reading' });
  await expect(start).toBeVisible();
  const bookUrl = page.url();
  let reader = await openReaderTab(page, () => start.click());
  await reader.setViewportSize({ width: 1440, height: 900 });

  await showReaderControls(reader);
  await reader.getByRole('button', { name: 'Choose reading font, theme and layout' }).click();
  await expect(backdropSwitch(reader)).toBeDisabled();
  await reader.close();

  await page.goto(`${baseUrl}/books`);
  await page.getByRole('button', { name: 'More library actions' }).click();
  await page.getByRole('menuitem', { name: 'Shelf background' }).click();
  await page.getByRole('radio', { name: 'Sage' }).click();
  await expect(page.getByRole('radio', { name: 'Sage' })).toBeChecked();

  reader = await page.context().newPage();
  await reader.setViewportSize({ width: 1440, height: 900 });
  await reader.goto(bookUrl.replace('/books/', '/reader/'));
  await expect(reader.getByText('Paragraph 1.', { exact: true })).toBeVisible();
  await reader.mouse.move(MARGIN.x, MARGIN.y);
  await reader.mouse.wheel(0, 600);
  await expect.poll(() => scrollTop(reader)).toBeGreaterThan(300);
  const before = await scrollTop(reader);

  await showReaderControls(reader);
  await reader.getByRole('button', { name: 'Choose reading font, theme and layout' }).click();
  const toggle = backdropSwitch(reader);
  await expect(toggle).not.toBeChecked();
  expect(await marginFill(reader)).toBe('rgba(0, 0, 0, 0)');
  await toggle.click();
  await expect(toggle).toBeChecked();
  expect(await marginFill(reader)).toBe('rgb(223, 233, 223)');
  await reader.getByRole('button', { name: 'Done' }).click();
  expect(await scrollTop(reader)).toBe(before);

  await reader.mouse.move(MARGIN.x, MARGIN.y);
  await reader.mouse.wheel(0, 600);
  await expect.poll(() => scrollTop(reader)).toBeGreaterThan(before + 300);

  await reader.evaluate(() => localStorage.setItem('reader-reading-mode', 'pages'));
  await reader.reload();
  await expect(reader.locator('.reader-content--paged')).toBeVisible();
  expect(await marginFill(reader)).toBe('rgb(223, 233, 223)');
  await expect.poll(() => scrollTop(reader)).toBeGreaterThan(300);
  const paged = await scrollTop(reader);
  await reader.mouse.click(MARGIN.x, MARGIN.y);
  await expect.poll(() => scrollTop(reader)).toBeLessThan(paged);

  await reader.setViewportSize({ width: 960, height: 900 });
  expect(await marginFill(reader)).toBe('rgba(0, 0, 0, 0)');
});
