// @vitest-environment jsdom
import { defineComponent, h, type Component } from 'vue';
import { createMemoryHistory, createRouter } from 'vue-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { mount } from '#testing/mount';

vi.mock('@/components/MainTopbar.vue', async () => {
  const { defineComponent: define, h: render } = await import('vue');
  return {
    default: define({
      props: ['narrow', 'drawerOpen', 'locationLabel', 'backTo'],
      emits: ['toggle-drawer'],
      setup: (props, { emit }) => () =>
        render('button', {
          class: 'topbar-stub',
          'data-label': props.locationLabel,
          'data-back': JSON.stringify(props.backTo),
          onClick: () => emit('toggle-drawer')
        })
    })
  };
});

const { setLocale } = await import('@/i18n');
const { default: LayoutMain } = await import('./LayoutMain.vue');

const page: Component = defineComponent({ render: () => h('div', { class: 'routed-page' }) });

async function render(path: string, props: Record<string, unknown> = {}) {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/books', name: 'library', component: page },
      { path: '/series', name: 'series-list', component: page },
      { path: '/settings', name: 'settings', component: page, meta: { shelfOptional: true } },
      {
        path: '/shelf',
        name: 'mobile-shelf-edit',
        component: page,
        meta: { backTo: { path: '/settings', query: { tab: 'shelves' } } }
      }
    ]
  });
  await router.push(path);
  const { host } = mount(LayoutMain, {
    props: { narrow: true, drawerOpen: false, hasActiveShelf: true, booting: false, currentFolder: undefined, ...props },
    plugins: [router]
  });
  return { host, topbar: host.querySelector<HTMLElement>('.topbar-stub')! };
}

beforeEach(() => setLocale('en'));

describe('LayoutMain', () => {
  it.each([
    ['/books', undefined, 'Library'],
    ['/books', 'Fiction/Classics', 'Classics'],
    ['/books', '/', 'Library'],
    ['/series', 'Fiction', 'Series']
  ])('labels %s with folder %s as %s', async (path, currentFolder, label) => {
    const { topbar } = await render(path, { currentFolder });

    expect(topbar.dataset.label).toBe(label);
  });

  it('carries the current query into the back target', async () => {
    const { topbar } = await render('/shelf?mobile-shell-preview=1');

    expect(JSON.parse(topbar.dataset.back!)).toEqual({
      path: '/settings',
      query: { 'mobile-shell-preview': '1', tab: 'shelves' }
    });
  });

  it('passes the drawer toggle up', async () => {
    const onToggleDrawer = vi.fn();
    const { topbar } = await render('/books', { onToggleDrawer });

    topbar.click();

    expect(onToggleDrawer).toHaveBeenCalledTimes(1);
  });

  it('withholds a shelf page, but not a shelf-optional one, without a shelf', async () => {
    const library = await render('/books', { hasActiveShelf: false });
    expect(library.host.querySelector('.routed-page')).toBeNull();
    expect(library.host.querySelector('.no-shelf-panel')).not.toBeNull();

    const settings = await render('/settings', { hasActiveShelf: false });
    expect(settings.host.querySelector('.routed-page')).not.toBeNull();
  });
});
