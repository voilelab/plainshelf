import { expect, test, type Page } from '@playwright/test';
import { useServer } from './support/server';
import { importBookAs, helloFixturePath, helloMarkdownFixturePath, tinyPngBase64 } from './support/books';
import { openReaderTab } from './support/reader';
import {
  hasMarkdownStyling,
  openFindReplace,
  editorScrollTop,
  editorSelectionText,
  editorText,
  scrollEditorTo,
  setEditorCaret,
  setEditorText,
  sourceEditor
} from './support/sourceEditor';

const getServer = useServer();

async function expectSourceEditorFitsViewport(page: Page): Promise<void> {
  const metrics = await page.evaluate(() => {
    const rect = (selector: string) => {
      const element = document.querySelector(selector);
      if (!(element instanceof HTMLElement)) {
        throw new Error(`Missing ${selector}`);
      }
      const bounds = element.getBoundingClientRect();
      return { top: bounds.top, bottom: bounds.bottom, height: bounds.height };
    };

    return {
      viewportHeight: window.innerHeight,
      page: rect('.source-editor-page'),
      editor: rect('.editor-panel'),
      surface: rect('.source-content-editor')
    };
  });

  expect(metrics.page.bottom).toBeLessThanOrEqual(metrics.viewportHeight + 1);
  expect(metrics.editor.bottom).toBeLessThanOrEqual(metrics.page.bottom + 1);
  expect(metrics.surface.top).toBeGreaterThanOrEqual(metrics.editor.top - 1);
  expect(metrics.surface.bottom).toBeLessThanOrEqual(metrics.editor.bottom + 1);
}

async function expectTopbarFitsTwoRows(page: Page): Promise<void> {
  const centers = await page.locator('.source-editor-topbar').evaluate((bar) =>
    [...bar.children]
      .map((item) => item.getBoundingClientRect())
      .filter((box) => box.height > 0)
      .map((box) => Math.round((box.top + box.bottom) / 2))
  );
  expect(new Set(centers).size, `centers ${centers.join(', ')}`).toBe(2);
}

async function expectToolbarReachableInOneRow(page: Page): Promise<void> {
  const toolbar = page.locator('.source-editor-toolbar');
  expect((await toolbar.boundingBox())!.height).toBeLessThanOrEqual(48);
  const buttons = toolbar.getByRole('button');
  await expect(buttons).toHaveCount(4);
  for (const button of await buttons.all()) {
    await button.click({ trial: true });
  }
}

async function openSourceEditor(
  page: Page,
  baseUrl: string,
  title: string,
  fixturePath = helloFixturePath
): Promise<void> {
  await page.goto(`${baseUrl}/books`);
  await importBookAs(page, fixturePath, title);
  await page.locator('.book-card-view').getByRole('heading', { name: title, exact: true }).click();
  await expect(page).toHaveURL(/\/books\/[^/]+$/);
  await page.getByRole('button', { name: 'More' }).click();
  await page.getByRole('menuitem', { name: 'Edit content' }).click();
  await expect(page).toHaveURL(/\/books\/[^/]+\/sources$/);
  await expect(page.getByText('No pending changes').first()).toBeVisible();
  await expect(sourceEditor(page)).toBeVisible();
}

test('should edit source content and see the change reflected in the reader', { tag: '@smoke' }, async ({ page }) => {
  const { baseUrl } = getServer();

  await openSourceEditor(page, baseUrl, 'srceditor-edit');

  const editor = sourceEditor(page);
  await expect(editor).toBeVisible();
  await expectSourceEditorFitsViewport(page);
  expect(await hasMarkdownStyling(page)).toBe(false);

  await page.setViewportSize({ width: 800, height: 500 });
  await expectSourceEditorFitsViewport(page);
  await expectTopbarFitsTwoRows(page);
  await page.setViewportSize({ width: 320, height: 760 });
  await expectTopbarFitsTwoRows(page);
  await expectToolbarReachableInOneRow(page);
  await page.setViewportSize({ width: 1280, height: 720 });
  await expectSourceEditorFitsViewport(page);

  await page.emulateMedia({ colorScheme: 'dark' });
  await expect(page.locator('.source-editor-page')).toHaveCSS('background-color', 'rgb(28, 26, 23)');
  await expect(page.locator('.reader-layout')).toHaveCSS('color-scheme', 'dark');

  const original = await editorText(page);
  const wrappedOffscreenFiller = Array.from(
    { length: 40 },
    (_, index) => `Filler line ${index + 1}: ${'wrapped content '.repeat(24)}`
  ).join('\n');
  await setEditorText(
    page,
    `${original}\nrepeat repeat\n${wrappedOffscreenFiller}\nDeep search marker.\nEdited by E2E source editor.`
  );

  const findReplace = await openFindReplace(page);
  await findReplace.getByLabel('Find').fill('PlainShelf');
  await findReplace.getByRole('button', { name: 'Next' }).click();
  await expect(findReplace.getByRole('status')).toHaveText('Match 1 of 1.');
  await expect.poll(() => editorSelectionText(page)).toBe('PlainShelf');

  await findReplace.getByLabel('Find').fill('Deep search marker');
  await findReplace.getByRole('button', { name: 'Next' }).click();
  await expect.poll(() => editorSelectionText(page)).toBe('Deep search marker');
  await expect.poll(() => editorScrollTop(page)).toBeGreaterThan(2_000);

  await setEditorCaret(page, 0);
  await scrollEditorTo(page, 0);

  await findReplace.getByLabel('Find').fill('E2E');
  await findReplace.getByLabel('Replace').fill('browser');
  await findReplace.getByRole('button', { name: 'Replace', exact: true }).click();
  await expect.poll(() => editorText(page)).toMatch(/Hello from PlainShelf browser\./);
  await expect(findReplace.getByRole('status')).toHaveText('Replaced 1 occurrence. Match 1 of 1.');

  await findReplace.getByLabel('Find').fill('repeat');
  await findReplace.getByLabel('Replace').fill('done');
  await findReplace.getByRole('button', { name: 'Replace all' }).click();
  await expect.poll(() => editorText(page)).toMatch(/done done/);
  await expect(findReplace.getByRole('status')).toHaveText('Replaced 2 occurrences.');

  await expect(page.getByText('Unsaved changes').first()).toBeVisible();
  const saveButton = page.getByRole('button', { name: 'Save*' });
  await expect(saveButton).toBeEnabled();
  await saveButton.click();

  await expect(page.getByText('Source saved.')).toBeVisible();

  await page.getByRole('button', { name: 'Back' }).click();
  await expect(page).toHaveURL(/\/books\/[^/]+$/);
  const reader = await openReaderTab(page, () =>
    page.getByRole('button', { name: /reading/i }).click()
  );

  const readerContent = reader.locator('.reader-content');
  await expect(readerContent).toBeVisible();
  await reader.emulateMedia({ colorScheme: 'dark' });
  await expect(reader.locator('.reader-layout')).toHaveCSS('color-scheme', 'light');
  await expect(async () => {
    await readerContent.evaluate((el) => el.scrollTo({ top: el.scrollHeight }));
    await expect(reader.getByText('Edited by E2E source editor.')).toBeVisible({ timeout: 1000 });
  }).toPass();
});

test('should read a new current source, then the imported one after deleting it', { tag: '@smoke' }, async ({
  page
}) => {
  const { baseUrl } = getServer();

  await openSourceEditor(page, baseUrl, 'srceditor-newsource');

  const sourceIds = () =>
    page.locator('.source-item .source-item-top').evaluateAll((tops) => tops.map((top) => top.getAttribute('title') ?? ''));
  const sourceItem = (id: string) => page.locator('.source-item', { has: page.locator(`.source-item-top[title="${id}"]`) });
  const [importedId] = await sourceIds();

  const newBtn = page.getByRole('button', { name: 'New' });
  await newBtn.click();

  await expect(newBtn).toBeEnabled();
  const editor = sourceEditor(page);
  await expect(editor).toBeVisible();
  await expect.poll(() => editorText(page)).toBe('');
  await expect(page.getByText('No pending changes').first()).toBeVisible();

  await editor.click();
  await page.keyboard.type('This is the second source.');
  await expect.poll(() => editorText(page)).toBe('This is the second source.');

  await expect(page.getByText('Unsaved changes').first()).toBeVisible();
  const saveButton = page.getByRole('button', { name: 'Save*' });
  await expect(saveButton).toBeEnabled();
  await saveButton.click();
  await expect(page.getByText('Source saved.')).toBeVisible();

  if (await page.getByRole('button', { name: 'Set as current' }).isVisible()) {
    await page.getByRole('button', { name: 'Set as current' }).click();
    await expect(page.getByText('Current source updated.')).toBeVisible();
  }

  await page.getByRole('button', { name: 'Back' }).click();
  await expect(page).toHaveURL(/\/books\/[^/]+$/);
  const reader = await openReaderTab(page, () =>
    page.getByRole('button', { name: 'Start reading' }).click()
  );

  await expect(reader.getByText('This is the second source.')).toBeVisible();
  await reader.close();

  await page.getByRole('button', { name: 'More' }).click();
  await page.getByRole('menuitem', { name: 'Edit content' }).click();
  await expect(page.locator('.source-item')).toHaveCount(2);
  const doomedId = (await sourceIds()).find((id) => id !== importedId);
  if (!doomedId) {
    throw new Error(`Expected a second source alongside ${importedId}`);
  }
  await expect(sourceItem(doomedId).getByText('Current')).toBeVisible();

  await sourceItem(doomedId).getByRole('button', { name: /^Delete source / }).click();
  await page.getByRole('button', { name: 'Delete', exact: true }).click();
  await expect(page.locator('.source-item')).toHaveCount(1);
  await expect(sourceItem(importedId).getByText('Current')).toBeVisible();

  await page.getByRole('button', { name: 'Back' }).click();
  await expect(page).toHaveURL(/\/books\/[^/]+$/);
  const importedReader = await openReaderTab(page, () =>
    page.getByRole('button', { name: /reading/i }).click()
  );
  await expect(importedReader.getByText('Hello from PlainShelf E2E.')).toBeVisible();
});

test('should store external images, delete a missing one and show the rest in the reader', async ({ page }) => {
  const { baseUrl } = getServer();

  const fetched: string[] = [];
  await page.route('**/external-images', async (route) => {
    const { url } = route.request().postDataJSON() as { url: string };
    fetched.push(url);
    if (url.includes('gone')) {
      await route.fulfill({
        status: 422,
        json: { error: { code: 'EXTERNAL_IMAGE_NOT_FOUND', message: 'gone' } }
      });
      return;
    }
    await route.fulfill({ contentType: 'image/png', body: Buffer.from(tinyPngBase64, 'base64') });
  });

  await openSourceEditor(page, baseUrl, 'srceditor-images', helloMarkdownFixturePath);
  await setEditorText(
    page,
    'See ![Map](https://images.test/map.png) here.\n\n![Lost](https://gone.test/lost.png)\n\n![Later](https://gone.test/later.png)\n\n```\n![Map](https://images.test/map.png)\n```\n'
  );
  const imagesButton = page.getByRole('button', { name: 'External images' });
  await expect(imagesButton).toBeHidden();
  await page.getByRole('button', { name: 'Save*' }).click();
  await expect(imagesButton).toHaveText('External images 3');

  await imagesButton.click();
  const dialog = page.getByRole('dialog', { name: 'External images' });
  await expect(dialog).toContainText('images.test');
  await expect(dialog).toContainText('they will see your IP address');
  expect(fetched).toEqual([]);

  await dialog.getByRole('button', { name: 'Download 3 images' }).click();
  await expect(dialog).toContainText('1 image downloaded');
  await expect(dialog).toContainText('The image no longer exists (404)');
  expect(fetched).toEqual(['https://images.test/map.png', 'https://gone.test/lost.png', 'https://gone.test/later.png']);

  await dialog.getByRole('group', { name: 'Lost' }).getByLabel('Delete').check();
  await dialog.getByRole('button', { name: 'Apply: store 1, delete 1' }).click();
  await expect(page.getByText('External images updated.')).toBeVisible();
  await expect(imagesButton).toHaveText('External images 1');
  expect(await editorText(page)).toMatch(
    /^See\n!\[Map\]\(assets\/web-[0-9a-f]{16}\.png\)\nhere\.\n\n!\[Later\]\(https:\/\/gone\.test\/later\.png\)\n\n```\n!\[Map\]\(https:\/\/images\.test\/map\.png\)\n```\n$/
  );

  await page.getByRole('button', { name: 'Back' }).click();
  const reader = await openReaderTab(page, () =>
    page.getByRole('button', { name: 'Start reading' }).click()
  );
  const map = reader.getByRole('img', { name: 'Map' });
  await expect(map).toBeVisible();
  await expect.poll(() => map.evaluate((image: HTMLImageElement) => image.naturalWidth)).toBe(1);

  await expect(reader.getByText('Later', { exact: true })).toBeVisible();
  await reader.getByRole('link', { name: 'Download external images' }).click();
  await expect(reader.getByRole('button', { name: 'External images' })).toHaveText('External images 1');
});

