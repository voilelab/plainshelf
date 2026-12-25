// @vitest-environment jsdom
import { createApp, defineComponent, h, nextTick, ref, type App, type Ref } from 'vue';
import {
  createMemoryHistory,
  createRouter,
  RouterView,
  type Router
} from 'vue-router';
import { afterEach, describe, expect, it, vi } from 'vitest';

const mobile = vi.hoisted(() => ({
  isMobileRuntime: vi.fn(() => false),
  addListener: vi.fn(),
  backHandler: null as null | (() => void),
  remove: vi.fn().mockResolvedValue(undefined)
}));

const desktop = vi.hoisted(() => ({ active: false }));

vi.mock('@wailsio/runtime', () => import('#testing/wailsRuntime'));

vi.mock('@/providers/runtime', () => ({
  isMobileRuntime: mobile.isMobileRuntime,
  isWailsRuntime: () => desktop.active,
  isDesktopHost: () => desktop.active,
  isReaderRuntime: () => false
}));

vi.mock('@capacitor/app', () => ({
  App: {
    addListener: mobile.addListener
  }
}));
import { bindWails, emitWails, unbindWails } from '#testing/wailsRuntime';
import {
  historyTraversalDirection,
  useUnsavedChangesGuard
} from './useUnsavedChangesGuard';

interface GuardControls {
  showDiscardConfirmation: Readonly<Ref<boolean>>;
  requestLeave: (action?: () => void | Promise<unknown>) => void;
  cancelLeave: () => void;
  confirmLeave: () => void;
}

let mounted: { app: App; host: HTMLElement } | null = null;

async function mountGuard(
  dirty: Ref<boolean>,
  goBack = vi.fn(),
  beforeCheck?: () => void,
  startPath = '/editor'
) {
  let controls: GuardControls | null = null;
  const Guarded = defineComponent({
    setup() {
      controls = useUnsavedChangesGuard(dirty, { goBack, beforeCheck });
      return () => h('main', 'editor');
    }
  });
  const Other = defineComponent({ setup: () => () => h('main', 'other') });
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/editor', component: Guarded },
      { path: '/books/:id', component: Guarded },
      { path: '/other', component: Other }
    ]
  });
  await router.push(startPath);

  const host = document.createElement('div');
  document.body.append(host);
  const app = createApp({ setup: () => () => h(RouterView) });
  app.use(router);
  app.mount(host);
  await router.isReady();
  mounted = { app, host };

  if (!controls) throw new Error('guard controls were not mounted');
  return { controls: controls as GuardControls, router, goBack };
}

afterEach(() => {
  mounted?.app.unmount();
  mounted?.host.remove();
  mounted = null;
  desktop.active = false;
  unbindWails();
  mobile.isMobileRuntime.mockReturnValue(false);
  mobile.addListener.mockReset();
  mobile.backHandler = null;
  mobile.remove.mockClear();
});

describe('history traversal direction', () => {
  it('recognises browser and mouse back without treating a normal route push as history', () => {
    expect(historyTraversalDirection('/books', '/books/1/sources', {
      current: '/books',
      forward: '/books/1/sources'
    })).toBe('back');
    expect(historyTraversalDirection('/books/1', '/books/1/sources', {
      current: '/books/1',
      back: '/books/1/sources'
    })).toBe('forward');
    expect(historyTraversalDirection('/books', '/books/1/sources', {
      current: '/books/1/sources',
      back: '/books'
    })).toBeNull();
  });
});

describe('unsaved changes guard', () => {
  it('leaves clean editors directly', async () => {
    const goBack = vi.fn();
    const { controls } = await mountGuard(ref(false), goBack);

    controls.requestLeave();

    expect(goBack).toHaveBeenCalledOnce();
    expect(controls.showDiscardConfirmation.value).toBe(false);
  });

  it('keeps the dirty editor intact on cancel and runs the pending action on confirm', async () => {
    const dirty = ref(true);
    const goBack = vi.fn();
    const { controls } = await mountGuard(dirty, goBack);

    controls.requestLeave();
    expect(controls.showDiscardConfirmation.value).toBe(true);
    expect(goBack).not.toHaveBeenCalled();

    controls.cancelLeave();
    expect(controls.showDiscardConfirmation.value).toBe(false);
    expect(dirty.value).toBe(true);

    controls.requestLeave();
    controls.confirmLeave();
    expect(goBack).toHaveBeenCalledOnce();
    expect(controls.showDiscardConfirmation.value).toBe(false);
  });

  it('flushes a buffered editor change before deciding whether to leave', async () => {
    const dirty = ref(false);
    const goBack = vi.fn();
    const flush = vi.fn(() => { dirty.value = true; });
    const { controls } = await mountGuard(dirty, goBack, flush);

    controls.requestLeave();

    expect(flush).toHaveBeenCalled();
    expect(goBack).not.toHaveBeenCalled();
    expect(controls.showDiscardConfirmation.value).toBe(true);
  });

  it('cancels a dirty route navigation, then replaces the editor entry after confirmation', async () => {
    const dirty = ref(true);
    const { controls, router } = await mountGuard(dirty);
    const replace = vi.spyOn(router, 'replace');

    await router.push('/other');
    await nextTick();
    expect(router.currentRoute.value.fullPath).toBe('/editor');
    expect(controls.showDiscardConfirmation.value).toBe(true);

    controls.confirmLeave();
    await vi.waitFor(() => expect(router.currentRoute.value.fullPath).toBe('/other'));
    expect(replace).toHaveBeenCalledWith({ path: '/other', query: {}, hash: '' });
  });

  it('uses safe back when a link targets the existing previous entry', async () => {
    const dirty = ref(true);
    const goBack = vi.fn();
    const { controls, router } = await mountGuard(dirty, goBack);
    window.history.replaceState(
      { current: '/editor', back: '/other', forward: null },
      '',
      '/editor'
    );

    await router.push('/other');
    expect(router.currentRoute.value.fullPath).toBe('/editor');

    controls.confirmLeave();
    expect(goBack).toHaveBeenCalledOnce();
  });

  it('guards a parameter-only move between two entries of the same route', async () => {
    const dirty = ref(true);
    const { controls, router } = await mountGuard(dirty, vi.fn(), undefined, '/books/1');
    const replace = vi.spyOn(router, 'replace');

    await router.push('/books/2');
    await nextTick();
    expect(router.currentRoute.value.fullPath).toBe('/books/1');
    expect(controls.showDiscardConfirmation.value).toBe(true);

    controls.confirmLeave();
    await vi.waitFor(() => expect(router.currentRoute.value.fullPath).toBe('/books/2'));
    expect(replace).toHaveBeenCalledWith({ path: '/books/2', query: {}, hash: '' });
  });

  it('requests the browser-native unload warning only while dirty', async () => {
    const dirty = ref(false);
    await mountGuard(dirty);

    const cleanEvent = new Event('beforeunload', { cancelable: true });
    window.dispatchEvent(cleanEvent);
    expect(cleanEvent.defaultPrevented).toBe(false);

    dirty.value = true;
    const dirtyEvent = new Event('beforeunload', { cancelable: true });
    window.dispatchEvent(dirtyEvent);
    expect(dirtyEvent.defaultPrevented).toBe(true);
  });

  it('routes Android system back through the same dirty confirmation', async () => {
    mobile.isMobileRuntime.mockReturnValue(true);
    mobile.addListener.mockImplementation(async (_event: string, handler: () => void) => {
      mobile.backHandler = handler;
      return { remove: mobile.remove };
    });
    const goBack = vi.fn();
    const { controls } = await mountGuard(ref(true), goBack);
    await vi.waitFor(() => expect(mobile.backHandler).not.toBeNull());

    mobile.backHandler?.();
    expect(controls.showDiscardConfirmation.value).toBe(true);
    expect(goBack).not.toHaveBeenCalled();

    controls.confirmLeave();
    expect(goBack).toHaveBeenCalledOnce();
  });
});

describe('closing the desktop window', () => {
  function bindDesktop() {
    desktop.active = true;
    const bindings = {
      SetUnsavedChanges: vi.fn(async (_unsaved: boolean) => undefined),
      AcknowledgeCloseRequest: vi.fn(async () => undefined),
      DiscardAndClose: vi.fn(async () => undefined)
    };
    bindWails({ DesktopApp: bindings });
    return bindings;
  }

  async function requestClose(bindings: ReturnType<typeof bindDesktop>): Promise<void> {
    await vi.waitFor(() => {
      emitWails('close-requested', null);
      expect(bindings.AcknowledgeCloseRequest).toHaveBeenCalled();
    });
  }

  it('reports each change of the dirty state in order and clears it on unmount', async () => {
    const bindings = bindDesktop();
    const dirty = ref(false);
    const { router } = await mountGuard(dirty);

    dirty.value = true;
    dirty.value = false;
    dirty.value = true;
    await vi.waitFor(() =>
      expect(bindings.SetUnsavedChanges.mock.calls).toEqual([[false], [true], [false], [true]])
    );

    dirty.value = false;
    await router.push('/other');
    await vi.waitFor(() => expect(bindings.SetUnsavedChanges).toHaveBeenCalledTimes(6));
    expect(bindings.SetUnsavedChanges).toHaveBeenLastCalledWith(false);
  });

  it('asks before closing and keeps the editor when the user stays', async () => {
    const bindings = bindDesktop();
    const dirty = ref(true);
    const { controls } = await mountGuard(dirty);

    await requestClose(bindings);
    expect(controls.showDiscardConfirmation.value).toBe(true);

    controls.cancelLeave();
    expect(dirty.value).toBe(true);
    expect(bindings.DiscardAndClose).not.toHaveBeenCalled();
  });

  it('closes the app after the user discards the changes', async () => {
    const bindings = bindDesktop();
    const { controls } = await mountGuard(ref(true));

    await requestClose(bindings);
    controls.confirmLeave();

    await vi.waitFor(() => expect(bindings.DiscardAndClose).toHaveBeenCalledOnce());
  });

  it('closes without asking when the changes were saved in the meantime', async () => {
    const bindings = bindDesktop();
    const { controls } = await mountGuard(ref(false));

    await requestClose(bindings);

    expect(controls.showDiscardConfirmation.value).toBe(false);
    await vi.waitFor(() => expect(bindings.DiscardAndClose).toHaveBeenCalled());
  });
});
