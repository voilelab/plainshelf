// @vitest-environment jsdom
import { h } from 'vue';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { mount } from '#testing/mount';
import { setLocale } from '@/i18n';
import SidebarFoldableSection from './SidebarFoldableSection.vue';

const content = () => h('a', { class: 'entry' });

beforeEach(() => setLocale('en'));

describe('SidebarFoldableSection', () => {
  it('labels a nav section and its landmark', () => {
    const { host } = mount(SidebarFoldableSection, {
      props: { section: 'reading', collapsed: false, nav: true },
      slots: { default: content }
    });
    const nav = host.querySelector('nav')!;

    expect(host.querySelector('section')?.getAttribute('aria-label')).toBe('READING');
    expect(nav.id).toBe('sidebar-section-reading');
    expect(nav.getAttribute('aria-label')).toBe('READING');
    expect(nav.classList.contains('sidebar-nav-list')).toBe(true);
    expect(host.querySelector('.sidebar-header-row')).toBeNull();
  });

  it('hides collapsed content without dropping it', () => {
    const { host } = mount(SidebarFoldableSection, {
      props: { section: 'folders', collapsed: true },
      slots: { default: content }
    });

    expect(host.querySelector<HTMLElement>('#sidebar-section-folders')?.style.display).toBe('none');
    expect(host.querySelector('.entry')).not.toBeNull();
    expect(host.querySelector('nav')).toBeNull();
  });

  it('keeps the action beside the toggle and out of its click', () => {
    const onToggle = vi.fn();
    const { host } = mount(SidebarFoldableSection, {
      props: { section: 'folders', collapsed: false, onToggle },
      slots: { default: content, action: () => h('button', { class: 'action' }) }
    });

    host.querySelector<HTMLElement>('.sidebar-header-row .action')!.click();
    expect(onToggle).not.toHaveBeenCalled();
    host.querySelector<HTMLElement>('.sidebar-header-row .sidebar-section-toggle')!.click();
    expect(onToggle).toHaveBeenCalledTimes(1);
  });
});
