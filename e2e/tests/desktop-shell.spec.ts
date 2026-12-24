import { expect, test } from '@playwright/test';
import { useServer } from './support/server';
import { chaptersMarkdownFixturePath, importBookFromPath } from './support/books';
import { expectDesktopShellEngaged, openDesktopAt } from './support/desktop';

const getServer = useServer();

test('desktop shell stays engaged across in-app navigation, and its reader fills the window and turns pages from the blank area', async ({ page }) => {
  const { baseUrl } = getServer();

  await openDesktopAt(page, baseUrl, '/books');
  await expect(page.getByRole('heading', { name: 'All books' })).toBeVisible();
  await expectDesktopShellEngaged(page);

  await page.getByRole('link', { name: 'Home' }).click();
  await expect(page).toHaveURL(/\/home$/);
  await expectDesktopShellEngaged(page);

  await page.getByRole('link', { name: 'Settings' }).click();
  await expect(page).toHaveURL(/\/settings$/);
  await expectDesktopShellEngaged(page);

  await page.getByRole('tab', { name: 'Shelves' }).click();
  await expect(page.getByRole('button', { name: 'Add a shelf' })).toBeVisible();
  await expect(
    page.getByText('Shelves are managed by the server configuration.')
  ).toHaveCount(0);

  await openDesktopAt(page, baseUrl, '/books');
  await importBookFromPath(page, chaptersMarkdownFixturePath);
  await page.locator('.book-card-view').getByRole('heading', { name: 'chapters', exact: true }).click();
  await expect(page).toHaveURL(/\/books\/[^/?]+/);
  const bookID = new URL(page.url()).pathname.split('/').pop()!;
  await page.evaluate(() => localStorage.setItem('reader-reading-mode', 'pages'));

  for (const zoom of [1, 0.5, 1.5]) {
    await test.step(`reader at zoom ${zoom}`, async () => {
      await page.evaluate((value) => localStorage.setItem('app-zoom-level', String(value)), zoom);
      await openDesktopAt(page, baseUrl, `/reader/${bookID}`);
      const content = page.locator('.reader-content');
      const position = page.locator('.reader-nav-center strong');
      await expect(content).toBeVisible();
      await expect(position).toHaveText('1 / 4');

      const { innerHeight, contentBox, documentBox, textBottom } = await page.evaluate(() => {
        const box = (selector: string) => document.querySelector(selector)!.getBoundingClientRect().toJSON() as DOMRect;
        return {
          innerHeight: window.innerHeight,
          contentBox: box('.reader-content'),
          documentBox: box('.reader-document'),
          textBottom: box('.reader-text').bottom
        };
      });
      expect(documentBox.bottom, 'the page must not run past the window').toBeLessThanOrEqual(innerHeight);
      expect(innerHeight - contentBox.bottom, 'the page must reach the window bottom').toBeLessThanOrEqual(60 * zoom);
      const blankY = contentBox.bottom - 4;
      expect(blankY, 'the click must land below the text').toBeGreaterThan(textBottom);

      await page.mouse.click(contentBox.right - contentBox.width / 8, blankY);
      await expect(position).toHaveText('2 / 4');
      await page.mouse.click(contentBox.left + contentBox.width / 2, blankY);
      await expect(position).toHaveText('2 / 4');
      await page.mouse.click(contentBox.left + contentBox.width / 8, blankY);
      await expect(position).toHaveText('1 / 4');
    });
  }
});
