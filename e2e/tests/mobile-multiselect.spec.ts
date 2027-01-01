import { expect, test, type Locator, type Page } from '@playwright/test';
import { helloFixturePath, importBookAs } from './support/books';
import { addFolder, selectFolder } from './support/folders';
import { failNextScan } from './support/incident';
import { connectMobile, reopenMobileAt } from './support/mobile';
import { useServer } from './support/server';

const getServer = useServer();

const HOLD_PAST_MENU_DELAY_MS = 900;

async function longPress(page: Page, row: Locator): Promise<void> {
  await row.dispatchEvent('pointerdown', {
    pointerType: 'touch',
    pointerId: 1,
    clientX: 24,
    clientY: 24,
    isPrimary: true
  });
  await page.waitForTimeout(HOLD_PAST_MENU_DELAY_MS);
  await row.dispatchEvent('pointerup', {
    pointerType: 'touch',
    pointerId: 1,
    clientX: 24,
    clientY: 24,
    isPrimary: true
  });
}

async function longPressWithCompatibilityClick(page: Page, row: Locator): Promise<void> {
  await longPress(page, row);
  await row.dispatchEvent('click');
}

async function expectFirstTapSelects(page: Page, pressed: Locator, other: Locator): Promise<void> {
  await expect(pressed).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByRole('menu')).toHaveCount(0);
  await other.click();
  await expect(other).toHaveAttribute('aria-selected', 'true');
  await expect(pressed).toHaveAttribute('aria-selected', 'true');
}

test('mobile library marks download state on every row, refreshes it after a batch download, and keeps its place', async ({ page }) => {
  const { baseUrl } = getServer();

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`${baseUrl}/books`);
  await importBookAs(page, helloFixturePath, 'download-state-hello');
  await importBookAs(page, helloFixturePath, 'second-pick');

  const webRow = page.locator('.book-card-view', { hasText: 'download-state-hello' });
  await expect(webRow).toBeVisible();
  await expect(webRow.locator('.book-download-badge')).toHaveCount(0);

  await connectMobile(page, baseUrl);
  await reopenMobileAt(page, baseUrl, '/books');

  const row = page.locator('.book-card-view', { hasText: 'download-state-hello' });
  const badge = row.locator('.book-download-badge');
  await expect(badge).toHaveText('Not downloaded');

  await longPressWithCompatibilityClick(page, row);
  const secondPick = page.locator('.book-card-view', { hasText: 'second-pick' });
  await expectFirstTapSelects(page, row, secondPick);
  await secondPick.click();
  await expect(secondPick).toHaveAttribute('aria-selected', 'false');
  await page
    .locator('.mobile-selection-actions')
    .getByRole('button', { name: 'Download to device' })
    .click();
  const downloadDialog = page.getByRole('dialog', { name: 'Download to device' });
  await expect(downloadDialog.getByText('1 book downloaded.')).toBeVisible();
  await downloadDialog.getByRole('button', { name: 'Close', exact: true }).click();

  await expect(badge).toHaveText('Downloaded');

  await page.setViewportSize({ width: 390, height: 420 });
  const scroller = page.locator('.main-scroll');
  const scrollTop = () => scroller.evaluate((element) => Math.round(element.scrollTop));
  await scroller.evaluate((element) => element.scrollTo(0, element.scrollHeight));
  const left = await scrollTop();
  expect(left).toBeGreaterThan(100);
  await row.evaluate((element: HTMLElement) => element.click());
  await expect(page.getByRole('heading', { name: 'download-state-hello' })).toBeInViewport();
  expect(await scrollTop(), 'the book page opens at its top').toBe(0);

  await page.goBack();
  await expect(row).toBeVisible();
  await expect.poll(scrollTop, { message: 'back returns to where the book was picked' }).toBe(left);
});

test('mobile library keeps the download badge inside its row and notices above the tab bar and menus clear of the system bars', async ({ page, browserName }) => {
  const { baseUrl } = getServer();

  await page.goto(`${baseUrl}/books`);
  await addFolder(page, 'badgelayout/a-rather-long-nested-folder-name');
  await selectFolder(page, 'a-rather-long-nested-folder-name');
  await importBookAs(page, helloFixturePath, 'badge-layout-book');
  await importBookAs(page, helloFixturePath, 'second-row');

  await page.setViewportSize({ width: 390, height: 844 });
  await connectMobile(page, baseUrl);
  await page.evaluate(() => window.localStorage.setItem('plainshelf.books.viewMode', 'list'));
  await reopenMobileAt(page, baseUrl, '/books');

  const row = page.locator('.book-list-row', { hasText: 'badge-layout-book' });
  const badge = row.locator('.book-download-badge');
  await expect(badge).toHaveText('Not downloaded');

  const layout = await row.evaluate((element) => {
    const folder = element.querySelector('.book-list-folder') as HTMLElement;
    const badgeElement = element.querySelector('.book-download-badge') as HTMLElement;
    return {
      overflow: element.scrollWidth - element.clientWidth,
      folderOverhang: folder.getBoundingClientRect().right - element.getBoundingClientRect().right,
      badgeClipped: badgeElement.scrollWidth - badgeElement.clientWidth
    };
  });

  expect(layout.overflow).toBeLessThanOrEqual(0);
  expect(layout.folderOverhang).toBeLessThanOrEqual(0);
  expect(layout.badgeClipped).toBeLessThanOrEqual(0);

  await longPress(page, row);
  await expectFirstTapSelects(page, row, page.locator('.book-list-row', { hasText: 'second-row' }));
  await page.keyboard.press('Escape');
  await expect(row).toHaveAttribute('aria-selected', 'false');

  const moreActions = page.getByRole('button', { name: 'More library actions' });
  const rescan = page.getByRole('menuitem', { name: 'Update book list' });
  await failNextScan(page, 'K7MQ4XZB');
  await moreActions.click();
  await rescan.click();
  const incident = page.locator('.error-incident');
  await expect(incident).toContainText('K7MQ4XZB');
  await page.keyboard.press('Escape');
  await expect(page.getByRole('menu')).toHaveCount(0);

  await moreActions.click();
  await rescan.click();
  const toast = page.locator('.reka-toast-viewport .reka-toast');
  await expect(toast).toBeVisible();
  const toastBox = await toast.boundingBox();
  const tabBarBox = await page.locator('.mobile-tab-bar').boundingBox();
  const incidentBox = await incident.boundingBox();
  expect(incidentBox!.y + incidentBox!.height, 'incident above the tab bar').toBeLessThanOrEqual(tabBarBox!.y);
  expect(toastBox!.y + toastBox!.height, 'toast above the incident').toBeLessThanOrEqual(incidentBox!.y);

  if (browserName === 'chromium') {
    await reopenMobileAt(page, baseUrl, '/settings?tab=general');
    const themeSelect = page.getByTestId('theme-select');
    await themeSelect.scrollIntoViewIfNeeded();
    const trigger = (await themeSelect.boundingBox())!;
    const navigationBarTop = Math.ceil(trigger.y + trigger.height + 60);
    const devtools = await page.context().newCDPSession(page);
    const setBottomInset = (bottom: number) =>
      devtools.send('Emulation.setSafeAreaInsetsOverride', { insets: { bottom } });
    await setBottomInset(844 - navigationBarTop);
    await themeSelect.click();
    const lastOption = (await page.getByRole('option').last().boundingBox())!;
    expect(lastOption.y + lastOption.height, 'menu above the navigation bar').toBeLessThanOrEqual(navigationBarTop);
    await page.keyboard.press('Escape');
    await setBottomInset(0);
  }

  await page.setViewportSize({ width: 844, height: 390 });
  await reopenMobileAt(page, baseUrl, '/books');
  await page.getByRole('button', { name: 'Collapse sidebar' }).click();
  await page.getByRole('button', { name: 'Expand sidebar' }).click();
  await expect(page.locator('.sidebar-brand')).toBeVisible();
});
