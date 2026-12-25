// @vitest-environment jsdom
import { beforeEach, expect, it, vi } from 'vitest';
import { mount } from '#testing/mount';
import { setLocale } from '@/i18n';
import SidebarSectionToggle from './SidebarSectionToggle.vue';

beforeEach(() => setLocale('en'));

it.each([
  [false, 'true', '▾'],
  [true, 'false', '▸']
])('describes a section with collapsed=%s', (collapsed, expanded, icon) => {
  const onClick = vi.fn();
  const { host } = mount(SidebarSectionToggle, { props: { section: 'folders', collapsed, onClick } });
  const button = host.querySelector('button')!;

  expect(button.getAttribute('aria-label')).toBe('Toggle sidebar folders');
  expect(button.getAttribute('aria-controls')).toBe('sidebar-section-folders');
  expect(button.getAttribute('aria-expanded')).toBe(expanded);
  expect(host.querySelector('.sidebar-section-toggle-icon')?.textContent).toBe(icon);
  button.click();
  expect(onClick).toHaveBeenCalledTimes(1);
});
