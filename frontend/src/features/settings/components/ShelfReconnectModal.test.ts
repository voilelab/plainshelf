// @vitest-environment jsdom
import { nextTick } from 'vue';
import { beforeEach, expect, it, vi } from 'vitest';
import type { DesktopReconnectShelfResult } from '@/api/desktop';
import type { ReconnectableShelf } from '@/features/settings/utils/reconnectableShelf';
import { setLocale } from '@/i18n';
import { mount } from '../../../../testing/mount';

const reconnectShelf = vi.hoisted(() => vi.fn());
vi.mock('@/providers/platformCapabilities', () => ({
  getPlatformCapabilities: () => ({ shelves: { reconnectShelf } })
}));
import ShelfReconnectModal from './ShelfReconnectModal.vue';

const lounge: ReconnectableShelf = { id: 'lounge', name: 'Lounge', source: 'plainshelf', url: 'http://old/dav/a/' };
const moved: DesktopReconnectShelfResult = {
  status: 'confirm', reason: 'overlap', url: 'http://new/dav/a/', saved: 4, shared: 3
};

async function settle(): Promise<void> {
  for (let i = 0; i < 6; i++) await nextTick();
}

async function open(shelf = lounge) {
  const onReconnected = vi.fn();
  mount(ShelfReconnectModal, { props: { shelf, onReconnected } });
  await settle();
  return onReconnected;
}

async function type(testId: string, value: string): Promise<void> {
  const field = document.querySelector<HTMLInputElement>(`[data-testid="${testId}"]`)!;
  field.value = value;
  field.dispatchEvent(new Event('input'));
  await settle();
}

const submitButton = () => document.querySelector<HTMLButtonElement>('.confirm-modal-actions .primary')!;

async function submit(): Promise<void> {
  submitButton().click();
  await settle();
}

beforeEach(() => {
  setLocale('en');
  reconnectShelf.mockReset();
});

it('reconnects from pasted share text', async () => {
  reconnectShelf.mockResolvedValue({ ...moved, status: 'updated', reason: '' });
  const onReconnected = await open();
  expect(submitButton().disabled).toBe(true);
  await type('reconnect-share-text', 'share');
  await submit();
  expect(reconnectShelf).toHaveBeenCalledWith({
    shelfID: 'lounge', shareText: 'share', url: '', username: '', secret: '', confirmed: false
  });
  expect(onReconnected).toHaveBeenCalledWith('lounge');
});

it('asks before following a new address, and again after an edit', async () => {
  reconnectShelf.mockResolvedValue(moved);
  const onReconnected = await open();
  await type('reconnect-share-text', 'share');
  await submit();
  const notice = document.querySelector('[data-testid="reconnect-move"]')!;
  expect(notice.textContent).toContain('http://old/dav/a/');
  expect(notice.textContent).toContain('http://new/dav/a/');
  expect(notice.textContent).toContain('3 of the 4 books');
  expect(onReconnected).not.toHaveBeenCalled();
  expect(submitButton().textContent).toContain('Update address');

  await type('reconnect-share-text', 'other share');
  expect(document.querySelector('[data-testid="reconnect-move"]')).toBeNull();
  await submit();
  await submit();
  expect(reconnectShelf.mock.calls.map(([params]) => params.confirmed)).toEqual([false, false, true]);
});

it.each([
  ['SHARE_INVALID', 'not a complete LAN share'],
  ['SHARE_UNSUPPORTED', 'different version of PlainShelf'],
  ['SOURCE_UNAUTHORIZED', 'Wrong token'],
  ['ADDRESS_LISTED', 'already uses that address'],
  ['different', 'None of the 4 books']
])('explains a refusal: %s', async (reason, expected) => {
  reconnectShelf.mockResolvedValue({ ...moved, status: 'refused', reason, shared: 0 });
  await open();
  await type('reconnect-share-text', 'share');
  await submit();
  expect(document.querySelector('[role="alert"]')?.textContent).toContain(expected);
});

it('never shows the backend wording when the update fails', async () => {
  reconnectShelf.mockRejectedValue(new Error('internal detail'));
  await open();
  await type('reconnect-share-text', 'share');
  await submit();
  expect(document.querySelector('[role="alert"]')?.textContent).toContain('keeps its old address and token');
});

it('takes a typed token for the saved address', async () => {
  reconnectShelf.mockResolvedValue({ ...moved, status: 'updated', reason: '' });
  await open();
  document.querySelector<HTMLButtonElement>('[data-testid="reconnect-mode"]')!.click();
  await settle();
  await type('reconnect-secret', 'new-token');
  await submit();
  expect(reconnectShelf).toHaveBeenCalledWith({
    shelfID: 'lounge', shareText: '', url: 'http://old/dav/a/', username: '', secret: 'new-token', confirmed: false
  });
});
