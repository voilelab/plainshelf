// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { computed, createApp, defineComponent, h, nextTick, ref, type App, type PropType } from 'vue';
import type { SourceMeta } from '@/types/source';

const access = vi.hoisted(() => ({ writes: true }));
const platform = vi.hoisted(() => ({ browserStorage: false }));
const session = vi.hoisted(() => ({ current: null as Record<string, unknown> | null }));
const downloadSource = vi.hoisted(() => vi.fn());

const passThrough = defineComponent({ setup: (_, { slots }) => () => h('div', slots.default?.()) });
const empty = defineComponent({ render: () => null });

vi.mock('vue-router', () => ({ useRoute: () => ({ params: { bookId: 'b1' } }) }));
vi.mock('reka-ui', () => ({ SplitterGroup: passThrough, SplitterPanel: passThrough, SplitterResizeHandle: empty }));
vi.mock('@/composables/useWriteAccess', async () => {
  const { ref: vueRef } = await import('vue');
  return { useWriteAccess: () => ({ writesEnabled: vueRef(access.writes) }) };
});
vi.mock('@/composables/useBookActions', async () => {
  const { ref: vueRef } = await import('vue');
  return { useBookActions: () => ({ downloading: vueRef(false), actionError: vueRef(''), downloadSource }) };
});
vi.mock('@/providers/platformCapabilities', () => ({
  getPlatformCapabilities: () => ({ shelves: { browserStorage: platform.browserStorage } })
}));
vi.mock('@/composables/useSafeBackNavigation', () => ({ useSafeBackNavigation: () => ({ goBack: vi.fn() }) }));
vi.mock('@/composables/useDocumentTitle', () => ({ useDocumentTitle: () => undefined }));
vi.mock('@/composables/useUnsavedChangesGuard', async () => {
  const { ref: vueRef } = await import('vue');
  return {
    useUnsavedChangesGuard: () => ({
      showDiscardConfirmation: vueRef(false),
      requestLeave: vi.fn(),
      cancelLeave: vi.fn(),
      confirmLeave: vi.fn()
    })
  };
});
vi.mock('@/components/ConfirmModal.vue', async () => {
  const { defineComponent: define, h: render } = await import('vue');
  return {
    default: define({
      props: { open: Boolean },
      setup: (props, { slots }) => () => (props.open ? render('div', { class: 'confirm-modal' }, slots.default?.()) : null)
    })
  };
});
vi.mock('@/features/sources/components/SourceList.vue', async () => {
  const { defineComponent: define, h: render } = await import('vue');
  return {
    default: define({
      props: { sources: { type: Array as PropType<SourceMeta[]>, default: () => [] } },
      emits: ['delete'],
      setup: (props, { emit }) => () =>
        render('div', props.sources.map((source) =>
          render('button', { 'data-delete': source.id, onClick: () => emit('delete', source.id) }, source.id)
        ))
    })
  };
});
for (const path of [
  '@/features/sources/components/SourceEditor.vue',
  '@/features/sources/components/PageListEditor.vue',
  '@/features/sources/components/ChapterOutline.vue',
  '@/features/sources/components/SourceConversionModal.vue',
  '@/features/sources/components/ExternalImagesModal.vue'
]) {
  vi.doMock(path, () => ({ default: empty }));
}
vi.mock('@/features/sources/composables/useSourceEditorSession', () => ({
  useSourceEditorSession: () => session.current
}));

const { setLocale } = await import('@/i18n');
const { default: EditBookSourcesPage } = await import('./EditBookSourcesPage.vue');

const sources = ref<SourceMeta[]>([]);
const activeSourceId = ref('');
const content = ref('');
const dirty = ref(false);
const deriveFromOriginal = vi.fn(async () => true);

function useFakeSession(): Record<string, unknown> {
  const activeSourceMeta = computed(() => sources.value.find((source) => source.id === activeSourceId.value) ?? null);
  return {
    book: ref({ id: 'b1', title: 'Novel', current_source: 'conv' }),
    sources,
    activeSourceId,
    content,
    savedContent: content,
    reloadAfterImages: vi.fn(),
    initialLoading: ref(false),
    listLoading: ref(false),
    contentLoading: ref(false),
    saving: ref(false),
    creating: ref(false),
    deleting: ref(false),
    settingCurrent: ref(false),
    loadError: ref(''),
    editorError: ref(''),
    saveSuccess: ref(''),
    deleteError: ref(''),
    conversionError: ref(''),
    deriveError: ref(''),
    deriveFromOriginal,
    activeSourceMeta,
    activeFormat: computed(() => (activeSourceMeta.value?.format === 'md' ? 'md' : 'txt')),
    isDirty: dirty,
    disableSave: ref(true),
    fetchInitial: vi.fn(),
    loadSource: vi.fn(),
    reloadSourceMeta: vi.fn(),
    save: vi.fn(),
    setCurrentSource: vi.fn(),
    createSource: vi.fn(),
    createDerivedSource: vi.fn(),
    deleteSource: vi.fn(async () => true)
  };
}

let app: App | null = null;

async function mount(): Promise<HTMLElement> {
  session.current = useFakeSession();
  const host = document.createElement('div');
  document.body.append(host);
  app = createApp({ setup: () => () => h(EditBookSourcesPage) });
  app.mount(host);
  await nextTick();
  return host;
}

function source(id: string, format: string): SourceMeta {
  return { id, format, created_at: '', comment: '', md5_hash: '' };
}

beforeEach(() => {
  setLocale('en');
  sources.value = [source('orig', 'epub'), source('conv', 'md')];
  activeSourceId.value = 'orig';
  content.value = '';
  dirty.value = false;
  access.writes = true;
  platform.browserStorage = false;
  deriveFromOriginal.mockClear();
});

afterEach(() => {
  app?.unmount();
  app = null;
  document.body.innerHTML = '';
});

describe('EditBookSourcesPage originals', () => {
  it.each(['txt', 'images', 'epub'])('downloads the selected %s source', async (format) => {
    sources.value = [source('picked', format)];
    activeSourceId.value = 'picked';
    const host = await mount();
    host.querySelector<HTMLButtonElement>('[data-testid="source-download"]')!.click();
    expect(downloadSource).toHaveBeenCalledWith('b1', 'picked');
  });

  it.each([['md', false], ['epub', true]])('beside a %s source, offers to make a file current: %s', async (other, offered) => {
    sources.value = [source('any', 'file'), source('conv', other)];
    activeSourceId.value = 'any';
    const host = await mount();
    const notice = host.querySelector('[data-testid="file-source-notice"]');
    expect(notice).not.toBeNull();
    expect(notice?.querySelector('button') !== null).toBe(offered);
  });

  it('warns that deleting the original ends conversions from it', async () => {
    const host = await mount();
    host.querySelector<HTMLButtonElement>('[data-delete="orig"]')?.click();
    await nextTick();
    expect(document.body.querySelector('[data-testid="delete-archive-warning"]')?.textContent)
      .toContain('can no longer be converted');
  });

  it('gives no such warning for a converted source', async () => {
    const host = await mount();
    host.querySelector<HTMLButtonElement>('[data-delete="conv"]')?.click();
    await nextTick();
    expect(document.body.querySelector('.confirm-modal')).not.toBeNull();
    expect(document.body.querySelector('[data-testid="delete-archive-warning"]')).toBeNull();
  });

  it('converts an EPUB original with the chosen layout', async () => {
    const host = await mount();
    const select = host.querySelector<HTMLSelectElement>('[data-testid="archive-derive"] select');
    if (!select) throw new Error('the layout choice is missing');
    select.value = 'plain';
    select.dispatchEvent(new Event('change'));
    host.querySelector<HTMLFormElement>('[data-testid="archive-derive"]')?.requestSubmit();
    await nextTick();
    expect(deriveFromOriginal).toHaveBeenCalledWith('orig', {
      strategy: { preset: 'plain', include_description: true },
      setCurrent: true
    });
  });

  it.each([['Novel.FB2.zip', true], ['Novel.mobi', false]])('for a kept %s, offers a conversion: %s', async (name, offered) => {
    sources.value = [source('orig', 'file')];
    content.value = `${name}\n`;
    const host = await mount();
    const form = host.querySelector<HTMLFormElement>('[data-testid="archive-derive"]');
    expect(form !== null).toBe(offered);
    expect([...(form?.querySelectorAll('option') ?? [])].map((option) => option.value)).toEqual(offered ? ['markdown', 'plain'] : []);
    form?.requestSubmit();
    await nextTick();
    if (offered) {
      expect(deriveFromOriginal).toHaveBeenCalledWith('orig', {
        strategy: { preset: 'markdown', include_description: true },
        setCurrent: true
      });
    }
  });

  it('splits a CBZ original without a layout choice', async () => {
    sources.value = [source('orig', 'cbz'), source('conv', 'images')];
    const host = await mount();
    expect(host.querySelector('[data-testid="archive-derive"] select')).toBeNull();
    host.querySelector<HTMLFormElement>('[data-testid="archive-derive"]')?.requestSubmit();
    await nextTick();
    expect(deriveFromOriginal).toHaveBeenCalledWith('orig', { setCurrent: true });
  });
});

describe('EditBookSourcesPage chapter conversion', () => {
  function regexButton(host: HTMLElement): HTMLButtonElement | undefined {
    return [...host.querySelectorAll<HTMLButtonElement>('.source-format-actions button')]
      .find((button) => button.textContent?.includes('Regex'));
  }

  it('keeps Regex → MD open for a custom pattern when the default finds no chapters', async () => {
    sources.value = [source('plain', 'txt')];
    activeSourceId.value = 'plain';
    content.value = 'one\ntwo\n';
    const host = await mount();
    expect(regexButton(host)?.disabled).toBe(false);
    expect(host.querySelector('[data-testid="no-chapters-hint"]')).not.toBeNull();
  });

  it('drops the hint once the default pattern finds chapters', async () => {
    sources.value = [source('plain', 'txt')];
    activeSourceId.value = 'plain';
    content.value = 'Chapter 1\nbody\nChapter 2\nbody\n';
    const host = await mount();
    expect(regexButton(host)?.disabled).toBe(false);
    expect(host.querySelector('[data-testid="no-chapters-hint"]')).toBeNull();
  });
});

describe('EditBookSourcesPage editor toolbar', () => {
  function findToggle(host: HTMLElement): HTMLButtonElement | null {
    return host.querySelector<HTMLButtonElement>('.source-editor-toolbar .find-toggle');
  }

  it('keeps format actions, current state and the find toggle on one row', async () => {
    sources.value = [source('plain', 'txt')];
    activeSourceId.value = 'plain';
    const host = await mount();
    const toolbar = host.querySelector('.source-editor-toolbar');
    expect(toolbar?.querySelector('.source-format-actions')).not.toBeNull();
    expect(toolbar?.textContent).toContain('Set as current');
    expect(findToggle(host)).not.toBeNull();
  });

  it('toggles the find bar from the toolbar', async () => {
    sources.value = [source('plain', 'txt')];
    activeSourceId.value = 'plain';
    const host = await mount();
    const toggle = findToggle(host);
    expect(toggle?.getAttribute('aria-expanded')).toBe('false');
    toggle?.click();
    await nextTick();
    expect(toggle?.getAttribute('aria-expanded')).toBe('true');
  });
});

describe('EditBookSourcesPage external images', () => {
  const button = (host: HTMLElement) => host.querySelector<HTMLButtonElement>('[data-testid="external-images"]');

  beforeEach(() => {
    activeSourceId.value = 'conv';
    content.value = '![a](https://a.test/a.png)\n\n![b](https://b.test/b.png)\n\n![a](https://a.test/a.png)';
  });

  it('counts the distinct images of a Markdown source', async () => {
    const host = await mount();
    expect(button(host)?.textContent?.trim()).toBe('External images 2');
    expect(button(host)?.disabled).toBe(false);
  });

  it('waits for unsaved changes to be saved', async () => {
    dirty.value = true;
    expect(button(await mount())?.disabled).toBe(true);
  });

  it.each([
    ['there is none', () => { content.value = '![a](assets/a.png)'; }],
    ['the source is plain text', () => { sources.value = [source('conv', 'txt')]; }],
    ['the shelf is read-only', () => { access.writes = false; }],
    ['the browser demo has no server to download with', () => { platform.browserStorage = true; }]
  ])('hides the button when %s', async (_name, arrange) => {
    arrange();
    expect(button(await mount())).toBeNull();
  });
});
