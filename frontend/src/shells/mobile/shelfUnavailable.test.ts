import { beforeEach, describe, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => ({
  entry: null as { id: string; type?: string; pairable?: boolean } | null,
  usable: false
}));

vi.mock('@/providers/mobile/mobileConfig', () => ({
  getActiveShelfEntry: () => h.entry,
  isActiveShelfEntryUsable: () => h.usable,
  isPairableEntry: (entry: { pairable?: boolean }) => entry.pairable === true,
  isShelfEntryConfigured: () => true
}));

const { mobileShelfReconnectTo, mobileShelfUnavailable } = await import('./shelfUnavailable');

beforeEach(() => {
  h.entry = null;
  h.usable = false;
});

describe('mobileShelfUnavailable', () => {
  it('sends a device with no shelf to the shelf settings', () => {
    expect(mobileShelfUnavailable()).toEqual({
      messageKey: 'layout.shelf.unavailableDescription',
      actionKey: 'layout.shelf.manage',
      fixTo: { path: '/settings', query: { tab: 'shelves' } }
    });
  });

  it('sends a shelf missing its token to its own editor', () => {
    h.entry = { id: 'e1' };

    expect(mobileShelfUnavailable()).toEqual({
      messageKey: 'layout.shelf.unusableDescription',
      actionKey: 'layout.shelf.fix',
      fixTo: { name: 'mobile-shelf-edit', params: { entryId: 'e1' } }
    });
  });

  it('sends a PlainShelf share missing its token to reconnecting', () => {
    h.entry = { id: 'e1', pairable: true };

    expect(mobileShelfUnavailable()?.fixTo).toEqual({ name: 'mobile-shelf-reconnect', params: { entryId: 'e1' } });
  });

  it('reconnects a WebDAV source through its editor', () => {
    h.entry = { id: 'e1', type: 'dav' };
    expect(mobileShelfReconnectTo()).toEqual({ name: 'mobile-shelf-edit', params: { entryId: 'e1' } });
  });

  it('offers no reconnecting for a refusal behind a remote server', () => {
    expect(mobileShelfReconnectTo()).toBeNull();
    h.entry = { id: 'e1', type: 'server' };
    expect(mobileShelfReconnectTo()).toBeNull();
  });

  it('reports nothing for a usable shelf', () => {
    h.entry = { id: 'e1' };
    h.usable = true;

    expect(mobileShelfUnavailable()).toBeNull();
  });
});
