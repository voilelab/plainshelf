import { expect, test, type Locator, type Page } from '@playwright/test';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { useServer } from './support/server';
import { importBookFromPath } from './support/books';
import { openReaderTab } from './support/reader';
import {
  epubFixtureChapters,
  epubFixtureDescription,
  epubFixtureTitle,
  writeEpubFixture
} from './support/epub';

const getServer = useServer();

let fixtureDir = '';
let epubFixturePath = '';
let longTextPath = '';

test.beforeAll(() => {
  fixtureDir = fs.mkdtempSync(path.join(os.tmpdir(), 'plainshelf-mobile-reader-'));
  epubFixturePath = writeEpubFixture(fixtureDir);
  longTextPath = path.join(fixtureDir, 'long.txt');
  fs.writeFileSync(
    longTextPath,
    Array.from({ length: 80 }, (_, index) => `Paragraph ${index} ${'keeps the reader busy for a while. '.repeat(6)}`)
      .join('\n\n')
  );
});

test.afterAll(() => {
  if (fixtureDir) fs.rmSync(fixtureDir, { recursive: true, force: true });
});

async function importEpub(page: Page): Promise<void> {
  await page.getByRole('button', { name: /^Import/ }).click();
  await page.getByRole('menuitem', { name: 'Import from files' }).click();
  const dialog = page.getByRole('dialog', { name: 'Import Book' });
  await dialog.locator('input[type="file"]').setInputFiles(epubFixturePath);
  const importButton = dialog.getByRole('button', { name: 'Import', exact: true });
  await importButton.click();
  await dialog.getByRole('button', { name: 'Done' }).click();
}

async function openReader(page: Page): Promise<Page> {
  await page.locator('.book-card-view').getByRole('heading', { name: epubFixtureTitle, exact: true }).click();
  // Playwright 1.62.1 popups inherit the context viewport, not the opener's page override.
  return openReaderTab(page, () => page.getByRole('button', { name: 'Start reading' }).click());
}

// Playwright 1.62.1 dispatchEvent uses createTouch/createTouchList with page coordinates on WebKit; new Touch throws Illegal constructor there (a2bf1cff).
interface LegacyTouchDocument extends Document {
  createTouch(
    view: Window,
    target: EventTarget,
    identifier: number,
    pageX: number,
    pageY: number,
    screenX: number,
    screenY: number
  ): Touch;
  createTouchList(...touches: Touch[]): TouchList;
}

async function dispatchTouchGesture(
  target: Locator,
  points: Array<{ x: number; y: number }>,
  pointerId = 1
): Promise<void> {
  await target.evaluate((element, { gesturePoints, identifier }) => {
    const doc = element.ownerDocument as LegacyTouchDocument;
    const legacy =
      typeof doc.createTouch === 'function' && typeof doc.createTouchList === 'function';

    const createTouch = (point: { x: number; y: number }) => {
      if (!legacy) {
        return new Touch({
          identifier,
          target: element,
          clientX: point.x,
          clientY: point.y,
          screenX: point.x,
          screenY: point.y
        });
      }
      return doc.createTouch(
        doc.defaultView as Window,
        element,
        identifier,
        point.x + (doc.scrollingElement?.scrollLeft ?? 0),
        point.y + (doc.scrollingElement?.scrollTop ?? 0),
        point.x,
        point.y
      );
    };
    const asTouches = (touches: Touch[]) => (legacy ? doc.createTouchList(...touches) : touches);
    const dispatch = (type: string, touches: Touch[], changedTouches: Touch[]) => {
      element.dispatchEvent(new TouchEvent(type, {
        bubbles: true,
        cancelable: true,
        touches: asTouches(touches),
        targetTouches: asTouches(touches),
        changedTouches: asTouches(changedTouches)
      }));
    };

    const firstTouch = createTouch(gesturePoints[0]);
    dispatch('touchstart', [firstTouch], [firstTouch]);
    for (const point of gesturePoints.slice(1, -1)) {
      const moveTouch = createTouch(point);
      dispatch('touchmove', [moveTouch], [moveTouch]);
    }
    const lastTouch = createTouch(gesturePoints[gesturePoints.length - 1]);
    dispatch('touchend', [], [lastTouch]);
  }, { gesturePoints: points, identifier: pointerId });
}

async function firstVisibleParagraph(content: Locator): Promise<number> {
  return content.evaluate((element) => {
    const top = element.getBoundingClientRect().top;
    const visible = [...element.querySelectorAll('.reader-text-block')].find(
      (block) => block.getBoundingClientRect().bottom > top
    );
    return Number(visible?.textContent?.match(/^Paragraph (\d+)/)?.[1] ?? -1);
  });
}

test('drives the mobile reader with real touch gestures and layout settings', async ({ page }) => {
  const { baseUrl } = getServer();

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`${baseUrl}/books`);
  await importEpub(page);
  const reader = await openReader(page);
  await reader.setViewportSize({ width: 390, height: 844 });

  const mobileReader = reader.locator('[data-reader-variant="mobile"]');
  await expect(mobileReader).toBeVisible();

  const box = await mobileReader.boundingBox();
  expect(box).not.toBeNull();
  const center = { x: box!.x + box!.width / 2, y: box!.y + box!.height / 2 };

  await dispatchTouchGesture(mobileReader, [center, center]);
  await expect(mobileReader.locator('.mobile-reader-toolbar')).toBeVisible();
  await expect(mobileReader.getByText('Chapter 1 / 3', { exact: true })).toBeVisible();
  await expect(mobileReader.getByText(epubFixtureDescription)).toBeVisible();

  await dispatchTouchGesture(mobileReader, [
    { x: box!.x + box!.width * 0.8, y: center.y },
    { x: box!.x + box!.width * 0.5, y: center.y + 4 },
    { x: box!.x + box!.width * 0.2, y: center.y + 6 }
  ], 2);
  await expect(mobileReader.getByText('Chapter 2 / 3', { exact: true })).toBeVisible();
  await expect(mobileReader.getByRole('heading', { name: epubFixtureChapters[0] })).toBeVisible();

  await dispatchTouchGesture(mobileReader, [
    { x: box!.x + box!.width * 0.2, y: center.y },
    { x: box!.x + box!.width * 0.5, y: center.y },
    { x: box!.x + box!.width * 0.8, y: center.y }
  ], 3);
  await expect(mobileReader.getByText('Chapter 1 / 3', { exact: true })).toBeVisible();
  await expect(mobileReader.getByText(epubFixtureDescription)).toBeVisible();

  await reader.close();
  await page.goto(`${baseUrl}/books`);
  await importBookFromPath(page, longTextPath);
  await page.locator('.book-card-view').getByRole('heading', { name: 'long', exact: true }).click();
  const textReader = await openReaderTab(page, () => page.getByRole('button', { name: 'Start reading' }).click());
  await textReader.setViewportSize({ width: 390, height: 844 });
  const content = textReader.locator('.mobile-reader-content');
  await expect(content.getByText('Paragraph 0 ', { exact: false })).toBeVisible();
  // WebKit has no scroll anchoring (caniuse css-overflow-anchor), so Chromium's would hide a lost position.
  await content.evaluate((element) => {
    element.style.overflowAnchor = 'none';
    element.scrollTop = element.scrollHeight / 2;
  });
  await expect.poll(() => firstVisibleParagraph(content)).toBeGreaterThan(20);
  await textReader.waitForTimeout(300);
  const readingAt = await firstVisibleParagraph(content);

  const surface = textReader.locator('[data-reader-variant="mobile"]');
  await dispatchTouchGesture(surface, [center, center], 4);
  await textReader.getByRole('button', { name: 'Choose reading font, theme and layout' }).click();
  const dialog = textReader.getByRole('dialog');
  const pick = (group: string, option: string) =>
    dialog.getByRole('radiogroup', { name: group }).getByRole('radio', { name: option }).click();
  await pick('Line spacing', 'Relaxed');
  await pick('First-line indent', '2 characters');
  await pick('Page margins', 'Wide');
  await pick('Alignment', 'Justified');
  await dialog.getByRole('button', { name: 'Done' }).click();

  const layout = () => content.evaluate((element) => {
    const line = element.querySelector('.reader-text-line');
    if (!line) return null;
    const style = getComputedStyle(line);
    const size = parseFloat(style.fontSize);
    return {
      lineHeight: parseFloat(style.lineHeight) / size,
      indent: parseFloat(style.textIndent) / size,
      align: style.textAlign,
      margin: getComputedStyle(line.closest('.reader-content')!).paddingLeft
    };
  });
  const chosen = { lineHeight: expect.closeTo(2.2, 2), indent: 2, align: 'justify', margin: '40px' };
  await expect.poll(layout).toEqual(chosen);
  await expect.poll(async () => Math.abs(await firstVisibleParagraph(content) - readingAt)).toBeLessThanOrEqual(1);

  await textReader.reload();
  await expect.poll(layout).toEqual(chosen);
  await expect.poll(async () => Math.abs(await firstVisibleParagraph(content) - readingAt)).toBeLessThanOrEqual(1);
});
