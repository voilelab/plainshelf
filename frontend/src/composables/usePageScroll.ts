import { onBeforeUnmount, onMounted, type Ref } from 'vue';
import { useRouter, type Router } from 'vue-router';

const TAKEOVER_EVENTS = ['wheel', 'touchstart', 'pointerdown', 'keydown'] as const;

interface PageScroll {
  attach(container: HTMLElement, content: HTMLElement): void;
  detach(): void;
}

function historyPosition(): number {
  // Vue Router 5.3.1 numbers its history entries in history.state.position.
  return (window.history.state as { position?: number } | null)?.position ?? 0;
}

function createPageScroll(router: Router): PageScroll {
  const saved = new Map<number, { path: string; top: number }>();
  let page: { container: HTMLElement; content: HTMLElement } | null = null;
  let position = historyPosition();
  let traversing = false;
  let target = 0;
  let stopRestoring: (() => void) | null = null;

  function apply(): void {
    if (!page) return;
    const { container, content } = page;
    container.scrollTop = target;
    if (target === 0) return;

    const observer = new ResizeObserver(() => {
      if (container.scrollTop < target) container.scrollTop = target;
    });
    const stop = (): void => {
      observer.disconnect();
      for (const type of TAKEOVER_EVENTS) window.removeEventListener(type, stop, true);
      stopRestoring = null;
      target = 0;
    };
    stopRestoring = stop;
    observer.observe(content);
    for (const type of TAKEOVER_EVENTS) window.addEventListener(type, stop, { capture: true, passive: true });
  }

  router.options.history.listen(() => {
    traversing = true;
  });

  router.beforeResolve((to, from) => {
    if (page && to.path !== from.path) {
      saved.set(position, { path: from.path, top: Math.max(page.container.scrollTop, target) });
    }
  });

  router.afterEach((to, from, failure) => {
    const returning = traversing;
    traversing = false;
    if (failure) return;
    position = historyPosition();
    if (to.path === from.path) return;

    const entry = returning ? saved.get(position) : undefined;
    stopRestoring?.();
    target = entry?.path === to.path ? entry.top : 0;
    apply();
  });

  return {
    attach(container, content) {
      page = { container, content };
      apply();
    },
    detach() {
      stopRestoring?.();
      page = null;
    }
  };
}

const pageScrolls = new WeakMap<Router, PageScroll>();

export function usePageScroll(container: Ref<HTMLElement | null>, content: Ref<HTMLElement | null>): void {
  const router = useRouter();
  const pageScroll = pageScrolls.get(router) ?? createPageScroll(router);
  pageScrolls.set(router, pageScroll);

  onMounted(() => pageScroll.attach(container.value!, content.value!));
  onBeforeUnmount(() => pageScroll.detach());
}
