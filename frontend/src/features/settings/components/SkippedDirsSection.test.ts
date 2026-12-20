// @vitest-environment jsdom
import { nextTick } from 'vue';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const api = vi.hoisted(() => ({ getSkippedDirs: vi.fn() }));
vi.mock('@/api/skippedDirs', () => api);

vi.mock('@/composables/useShelvesStore', async () => {
  const { ref: r } = await import('vue');
  const selectedShelfID = r('s1');
  return { useShelvesStore: () => ({ selectedShelfID }) };
});

import SkippedDirsSection from './SkippedDirsSection.vue';
import { mount } from '#testing/mount';
import { setLocale } from '@/i18n';

async function flush(): Promise<void> {
  for (let i = 0; i < 4; i++) {
    await Promise.resolve();
    await nextTick();
  }
}

async function checked(report: unknown): Promise<HTMLElement> {
  api.getSkippedDirs.mockResolvedValueOnce(report);
  const { host } = mount(SkippedDirsSection);
  host.querySelector<HTMLButtonElement>('[data-testid="skipped-dirs-check"]')?.click();
  await flush();
  return host;
}

const dir = (folder: string, books: number | null, rule = 'default', reason = '') =>
  ({ folder: folder.split('/'), rule, reason, books });

beforeEach(() => {
  setLocale('en');
  vi.clearAllMocks();
});

describe('SkippedDirsSection', () => {
  it('counts nothing until the user asks', () => {
    const { host } = mount(SkippedDirsSection);

    expect(api.getSkippedDirs).not.toHaveBeenCalled();
    expect(host.querySelector('[data-testid="skipped-dirs-with-books"]')).toBeNull();
  });

  it('warns about the skipped directories that hold books, naming path, count and rule', async () => {
    const host = await checked({
      available: true,
      scannedAt: 1,
      dirs: [dir('@eaDir', 0), dir('Fiction/@Snapshot', 3, 'shelf_json', 'snapshots'), dir('.git', null, 'hidden')]
    });

    const warning = host.querySelector('[data-testid="skipped-dirs-with-books"]')?.textContent ?? '';
    expect(warning).toContain('1 skipped directory holds books');
    expect(warning).toContain('Fiction/@Snapshot');
    expect(warning).toContain('3 books');
    expect(warning).toContain("this shelf's list");
    expect(warning).toContain('snapshots');
    expect(warning).not.toContain('@eaDir');

    const rest = host.querySelector('[data-testid="skipped-dirs-rest"]')?.textContent ?? '';
    expect(rest).toContain('Show 2 skipped directories without books');
    expect(rest).toContain('@eaDir');
    expect(rest).toContain('could not be read');
  });

  it('raises no warning when the skipped directories hold no books', async () => {
    const host = await checked({ available: true, scannedAt: 1, dirs: [dir('@eaDir', 0), dir('Fiction/@eaDir', 0)] });

    expect(host.querySelector('[data-testid="skipped-dirs-with-books"]')).toBeNull();
    expect(host.textContent).toContain('No skipped directory holds a book.');
  });

  it('leaves no empty list on a shelf where nothing was skipped', async () => {
    const host = await checked({ available: true, scannedAt: 1, dirs: [] });

    expect(host.textContent).toContain('The last scan skipped no directory.');
    expect(host.querySelector('[data-testid="skipped-dirs-with-books"]')).toBeNull();
    expect(host.querySelector('[data-testid="skipped-dirs-rest"]')).toBeNull();
  });

  it('says why a shelf listed from its book cache has no report', async () => {
    const host = await checked({ available: false, scannedAt: 0, dirs: [] });

    expect(host.querySelector('[data-testid="skipped-dirs-unavailable"]')).not.toBeNull();
  });
});
