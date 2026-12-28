// @vitest-environment jsdom
import { defineComponent, nextTick } from 'vue';
import { createMemoryHistory, createRouter } from 'vue-router';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { mount } from '#testing/mount';
import { useShelvesStore } from '@/composables/useShelvesStore';
import { setLocale } from '@/i18n';
import ShelfUnavailablePanel from './ShelfUnavailablePanel.vue';

const { loading } = useShelvesStore();

function mountPanel(booting: boolean): HTMLElement {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [{ path: '/:rest(.*)*', component: defineComponent({ render: () => null }) }]
  });
  return mount(ShelfUnavailablePanel, { props: { booting }, plugins: [router] }).host;
}

beforeEach(() => setLocale('en'));

afterEach(() => {
  loading.value = false;
});

it.each([
  ['the app boots', true, false],
  ['shelves load', false, true]
])('says only that shelves are loading while %s', (_case, booting, shelvesLoading) => {
  loading.value = shelvesLoading;
  const host = mountPanel(booting);

  expect(host.textContent).toBe('Loading shelves...');
  expect(host.querySelector('a')).toBeNull();
});

it('names the missing shelf once loading ends', async () => {
  loading.value = true;
  const host = mountPanel(false);

  loading.value = false;
  await nextTick();

  expect(host.querySelector('h2')?.textContent).toBe('No shelf selected');
  expect(host.querySelector('p')?.textContent).toBe('Configure at least one shelf to browse and read books.');
  expect(host.querySelector('a')?.getAttribute('href')).toBe('/settings');
});
