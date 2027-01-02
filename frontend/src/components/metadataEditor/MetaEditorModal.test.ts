// @vitest-environment jsdom
import { createApp, defineComponent, h, nextTick, reactive, type App } from 'vue';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Book, BookUpdateRequest } from '@/types/book';
import { ApiError } from '@/api/client';

const providerMocks = vi.hoisted(() => ({
  getBook: vi.fn(),
  updateBook: vi.fn(),
  readChanges: vi.fn()
}));

vi.mock('@/providers', () => ({
  getBookshelfProvider: () => ({ getBook: providerMocks.getBook }),
  bookshelfWriter: () => ({ updateBook: providerMocks.updateBook })
}));

vi.mock('@/components/BaseDialog.vue', async () => {
  const { defineComponent, h } = await import('vue');
  return {
    default: defineComponent({
      name: 'BaseDialogStub',
      props: {
        open: Boolean,
        title: String,
        busy: Boolean,
        describedBy: String
      },
      emits: ['close'],
      setup(props, { emit, slots }) {
        return () => props.open
          ? h('div', {
              class: 'base-dialog-stub',
              'data-busy': String(props.busy),
              'data-described-by': props.describedBy
            }, [
              h('button', { class: 'base-dialog-escape', onClick: () => emit('close') }, 'escape'),
              h('button', { class: 'base-dialog-backdrop', onClick: () => emit('close') }, 'backdrop'),
              slots.default?.()
            ])
          : null;
      }
    })
  };
});

vi.mock('@/components/ConfirmModal.vue', async () => {
  const { defineComponent, h } = await import('vue');
  return {
    default: defineComponent({
      name: 'ConfirmModalStub',
      props: { open: Boolean },
      emits: ['cancel', 'confirm'],
      setup(props, { emit, slots }) {
        return () => props.open
          ? h('div', { class: 'discard-confirmation' }, [
              slots.default?.(),
              h('button', { class: 'confirm-keep', onClick: () => emit('cancel') }, 'keep'),
              h('button', { class: 'confirm-discard', onClick: () => emit('confirm') }, 'discard')
            ])
          : null;
      }
    })
  };
});

vi.mock('./EditBook.vue', async () => {
  const { defineComponent, h } = await import('vue');
  return {
    default: defineComponent({
      name: 'EditBookStub',
      props: {
        book: { type: Object, required: true },
        saving: Boolean,
        error: String,
        formId: String
      },
      emits: ['submit', 'dirty-change'],
      setup(props, { emit, expose }) {
        expose({ readChanges: providerMocks.readChanges });
        const payload: BookUpdateRequest = { title: 'Updated title', nsfw: true };
        return () => h('div', {
          class: 'edit-book-stub',
          'data-title': (props.book as Book).title,
          'data-saving': String(props.saving),
          'data-error': props.error ?? '',
          'data-form-id': props.formId
        }, [
          h('button', { class: 'make-dirty', onClick: () => emit('dirty-change', true) }, 'dirty'),
          h('button', { class: 'restore-draft', onClick: () => emit('dirty-change', false) }, 'restore'),
          h('button', { class: 'edit-submit', onClick: () => emit('submit', payload) }, 'submit')
        ]);
      }
    })
  };
});

import MetaEditorModal from './MetaEditorModal.vue';

interface ModalProps {
  open: boolean;
  bookId: string | null;
}

interface MountedModal {
  app: App;
  host: HTMLElement;
  props: ModalProps;
  closed: number[];
  submitted: BookUpdateRequest[];
  saved: Book[];
  dirtyChanges: boolean[];
}

const mounted: MountedModal[] = [];

function book(id: string, title = `Book ${id}`): Book {
  return { id, title, authors: [], tags: [], folders: [] };
}

function mountModal(initial: Partial<ModalProps> = {}): MountedModal {
  const host = document.createElement('div');
  document.body.append(host);
  const props = reactive<ModalProps>({ open: true, bookId: 'book-1', ...initial });
  const closed: number[] = [];
  const submitted: BookUpdateRequest[] = [];
  const saved: Book[] = [];
  const dirtyChanges: boolean[] = [];

  const app = createApp(defineComponent({
    setup: () => () => h(MetaEditorModal, {
      open: props.open,
      bookId: props.bookId,
      onClose: () => closed.push(1),
      onSubmit: (payload: BookUpdateRequest) => submitted.push(payload),
      onSaved: (value: Book) => saved.push(value),
      onDirtyChange: (value: boolean) => dirtyChanges.push(value)
    })
  }));
  app.mount(host);

  const entry = { app, host, props, closed, submitted, saved, dirtyChanges };
  mounted.push(entry);
  return entry;
}

async function flushAsync(): Promise<void> {
  await Promise.resolve();
  await Promise.resolve();
  await nextTick();
}

function click(host: HTMLElement, selector: string): void {
  const element = host.querySelector<HTMLButtonElement>(selector);
  if (!element) throw new Error(`Missing ${selector}`);
  element.click();
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason: unknown) => void;
  const promise = new Promise<T>((resolvePromise, rejectPromise) => {
    resolve = resolvePromise;
    reject = rejectPromise;
  });
  return { promise, resolve, reject };
}

beforeEach(() => {
  providerMocks.getBook.mockReset();
  providerMocks.updateBook.mockReset();
  providerMocks.readChanges.mockReset();
});

afterEach(() => {
  for (const entry of mounted.splice(0)) {
    entry.app.unmount();
    entry.host.remove();
  }
});

describe('MetaEditorModal loading lifecycle', () => {
  it('fetches the latest metadata every time it opens', async () => {
    providerMocks.getBook
      .mockResolvedValueOnce(book('book-1', 'First read'))
      .mockResolvedValueOnce(book('book-1', 'Changed on disk'));
    const { host, props } = mountModal();

    await flushAsync();
    expect(providerMocks.getBook).toHaveBeenCalledTimes(1);
    expect(host.querySelector('.edit-book-stub')?.getAttribute('data-title')).toBe('First read');

    props.open = false;
    await nextTick();
    props.open = true;
    await flushAsync();

    expect(providerMocks.getBook).toHaveBeenCalledTimes(2);
    expect(host.querySelector('.edit-book-stub')?.getAttribute('data-title')).toBe('Changed on disk');
  });

  it('does not let a stale request replace the newly selected book', async () => {
    const stale = deferred<Book>();
    providerMocks.getBook
      .mockReturnValueOnce(stale.promise)
      .mockResolvedValueOnce(book('book-2', 'Current book'));
    const { host, props } = mountModal();

    props.bookId = 'book-2';
    await flushAsync();
    stale.resolve(book('book-1', 'Stale book'));
    await flushAsync();

    expect(host.querySelector('.edit-book-stub')?.getAttribute('data-title')).toBe('Current book');
  });

  it('shows load errors and retries without closing the modal', async () => {
    providerMocks.getBook
      .mockRejectedValueOnce(new Error('disk read failed'))
      .mockResolvedValueOnce(book('book-1'));
    const { host } = mountModal();

    await flushAsync();
    expect(host.querySelector('[role="alert"]')?.textContent).toContain('disk read failed');

    click(host, '.metadata-editor-load-error .button');
    await flushAsync();
    expect(providerMocks.getBook).toHaveBeenCalledTimes(2);
    expect(host.querySelector('.edit-book-stub')).not.toBeNull();
  });
});

describe('MetaEditorModal closing lifecycle', () => {
  it('reports dirty state to the host page and clears it after discarding', async () => {
    providerMocks.getBook.mockResolvedValue(book('book-1'));
    const { host, dirtyChanges } = mountModal();
    await flushAsync();

    click(host, '.make-dirty');
    expect(dirtyChanges.at(-1)).toBe(true);

    click(host, '.dialog-frame-close');
    await nextTick();
    click(host, '.confirm-discard');
    expect(dirtyChanges.at(-1)).toBe(false);
  });

  it('closes immediately when clean from the close button', async () => {
    providerMocks.getBook.mockResolvedValue(book('book-1'));
    const { host, closed } = mountModal();
    await flushAsync();

    click(host, '.dialog-frame-close');
    expect(closed).toHaveLength(1);
  });

  it('protects dirty drafts for cancel, Escape, and backdrop dismissal', async () => {
    providerMocks.getBook.mockResolvedValue(book('book-1'));
    const { host, closed } = mountModal();
    await flushAsync();
    click(host, '.make-dirty');

    for (const selector of ['.dialog-frame-footer .button:not(.primary)', '.base-dialog-escape', '.base-dialog-backdrop']) {
      click(host, selector);
      await nextTick();
      expect(host.querySelector('.discard-confirmation')).not.toBeNull();
      expect(closed).toHaveLength(0);
      click(host, '.confirm-keep');
      await nextTick();
    }

    click(host, '.base-dialog-backdrop');
    await nextTick();
    click(host, '.confirm-discard');
    expect(closed).toHaveLength(1);
  });
});

describe('MetaEditorModal saving lifecycle', () => {
  it('blocks duplicate submit and every close path while saving, then preserves a failed draft', async () => {
    const update = deferred<Book>();
    providerMocks.getBook.mockResolvedValue(book('book-1'));
    providerMocks.updateBook.mockReturnValue(update.promise);
    const { host, closed } = mountModal();
    await flushAsync();
    click(host, '.make-dirty');

    click(host, '.edit-submit');
    click(host, '.edit-submit');
    await nextTick();
    expect(providerMocks.updateBook).toHaveBeenCalledTimes(1);
    expect(host.querySelector('.base-dialog-stub')?.getAttribute('data-busy')).toBe('true');
    expect(host.querySelector<HTMLButtonElement>('.dialog-frame-close')?.disabled).toBe(true);
    const save = host.querySelector<HTMLButtonElement>('.dialog-frame-footer .primary');
    expect(save?.getAttribute('form')).toBe(host.querySelector('.edit-book-stub')?.getAttribute('data-form-id'));
    expect(save?.disabled).toBe(true);

    click(host, '.base-dialog-escape');
    click(host, '.base-dialog-backdrop');
    expect(closed).toHaveLength(0);
    expect(host.querySelector('.discard-confirmation')).toBeNull();

    update.reject(new Error('write failed'));
    await flushAsync();
    expect(host.querySelector('.edit-book-stub')?.getAttribute('data-error')).toBe('write failed');

    click(host, '.base-dialog-escape');
    await nextTick();
    expect(host.querySelector('.discard-confirmation')).not.toBeNull();
  });

  it('emits the payload and updated book, then closes after a successful save', async () => {
    const updated = book('book-1', 'Updated title');
    providerMocks.getBook.mockResolvedValue(book('book-1'));
    providerMocks.updateBook.mockResolvedValue(updated);
    const { host, submitted, saved, closed } = mountModal();
    await flushAsync();

    click(host, '.edit-submit');
    await flushAsync();

    expect(providerMocks.updateBook).toHaveBeenCalledWith('book-1', { title: 'Updated title', nsfw: true });
    expect(submitted).toEqual([{ title: 'Updated title', nsfw: true }]);
    expect(saved).toEqual([updated]);
    expect(closed).toHaveLength(1);
  });
});

describe('MetaEditorModal concurrent edits', () => {
  it('sends the revision it read so the server can reject a stale save', async () => {
    providerMocks.getBook.mockResolvedValue({ ...book('book-1'), revision: 'rev-1' });
    providerMocks.updateBook.mockResolvedValue(book('book-1', 'Updated title'));
    const { host, submitted } = mountModal();
    await flushAsync();

    click(host, '.edit-submit');
    await flushAsync();

    expect(providerMocks.updateBook).toHaveBeenCalledWith('book-1', { title: 'Updated title', nsfw: true, revision: 'rev-1' });
    expect(submitted).toEqual([{ title: 'Updated title', nsfw: true }]);
  });

  it('keeps the draft on a 409 and reloads only when asked', async () => {
    providerMocks.getBook
      .mockResolvedValueOnce({ ...book('book-1', 'Opened'), revision: 'rev-1' })
      .mockResolvedValueOnce({ ...book('book-1', 'Changed elsewhere'), revision: 'rev-2' });
    providerMocks.updateBook.mockRejectedValue(
      new ApiError('the book changed', { status: 409, code: 'BOOK_META_CONFLICT' })
    );
    const { host, closed, saved } = mountModal();
    await flushAsync();
    const draft = host.querySelector('.edit-book-stub');
    click(host, '.make-dirty');

    click(host, '.edit-submit');
    await flushAsync();

    expect(closed).toHaveLength(0);
    expect(saved).toHaveLength(0);
    expect(host.querySelector('.metadata-editor-conflict')?.textContent).toContain('changed somewhere else');
    expect(host.querySelector('.edit-book-stub')).toBe(draft);
    expect(draft?.getAttribute('data-error')).toBe('');
    expect(providerMocks.getBook).toHaveBeenCalledTimes(1);

    click(host, '.metadata-editor-reload');
    await flushAsync();

    expect(providerMocks.getBook).toHaveBeenCalledTimes(2);
    expect(host.querySelector('.metadata-editor-conflict')).toBeNull();
    expect(host.querySelector('.edit-book-stub')?.getAttribute('data-title')).toBe('Changed elsewhere');
  });
});

describe('MetaEditorModal keeping edits after a conflict', () => {
  const opened: Book = { ...book('book-1', 'Opened'), authors: ['Old'], revision: 'rev-1' };
  const stale = () => new ApiError('the book changed', { status: 409, code: 'BOOK_META_CONFLICT' });

  async function conflictWith(latest: Book, changes: BookUpdateRequest | null): Promise<MountedModal> {
    providerMocks.getBook.mockResolvedValueOnce(opened).mockResolvedValueOnce(latest);
    providerMocks.updateBook.mockRejectedValueOnce(stale());
    providerMocks.readChanges.mockReturnValue(changes);
    const modal = mountModal();
    await flushAsync();
    click(modal.host, '.edit-submit');
    await flushAsync();
    providerMocks.updateBook.mockClear();
    return modal;
  }

  async function keep(host: HTMLElement): Promise<void> {
    click(host, '.metadata-editor-keep');
    await flushAsync();
    await flushAsync();
  }

  function listedFields(host: HTMLElement): (string | null)[] {
    return Array.from(host.querySelectorAll('.metadata-overwrite-field'))
      .map((row) => row.getAttribute('data-field'));
  }

  it('resends only the changed field when the other side changed another one', async () => {
    const latest = { ...opened, authors: ['From C'], revision: 'rev-2' };
    const merged = { ...latest, title: 'From A', revision: 'rev-3' };
    const { host, saved, closed } = await conflictWith(latest, { title: 'From A' });
    providerMocks.updateBook.mockResolvedValueOnce(merged);

    await keep(host);

    expect(listedFields(host)).toEqual([]);
    expect(providerMocks.updateBook.mock.calls).toEqual([['book-1', { title: 'From A', revision: 'rev-2' }]]);
    expect(saved).toEqual([merged]);
    expect(closed).toHaveLength(1);
  });

  it('asks before replacing a field both sides changed', async () => {
    const latest = { ...opened, title: 'From C', authors: ['From C'], revision: 'rev-2' };
    const { host, closed } = await conflictWith(latest, { title: 'From A', star: 4 });

    await keep(host);

    expect(providerMocks.updateBook).not.toHaveBeenCalled();
    expect(listedFields(host)).toEqual(['title']);
    expect(host.querySelector('.metadata-overwrite-theirs')?.textContent).toContain('From C');
    expect(host.querySelector('.metadata-overwrite-mine')?.textContent).toContain('From A');

    providerMocks.updateBook.mockResolvedValueOnce({ ...latest, title: 'From A' });
    click(host, '.confirm-discard');
    await flushAsync();

    expect(providerMocks.updateBook.mock.calls).toEqual([
      ['book-1', { title: 'From A', star: 4, revision: 'rev-2' }]
    ]);
    expect(closed).toHaveLength(1);
  });

  it('sends nothing when the replacement is declined', async () => {
    const { host, closed } = await conflictWith({ ...opened, title: 'From C', revision: 'rev-2' }, { title: 'From A' });

    await keep(host);
    click(host, '.confirm-keep');
    await flushAsync();

    expect(providerMocks.updateBook).not.toHaveBeenCalled();
    expect(host.querySelector('.metadata-editor-conflict')).not.toBeNull();
    expect(closed).toHaveLength(0);
  });

  it('does not ask when both sides saved the same value', async () => {
    const latest = { ...opened, title: 'Same', revision: 'rev-2' };
    const { host } = await conflictWith(latest, { title: 'Same' });
    providerMocks.updateBook.mockResolvedValueOnce(latest);

    await keep(host);

    expect(listedFields(host)).toEqual([]);
    expect(providerMocks.updateBook).toHaveBeenCalledTimes(1);
  });

  it('returns to the same prompt on another 409 without looping', async () => {
    const { host, closed } = await conflictWith({ ...opened, authors: ['From C'], revision: 'rev-2' }, { title: 'From A' });
    const draft = host.querySelector('.edit-book-stub');
    providerMocks.updateBook.mockRejectedValueOnce(stale());

    await keep(host);

    expect(providerMocks.updateBook).toHaveBeenCalledTimes(1);
    expect(providerMocks.getBook).toHaveBeenCalledTimes(2);
    expect(host.querySelector('.metadata-editor-conflict')).not.toBeNull();
    expect(host.querySelector('.edit-book-stub')).toBe(draft);
    expect(closed).toHaveLength(0);

    providerMocks.getBook.mockResolvedValueOnce({ ...opened, authors: ['From D'], revision: 'rev-3' });
    providerMocks.updateBook.mockResolvedValueOnce(opened);
    await keep(host);
    expect(providerMocks.updateBook).toHaveBeenLastCalledWith('book-1', { title: 'From A', revision: 'rev-3' });
    expect(closed).toHaveLength(1);
  });

  it('keeps the prompt and the draft when the latest book cannot be read', async () => {
    const { host } = await conflictWith(opened, { title: 'From A' });
    providerMocks.getBook.mockReset().mockRejectedValueOnce(new Error('offline'));

    await keep(host);

    expect(providerMocks.updateBook).not.toHaveBeenCalled();
    expect(host.querySelector('.metadata-editor-conflict')).not.toBeNull();
    expect(host.querySelector('.edit-book-stub')?.getAttribute('data-error')).toBe('offline');
  });

  it('sends nothing while the form is invalid, and reloads when nothing changed', async () => {
    const latest = { ...opened, title: 'From C', revision: 'rev-2' };
    const { host } = await conflictWith(latest, null);

    await keep(host);
    expect(providerMocks.getBook).toHaveBeenCalledTimes(1);

    providerMocks.readChanges.mockReturnValue({});
    await keep(host);
    expect(providerMocks.updateBook).not.toHaveBeenCalled();
    expect(host.querySelector('.edit-book-stub')?.getAttribute('data-title')).toBe('From C');
  });
});
