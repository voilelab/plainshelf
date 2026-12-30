import { expect, test } from '@playwright/test';
import { useServer } from './support/server';
import { chaptersMarkdownFixturePath, importBookFromPath } from './support/books';
import { expectDesktopShellEngaged, openDesktopAt } from './support/desktop';

const getServer = useServer();

test('desktop shell stays engaged across in-app navigation, and its reader fills the window and keeps its text still while the controls toggle', async ({ page }) => {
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
      await expect(position).toHaveText('Chapter 1 / 4');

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
      await expect(position).toHaveText('Chapter 2 / 4');

      const controls = page.locator('.reader-topbar');
      const toggle = page.getByRole('button', { name: 'Reading controls' });
      const layout = () => content.evaluate((el) => {
        return { box: el.getBoundingClientRect().toJSON(), scrollTop: el.scrollTop, scrollHeight: el.scrollHeight };
      });
      const closedLayout = await layout();
      await expect(controls).toBeHidden();
      await page.mouse.click(contentBox.left + contentBox.width / 2, blankY);
      await expect(controls).toBeVisible();
      expect(await layout()).toEqual(closedLayout);
      for (const bar of ['.reader-topbar', '.reader-bottombar']) {
        const box = (await page.locator(bar).boundingBox())!;
        expect(box.x).toBeGreaterThanOrEqual(0);
        expect(box.x + box.width).toBeLessThanOrEqual(await page.evaluate(() => window.innerWidth));
      }
      await page.keyboard.press('Escape');
      await expect(controls).toBeHidden();
      expect(await layout()).toEqual(closedLayout);
      await toggle.press('Enter');
      await page.keyboard.press('Tab');
      await expect(page.getByRole('button', { name: 'Back', exact: true })).toBeFocused();
      await page.keyboard.press('Escape');
      await expect(toggle).toBeFocused();
      await expect(position).toHaveText('Chapter 2 / 4');
      await page.mouse.click(contentBox.left + contentBox.width / 8, blankY);
      await expect(position).toHaveText('Chapter 1 / 4');
    });
  }
});
