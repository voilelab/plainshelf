// @vitest-environment jsdom

import { createApp, defineComponent, h, nextTick, ref, type App, type Ref } from 'vue';
import {
  DropdownMenuContent, DropdownMenuItem, DropdownMenuPortal, DropdownMenuRoot, DropdownMenuTrigger
} from 'reka-ui';
import { afterEach, describe, expect, it, vi } from 'vitest';

import BaseDialog from '@/components/BaseDialog.vue';
import { handleBack, useBackHandler } from './useBackHandler';

let app: App | null = null;

async function mount(setup: () => () => unknown): Promise<void> {
  const host = document.createElement('div');
  document.body.append(host);
  app = createApp(defineComponent({ setup }));
  app.mount(host);
  await nextTick();
  await nextTick();
}

const dialog = (open: Ref<boolean>, title: string, props: Record<string, unknown> = {}) =>
  h(BaseDialog, { open: open.value, title, onClose: () => { open.value = false; }, ...props }, () => h('button', title));

afterEach(() => {
  app?.unmount();
  app = null;
  document.body.innerHTML = '';
});

describe('handleBack', () => {
  it('is not taken when nothing is open', () => {
    expect(handleBack()).toBe(false);
  });

  it('goes to what became active last, then to the one before', async () => {
    const drawerOpen = ref(false);
    const page = vi.fn();
    await mount(() => {
      useBackHandler(drawerOpen, () => { drawerOpen.value = false; });
      useBackHandler(true, page);
      return () => null;
    });

    drawerOpen.value = true;
    expect(handleBack()).toBe(true);
    expect(drawerOpen.value).toBe(false);
    expect(page).not.toHaveBeenCalled();

    expect(handleBack()).toBe(true);
    expect(page).toHaveBeenCalledOnce();
  });

  it('is released when the component goes away', async () => {
    await mount(() => {
      useBackHandler(true, vi.fn());
      return () => null;
    });
    app!.unmount();
    app = null;
    expect(handleBack()).toBe(false);
  });

  it('closes only the top dialog, before asking the page', async () => {
    const lower = ref(true);
    const upper = ref(false);
    const page = vi.fn();
    await mount(() => {
      useBackHandler(true, page);
      return () => [dialog(lower, 'lower'), dialog(upper, 'upper')];
    });
    upper.value = true;
    await nextTick();
    await nextTick();

    expect(handleBack()).toBe(true);
    expect([lower.value, upper.value]).toEqual([true, false]);
    await vi.waitFor(() => expect(document.querySelectorAll('[role="dialog"]')).toHaveLength(1));

    expect(handleBack()).toBe(true);
    expect(lower.value).toBe(false);
    expect(page).not.toHaveBeenCalled();
  });

  it('neither closes a busy dialog nor leaves the page', async () => {
    const open = ref(true);
    const page = vi.fn();
    await mount(() => {
      useBackHandler(true, page);
      return () => dialog(open, 'importing', { busy: true });
    });
    expect(handleBack()).toBe(true);
    expect(open.value).toBe(true);
    expect(page).not.toHaveBeenCalled();
  });

  it('closes an open menu without reaching document key handlers', async () => {
    const open = ref(true);
    const pageKeys = vi.fn();
    document.addEventListener('keydown', pageKeys);
    await mount(() => () => h(DropdownMenuRoot, { open: open.value, 'onUpdate:open': (value: boolean) => { open.value = value; } }, () => [
      h(DropdownMenuTrigger, () => 'more'),
      h(DropdownMenuPortal, () => h(DropdownMenuContent, () => h(DropdownMenuItem, () => 'item')))
    ]));
    await vi.waitFor(() => expect(document.querySelector('[role="menu"]')).not.toBeNull());

    expect(handleBack()).toBe(true);
    expect(open.value).toBe(false);
    expect(pageKeys).not.toHaveBeenCalled();
    document.removeEventListener('keydown', pageKeys);
  });
});
