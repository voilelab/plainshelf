import type { ReaderTextBlock } from '@/features/reader/utils/parseReaderBlocks';

interface ReaderTextLine {
  text: string;
  indented: boolean;
}

const SENTENCE_END_RE = /[。．.！!？?…⋯:：;；—～~」』”’"')）】》〉]$/;
const STARTS_WITH_SPACE_RE = /^\s/;
const VISIBLE_INDENT_RE = /^[\t\n\r ]*[\u00a0\u2000-\u200a\u3000]/;

function isBlank(line: string): boolean {
  return line.trim() === '';
}

function breaksAreParagraphs(lines: readonly string[]): boolean {
  let breaks = 0;
  let sentenceEnds = 0;
  for (let i = 0; i + 1 < lines.length; i += 1) {
    if (isBlank(lines[i]) || isBlank(lines[i + 1])) continue;
    breaks += 1;
    if (SENTENCE_END_RE.test(lines[i].trimEnd())) sentenceEnds += 1;
  }
  return breaks > 0 && sentenceEnds * 2 >= breaks;
}

function markLines(lines: readonly string[]): ReaderTextLine[] {
  const everyLine = breaksAreParagraphs(lines);
  return lines.map((text, index) => {
    const startsParagraph = everyLine || index === 0 || isBlank(lines[index - 1]);
    return { text, indented: startsParagraph && !isBlank(text) && !STARTS_WITH_SPACE_RE.test(text) };
  });
}

export function indentTextBlocks(blocks: readonly ReaderTextBlock[]): ReaderTextLine[][] {
  const result: ReaderTextLine[][] = [];
  let run: ReaderTextBlock[] = [];
  for (const block of blocks) {
    run.push(block);
    if (block.spacedAfter === false) continue;
    const pieces = run.map((piece) => piece.text.split('\n'));
    const marked = markLines(pieces.flat());
    let start = 0;
    for (const piece of pieces) {
      result.push(marked.slice(start, start + piece.length));
      start += piece.length;
    }
    run = [];
  }
  return result;
}

export function startsWithVisibleIndent(text: string): boolean {
  return VISIBLE_INDENT_RE.test(text);
}
