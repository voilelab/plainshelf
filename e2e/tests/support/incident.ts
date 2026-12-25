import type { Page } from '@playwright/test';

export async function failNextScan(page: Page, incident: string): Promise<void> {
  await page.route(
    '**/scans',
    (route) =>
      route.fulfill({ status: 500, json: { error: { code: 'INTERNAL', message: 'scan failed', incident } } }),
    { times: 1 }
  );
}
