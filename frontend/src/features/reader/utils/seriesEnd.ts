export function revealSeriesEnd(container: Element | null): boolean {
  const card = container?.querySelector<HTMLElement>('[data-series-end]');
  if (!container || !card) return false;
  if (card.getBoundingClientRect().bottom <= container.getBoundingClientRect().bottom + 1) return false;
  card.scrollIntoView({ behavior: 'smooth', block: 'end' });
  return true;
}
