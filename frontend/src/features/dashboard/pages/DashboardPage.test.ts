// @vitest-environment jsdom
import { defineComponent, h, ref } from 'vue';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { Book } from '@/types/book';

const data = vi.hoisted(() => ({ current: {} as Record<string, unknown> }));

vi.mock('@/features/dashboard/composables/useDashboardData', () => ({
  useDashboardData: () => data.current
}));
vi.mock('vue-router', () => ({
  useRouter: () => ({ push: vi.fn(), resolve: () => ({ href: '' }) })
}));
vi.mock('@/components/BookCoverImg.vue', () => ({
  default: defineComponent({ setup: () => () => h('img') })
}));

import DashboardPage from './DashboardPage.vue';
import { mount } from '#testing/mount';
import { setLocale } from '@/i18n';

const RouterLinkStub = defineComponent({
  props: { to: { type: [String, Object], default: '' }, custom: Boolean },
  setup: (props, { slots }) => () => (props.custom ? slots.default?.({ href: '' }) : h('a', slots.default?.()))
});

const book = { id: 'b1', title: 'Book', authors: [], tags: [], folders: [] } as unknown as Book;

function mountPage(overrides: Record<string, unknown> = {}) {
  data.current = {
    books: ref([book]),
    loading: ref(false),
    error: ref(''),
    recentReading: ref([{ book, percent: 10, lastReadAt: null }]),
    shelfInitializing: ref(false),
    totalBooks: ref(1),
    inProgress: ref(1),
    starAvg: ref(null),
    starDistribution: ref({}),
    totalChars: ref(0),
    tagCounts: ref([]),
    heatmapData: ref({}),
    currentStreak: ref(0),
    recentlyAdded: ref([book]),
    startedBookIds: ref(new Set()),
    fetchDashboardData: vi.fn(),
    ...overrides
  };
  return mount(DashboardPage, { components: { RouterLink: RouterLinkStub } });
}

beforeEach(() => setLocale('en'));

describe('DashboardPage', () => {
  it('orders the sections from reading to statistics', () => {
    const { host } = mountPage();

    expect([...host.querySelectorAll('.dashboard-cell')].map((cell) => cell.classList[0])).toEqual([
      'recent-reading',
      'recently-added',
      'dashboard-stats',
      'tag-cloud',
      'random-book',
      'reading-heatmap'
    ]);
  });

  it.each([
    ['a loaded shelf', {}, true],
    ['a loading shelf', { loading: ref(true), books: ref([]) }, true],
    ['an empty shelf', { books: ref([]) }, false],
    ['a failed load', { error: ref('nope') }, false]
  ])('hides the page title visually for %s', (_state, overrides, hidden) => {
    const { host } = mountPage(overrides);

    const header = host.querySelector('.dashboard-header');
    expect(header?.textContent).toBe('Home');
    expect(header?.classList.contains('sr-only')).toBe(hidden);
  });
});
