// @vitest-environment jsdom
import { h } from 'vue';
import { describe, expect, it } from 'vitest';
import EmptyState from './EmptyState.vue';
import { mount } from '#testing/mount';

describe('EmptyState', () => {
  it('renders the icon, title, description and actions', () => {
    const { host } = mount(EmptyState, {
      props: { icon: 'series', title: 'No series yet', description: 'Set a series name.' },
      slots: { actions: () => h('button', { type: 'button' }, 'Go') }
    });

    expect(host.querySelector('.empty-state svg')).not.toBeNull();
    expect(host.querySelector('.empty-state-title')?.textContent).toBe('No series yet');
    expect(host.querySelector('.empty-state-description')?.textContent).toBe('Set a series name.');
    expect(host.querySelector('.empty-state-actions button')?.textContent).toBe('Go');
  });

  it('omits the description and actions rows when not given', () => {
    const { host } = mount(EmptyState, { props: { icon: 'trash', title: 'Trash is empty' } });

    expect(host.querySelector('.empty-state-title')?.textContent).toBe('Trash is empty');
    expect(host.querySelector('.empty-state-description')).toBeNull();
    expect(host.querySelector('.empty-state-actions')).toBeNull();
  });
});
