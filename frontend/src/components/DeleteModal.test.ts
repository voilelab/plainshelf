// @vitest-environment jsdom
import { nextTick } from 'vue';
import { describe, expect, it } from 'vitest';
import DeleteModal from './DeleteModal.vue';
import { mount } from '#testing/mount';

async function dialogText(props: Record<string, unknown>): Promise<string> {
  mount(DeleteModal, { props: { open: true, itemName: 'River', ...props } });
  await nextTick();
  return document.querySelector('[role="dialog"], [role="alertdialog"]')?.textContent ?? '';
}

describe('DeleteModal', () => {
  it('words a trash confirmation as moving to the trash, matching the menu', async () => {
    const text = await dialogText({ trash: true });

    expect(text).toContain('Move to trash?');
    expect(text).toContain('Move “River” to the trash?');
    expect(text).not.toContain('Confirm delete');
    expect([...document.querySelectorAll('button')].map((b) => b.textContent?.trim())).toContain('Move to trash');
  });

  it('keeps the permanent-delete wording without the trash flag', async () => {
    const text = await dialogText({});

    expect(text).toContain('Confirm delete');
    expect(text).toContain('This cannot be undone.');
  });
});
