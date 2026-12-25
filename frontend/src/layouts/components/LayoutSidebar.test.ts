// @vitest-environment jsdom
import { defineComponent } from 'vue';
import { createMemoryHistory, createRouter } from 'vue-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { mount } from '#testing/mount';

const platform = vi.hoisted(() => ({ mobile: false, writable: true, downloads: false }));

vi.mock('./SidebarFolderSection.vue', () => ({ default: { render: () => null } }));
vi.mock('./SidebarShelfPicker.vue', () => ({ default: { render: () => null } }));
vi.mock('@/layouts/composables/useShelfPicker', () => ({ useShelfPicker: () => ({}) }));
vi.mock('@/providers', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/providers')>()),
  isMobileRuntime: () => platform.mobile,
  getBookshelfProvider: () => ({ listDownloadedBookEntries: platform.downloads ? () => [] : undefined })
}));
vi.mock('@/composables/useShelfCapabilities', async () => {
  const { computed } = await import('vue');
  return { useShelfCapabilities: () => ({ download: computed(() => platform.downloads) }) };
});
vi.mock('@/composables/useWriteAccess', async () => {
  const { computed } = await import('vue');
  return {
    useWriteAccess: () => ({
      libraryEditingAvailable: computed(() => platform.writable),
      serverAdminAvailable: computed(() => platform.writable)
    })
  };
});

const { setLocale } = await import('@/i18n');
const { default: LayoutSidebar } = await import('./LayoutSidebar.vue');

async function render(props: Record<string, unknown> = {}, path = '/books'): Promise<HTMLElement> {
  const page = defineComponent({ render: () => null });
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/series/:name', name: 'series-detail', component: page },
      { path: '/:rest(.*)*', component: page }
    ]
  });
  await router.push(path);
  return mount(LayoutSidebar, {
    props: {
      rail: false,
      showRailNav: false,
      collapsedSections: { folders: false, reading: false, maintenance: false, admin: false },
      hasActiveShelf: true,
      folderManagement: {},
      ...props
    },
    plugins: [router]
  }).host;
}

function links(host: HTMLElement): (string | null)[] {
  return [...host.querySelectorAll('a')].map((el) => el.getAttribute('href'));
}

beforeEach(() => {
  setLocale('en');
  Object.assign(platform, { mobile: false, writable: true, downloads: false });
});

describe('LayoutSidebar', () => {
  it('leaves only settings without a shelf, expanded or railed', async () => {
    expect(links(await render({ hasActiveShelf: false }))).toEqual(['/settings']);
    expect(links(await render({ hasActiveShelf: false, rail: true, showRailNav: true }))).toEqual(['/settings']);
  });

  it('drops editing and admin links on a client that cannot write', async () => {
    platform.writable = false;

    expect(links(await render())).toEqual(['/home', '/read-history', '/series', '/settings']);
  });

  it('links downloads where the client keeps them', async () => {
    platform.downloads = true;

    expect(links(await render())).toContain('/downloads');
    expect(links(await render({ rail: true, showRailNav: true }))).toContain('/downloads');
  });

  it('leaves the tab bar destinations out of the mobile drawer', async () => {
    Object.assign(platform, { mobile: true, writable: false, downloads: true });

    expect(links(await render())).toEqual(['/home', '/series']);
  });

  it('shows the full sidebar in a drawer even when the saved mode is the rail', async () => {
    const host = await render({ rail: true, showRailNav: false });

    expect(host.querySelector('.sidebar-inner')).not.toBeNull();
    expect(host.querySelector('.collapse-btn')?.getAttribute('aria-label')).toBe('Expand sidebar');
  });

  it('marks series active on a series page', async () => {
    const host = await render({}, '/series/Dune');

    expect(host.querySelector('a[href="/series"]')?.classList.contains('active')).toBe(true);
  });

  it('reports the mode button and each section toggle', async () => {
    const onToggleMode = vi.fn();
    const onToggleSection = vi.fn();
    const host = await render({ onToggleMode, onToggleSection });

    host.querySelector<HTMLElement>('.collapse-btn')!.click();
    host.querySelectorAll<HTMLElement>('.sidebar-section-toggle').forEach((el) => el.click());

    expect(onToggleMode).toHaveBeenCalledTimes(1);
    expect(onToggleSection.mock.calls).toEqual([['reading'], ['maintenance'], ['admin']]);
  });
});
