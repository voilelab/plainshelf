import { expect, test, type Page } from '@playwright/test';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { useServer } from './support/server';
import { openReaderTab, showPageControls } from './support/reader';
import { writePdfFixture, writeScannedPdfFixture } from './support/pdf';

const getServer = useServer();
let fixtureDir = '';

test.beforeAll(() => {
  fixtureDir = fs.mkdtempSync(path.join(os.tmpdir(), 'plainshelf-pdf-'));
});

test.afterAll(() => {
  if (fixtureDir) fs.rmSync(fixtureDir, { recursive: true, force: true });
});

function watchCspViolations(page: Page): string[] {
  const violations: string[] = [];
  page.on('console', (message) => {
    const text = message.text();
    if (text.includes('Content Security Policy') || text.includes('Content-Security-Policy')) violations.push(text);
  });
  return violations;
}

function watchDecoderRequests(page: Page): string[] {
  const urls: string[] = [];
  page.context().on('request', (request) => {
    if (request.url().includes('nowasm_fallback')) urls.push(request.url());
  });
  return urls;
}

async function importPdf(page: Page, file: string, title: string): Promise<Page> {
  await page.goto(`${getServer().baseUrl}/books`);
  await page.getByRole('button', { name: /^Import/ }).click();
  await page.getByRole('menuitem', { name: 'Import from files' }).click();
  const dialog = page.getByRole('dialog', { name: 'Import Book' });
  await dialog.locator('input[type="file"]').setInputFiles(file);
  const importButton = dialog.getByRole('button', { name: 'Import', exact: true });
  await importButton.click();
  await dialog.getByRole('button', { name: 'Done' }).click();

  const card = page.locator('.book-card-view').getByRole('heading', { name: title, exact: true });
  await expect(card).toBeVisible();
  await card.click();
  await expect(page).toHaveURL(/\/books\/[^/]+$/);
  return openReaderTab(page, () => page.getByRole('button', { name: 'Start reading' }).click());
}

async function inkedPixels(page: Page, label: string): Promise<number> {
  return page.locator(`canvas[aria-label="${label}"]`).evaluate((canvas: HTMLCanvasElement) => {
    const { data } = canvas.getContext('2d')!.getImageData(0, 0, canvas.width, canvas.height);
    let inked = 0;
    for (let i = 0; i < data.length; i += 4) if (data[i] < 128) inked += 1;
    return inked;
  });
}

async function coverInk(page: Page): Promise<{ height: number; inked: number }> {
  const image = page.locator('img.detail-cover');
  await expect(image).toBeVisible();
  const response = await page.request.get(await image.evaluate((element: HTMLImageElement) => element.src));
  expect(response.headers()['content-type']).toBe('image/jpeg');
  const base64 = (await response.body()).toString('base64');
  return page.evaluate(async (data) => {
    const image = new Image();
    image.src = `data:image/jpeg;base64,${data}`;
    await image.decode();
    const canvas = document.createElement('canvas');
    canvas.width = image.naturalWidth;
    canvas.height = image.naturalHeight;
    const context = canvas.getContext('2d')!;
    context.drawImage(image, 0, 0);
    const pixels = context.getImageData(0, 0, canvas.width, canvas.height).data;
    let inked = 0;
    for (let i = 0; i < pixels.length; i += 4) if (pixels[i] < 128) inked += 1;
    return { height: canvas.height, inked };
  }, base64);
}

test('reads imported PDFs page by page, scanned pages included, reopens on the page it left, and draws pages into the cover', async ({ page }) => {
  const decoderRequests = watchDecoderRequests(page);
  const reader = await importPdf(page, writePdfFixture(fixtureDir), 'field-notes');
  const violations = watchCspViolations(reader);
  const counter = reader.locator('.comic-count');

  await expect(counter).toHaveText('1 / 3');
  await expect(reader.locator('canvas[aria-label="Page 1"]')).toBeVisible();
  await expect.poll(() => inkedPixels(reader, 'Page 1')).toBeGreaterThan(0);

  const viewport = reader.locator('.comic-viewport');
  const box = await viewport.boundingBox();
  await viewport.click({ position: { x: box!.width * 0.9, y: box!.height / 2 } });
  await expect(counter).toHaveText('2 / 3');
  await expect(reader.locator('canvas[aria-label="Page 2"]')).toBeVisible();
  await expect(reader.locator('.comic-progress')).toContainText('67%');

  await reader.reload();
  await expect(counter).toHaveText('2 / 3');
  await expect(reader.locator('canvas[aria-label="Page 2"]')).toBeVisible();
  await expect.poll(() => inkedPixels(reader, 'Page 2')).toBeGreaterThan(0);

  await reader.keyboard.press('ArrowRight');
  await expect(counter).toHaveText('3 / 3');
  await expect(reader.locator('.comic-progress')).toContainText('100%');
  await reader.keyboard.press('ArrowLeft');
  await expect(counter).toHaveText('2 / 3');

  await showPageControls(reader);
  await reader.getByRole('button', { name: 'Contents', exact: true }).click();
  const contents = reader.getByRole('dialog', { name: 'Contents' });
  await expect(contents.getByRole('button', { name: /Website/ })).toBeDisabled();
  await contents.getByRole('button', { name: /Closing/ }).click();
  await expect(counter).toHaveText('3 / 3');
  await reader.keyboard.press('Alt+ArrowLeft');
  await expect(counter).toHaveText('2 / 3');
  expect(violations, violations.join('\n')).toEqual([]);
  expect(decoderRequests).toEqual([]);

  await reader.getByRole('button', { name: 'Set as cover', exact: true }).click();
  await expect(reader.getByText('Page 2 is now the cover.')).toBeVisible();

  await reader.close();
  await page.reload();
  await expect(page.locator('.progress-percent')).toHaveText('67%');
  const secondPage = await coverInk(page);
  expect(secondPage.height).toBe(1600);
  expect(secondPage.inked).toBeGreaterThan(0);

  await page.getByRole('button', { name: 'Cover options' }).click();
  const coverWrite = page.waitForResponse((response) => response.request().method() === 'PUT' && response.url().endsWith('/cover'));
  await page.getByRole('button', { name: 'Use first page', exact: true }).click();
  expect((await coverWrite).status()).toBe(204);
  const firstPage = await coverInk(page);
  expect(firstPage.height).toBe(1600);
  expect(firstPage.inked).toBeGreaterThan(0);
  expect(firstPage.inked).not.toBe(secondPage.inked);

  const scanned = await importPdf(page, writeScannedPdfFixture(fixtureDir), 'scanned');
  const scannedViolations = watchCspViolations(scanned);
  await expect(scanned.locator('canvas[aria-label="Page 1"]')).toBeVisible();
  await expect.poll(() => inkedPixels(scanned, 'Page 1')).toBeGreaterThan(1000);
  await showPageControls(scanned);
  await expect(scanned.getByRole('button', { name: 'No contents', exact: true })).toBeDisabled();
  await scanned.keyboard.press('ArrowRight');
  await expect(scanned.locator('canvas[aria-label="Page 2"]')).toBeVisible();
  await expect.poll(() => inkedPixels(scanned, 'Page 2')).toBeGreaterThan(1000);

  const decoderUrl = (file: string) =>
    expect.objectContaining({
      origin: new URL(getServer().baseUrl).origin,
      pathname: expect.stringMatching(new RegExp(`^/pdfjs-[^/]+/${file}$`))
    });
  const decoderUrls = decoderRequests.map((url) => new URL(url));
  expect(decoderUrls).toHaveLength(2);
  expect(decoderUrls).toEqual(
    expect.arrayContaining([decoderUrl('openjpeg_nowasm_fallback.js'), decoderUrl('jbig2_nowasm_fallback.js')])
  );
  expect(scannedViolations, scannedViolations.join('\n')).toEqual([]);
});
