import { promises as fs } from 'node:fs';
import { expect, test } from '@playwright/test';
import { useServer } from './support/server';
import { importBookAs, helloFixturePath, helloMarkdownFixturePath, safeHtmlMarkdownFixturePath } from './support/books';
import { openReaderTab } from './support/reader';

const getServer = useServer();

test('should import text and markdown books, render each format, and start reading straight from the import dialog', { tag: '@smoke' }, async ({ page }) => {
  const { baseUrl } = getServer();
  for (const item of [
    { path: helloFixturePath, title: 'import-txt-render', markdown: false },
    { path: helloMarkdownFixturePath, title: 'import-md-render', markdown: true }
  ]) {
    await page.goto(`${baseUrl}/books`);
    await importBookAs(page, item.path, item.title);
    await page.locator('.book-card-view').getByRole('heading', { name: item.title, exact: true }).click();
    await expect(page).toHaveURL(/\/books\/[^/]+$/);
    const reader = await openReaderTab(page, () => page.getByRole('button', { name: 'Start reading' }).click());
    await expect(reader.getByRole('heading', { name: item.title, exact: true })).toBeVisible();
    if (item.markdown) {
      await expect(reader.getByRole('heading', { name: 'Hello Markdown' })).toBeVisible();
      await expect(reader.getByText('# Hello Markdown')).not.toBeVisible();
      await expect(reader.getByText('This text came from a real uploaded MD file.')).toBeVisible();
    } else {
      await expect(reader.getByText('Hello from PlainShelf E2E.')).toBeVisible();
      await expect(reader.getByText('This text came from a real uploaded TXT file.')).toBeVisible();
    }
    await reader.close();
  }

  await page.evaluate(() => localStorage.setItem('reader-launch-mode', 'in-window'));
  await page.goto(`${baseUrl}/books?import=1`);
  const dialog = page.getByRole('dialog', { name: 'Import Book' });
  await dialog.locator('input[type="file"]').setInputFiles([
    { name: 'hello.txt', mimeType: 'text/plain', buffer: await fs.readFile(helloFixturePath) },
    { name: 'photo.bin', mimeType: 'application/octet-stream', buffer: Buffer.from('x') }
  ]);
  await expect(dialog.getByText('Not supported, will not be imported')).toBeVisible();
  await dialog.getByRole('button', { name: 'Import', exact: true }).click();
  await expect(dialog.getByText('Skipped 1 unsupported file: photo.bin')).toBeVisible();
  await dialog.getByRole('button', { name: 'Start reading' }).click();
  await expect(page).toHaveURL(/\/reader\/[^/]+$/);
  await expect(page.getByText('Hello from PlainShelf E2E.')).toBeVisible();
  await page.goBack();
  await expect(page).toHaveURL(/\/books(?!.*import=1)/);
  await expect(dialog).not.toBeVisible();
});

test('should render allow-listed HTML without executing or loading active content', { tag: '@smoke' }, async ({ page }) => {
  const { baseUrl } = getServer();
  const externalRequests: string[] = [];
  page.context().on('request', (request) => {
    if (request.url().startsWith('https://example.com/')) externalRequests.push(request.url());
  });

  await page.goto(`${baseUrl}/books`);
  await importBookAs(page, safeHtmlMarkdownFixturePath, 'import-safe-html');
  await page
    .locator('.book-card-view')
    .getByRole('heading', { name: 'import-safe-html', exact: true })
    .click();
  const reader = await openReaderTab(page, () =>
    page.getByRole('button', { name: 'Start reading' }).click()
  );

  const details = reader.locator('.reader-safe-html details');
  const summary = details.getByText('🔮功能區', { exact: true });
  const precedingTextBox = await reader.getByText('回覆長度：中等').boundingBox();
  const detailsBox = await details.boundingBox();
  expect(precedingTextBox).not.toBeNull();
  expect(detailsBox).not.toBeNull();
  if (!precedingTextBox || !detailsBox) throw new Error('Reader content must have a layout box');
  expect(detailsBox.y - (precedingTextBox.y + precedingTextBox.height)).toBeLessThan(100);
  await expect(details).not.toHaveAttribute('open', '');
  await summary.click();
  await expect(details).toHaveAttribute('open', '');
  await expect(reader.getByText('📝總結：開啟')).toBeVisible();
  await expect(details.getByText('本地插圖', { exact: true })).toBeVisible();
  await expect(details.getByText('圖片後的內容仍在功能區內。', { exact: true })).toBeVisible();

  await expect(reader.getByText('劇情內容仍然可見。')).toBeVisible();
  await expect(reader.getByText('紫色心聲')).toHaveCSS('color', 'rgb(128, 0, 128)');
  await expect(reader.getByText('紫色心聲')).toHaveCSS('position', 'static');
  await expect(reader.getByText('藍色對話')).toHaveCSS('color', 'rgb(0, 0, 255)');
  await expect(reader.locator('.reader-safe-html plot')).toHaveCount(0);
  await expect(reader.locator('.reader-safe-html img')).toHaveCount(0);
  expect(await reader.evaluate(() => Reflect.get(window, 'readerHtmlExecuted'))).toBeUndefined();
  expect(externalRequests).toEqual([]);
});
