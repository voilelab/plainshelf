import type { ReaderSection } from '@/types/book';

const MIN_TICK_GAP = 0.015;

export function findSectionIndexByOffset(sections: readonly ReaderSection[], offset: number): number {
  if (sections.length === 0) return 0;
  const index = sections.findIndex((section) => offset >= section.startOffset && offset < section.endOffset);
  return index < 0 ? sections.length - 1 : index;
}

export function chapterTicks(sections: readonly ReaderSection[], total: number): number[] {
  if (total <= 0) return [];
  const ticks: number[] = [];
  let previous = 0;
  for (const section of sections.slice(1)) {
    const position = section.startOffset / total;
    if (position - previous < MIN_TICK_GAP || 1 - position < MIN_TICK_GAP) continue;
    ticks.push(position);
    previous = position;
  }
  return ticks;
}
