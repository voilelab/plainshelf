// @vitest-environment jsdom
import { defineComponent, nextTick } from 'vue';
import { createMemoryHistory, createRouter } from 'vue-router';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { mount } from '#testing/mount';
import { useShelvesStore } from '@/composables/useShelvesStore';
import { setLocale } from '@/i18n';
import ShelfUnavailablePanel from './ShelfUnavailablePanel.vue';

const { loading } = useShelvesStore();

beforeEach(() => setLocale('en'));

afterEach(() => {
  loading.value = false;
});

it('says shelves are loading before calling them missing', async () => {
  loading.value = true;
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [{ path: '/:rest(.*)*', component: defineComponent({ render: () => null }) }]
  });
  const { host } = mount(ShelfUnavailablePanel, { plugins: [router] });
  expect(host.querySelector('p')?.textContent).toBe('Loading shelves...');

  loading.value = false;
  await nextTick();

  expect(host.querySelector('p')?.textContent).toBe('Configure at least one shelf to browse and read books.');
  expect(host.querySelector('a')?.getAttribute('href')).toBe('/settings');
});
