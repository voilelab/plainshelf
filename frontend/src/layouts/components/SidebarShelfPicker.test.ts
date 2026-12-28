// @vitest-environment jsdom
import { computed, defineComponent, nextTick, ref } from 'vue';
import { createMemoryHistory, createRouter } from 'vue-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { mount } from '#testing/mount';
import type { ShelfPicker } from '@/types/shelfPicker';

const captured = vi.hoisted(() => ({ choose: null as null | ((value: unknown) => void) }));

vi.mock('reka-ui', async () => {
  const { defineComponent: define, h } = await import('vue');
  const passthrough = define({ setup: (_props, { slots }) => () => h('div', slots.default?.()) });
  return {
    SelectRoot: define({
      emits: ['update:modelValue'],
      setup(_props, { slots, emit }) {
        captured.choose = (value) => emit('update:modelValue', value);
        return () => h('div', slots.default?.());
      }
    }),
    SelectContent: passthrough,
    SelectItem: passthrough,
    SelectItemText: passthrough,
    SelectPortal: passthrough,
    SelectTrigger: passthrough,
    SelectValue: passthrough,
    SelectViewport: passthrough
  };
});

const { setLocale } = await import('@/i18n');
const { default: SidebarShelfPicker } = await import('./SidebarShelfPicker.vue');

function fakePicker(overrides: Partial<ShelfPicker> = {}): ShelfPicker {
  return {
    items: computed(() => [
      { id: 'main', name: 'Main', typeLabel: '' },
      { id: 'cloud', name: 'Cloud', typeLabel: 'pCloud' }
    ]),
    value: computed(() => 'main'),
    disabled: computed(() => false),
    loading: ref(false),
    error: computed(() => ''),
    placeholder: computed(() => ''),
    manageTo: null,
    select: vi.fn(async () => {}),
    ...overrides
  };
}

async function render(picker: ShelfPicker): Promise<HTMLElement> {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [{ path: '/:rest(.*)*', component: defineComponent({ render: () => null }) }]
  });
  await router.push('/books?mobile-shell-preview=1');
  return mount(SidebarShelfPicker, { props: { picker }, plugins: [router] }).host;
}

beforeEach(() => setLocale('en'));

describe('SidebarShelfPicker', () => {
  it('selects only a different, non-empty shelf', async () => {
    const picker = fakePicker();
    await render(picker);

    for (const value of ['main', '  ', null, 7]) {
      captured.choose?.(value);
    }
    expect(picker.select).not.toHaveBeenCalled();

    captured.choose?.('cloud');
    expect(picker.select).toHaveBeenCalledWith('cloud');
  });

  it('labels the source type only where a shelf has one', async () => {
    const host = await render(fakePicker());

    expect([...host.querySelectorAll('.sidebar-shelf-type')].map((el) => el.textContent)).toEqual(['pCloud']);
  });

  it('tells a remote shelf from a local one of the same name', async () => {
    const items = computed(() => [
      { id: 'local', name: 'Default Shelf', typeLabel: '' },
      { id: 'remote', name: 'Default Shelf', typeLabel: '', originLabel: 'Remote · 192.168.1.5:20001' }
    ]);
    const value = ref('local');
    const host = await render(fakePicker({ items, value: computed(() => value.value) }));
    const itemOrigins = () =>
      [...host.querySelectorAll('.reka-menu-item')].map(
        (el) => el.querySelector('.sidebar-shelf-origin')?.textContent?.trim()
      );
    const triggerOrigin = () =>
      host.querySelector('.sidebar-shelf-select .sidebar-shelf-origin')?.textContent?.trim();

    expect(itemOrigins()).toEqual([undefined, 'Remote · 192.168.1.5:20001']);
    expect(triggerOrigin()).toBeUndefined();

    value.value = 'remote';
    await nextTick();
    expect(triggerOrigin()).toBe('Remote · 192.168.1.5:20001');
  });

  it('keeps the current query on the manage link', async () => {
    const host = await render(fakePicker({ manageTo: { path: '/settings', query: { tab: 'shelves' } } }));

    expect(host.querySelector('.sidebar-shelf-manage')?.getAttribute('href')).toBe(
      '/settings?mobile-shell-preview=1&tab=shelves'
    );
  });

  it('reports a shelf list that failed to load', async () => {
    const host = await render(fakePicker({ error: computed(() => 'Offline') }));

    expect(host.querySelector('[role="alert"]')?.textContent).toBe('Offline');
    expect(host.querySelector('.sidebar-shelf-manage')).toBeNull();
  });
});
