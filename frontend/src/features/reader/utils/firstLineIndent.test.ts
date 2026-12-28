import { describe, expect, it } from 'vitest';
import { indentTextBlocks, startsWithVisibleIndent } from './firstLineIndent';
import { parseReaderBlocks } from './parseReaderBlocks';

function indents(text: string): boolean[][] {
  return indentTextBlocks(parseReaderBlocks(text)).map((lines) => lines.map((line) => line.indented));
}

describe('indentTextBlocks', () => {
  it('indents every line of a text with one paragraph per line', () => {
    expect(indents('他走了。\n「去哪裡？」\n沒有人回答。')).toEqual([[true, true, true]]);
  });

  it('indents only the first line of a hard-wrapped paragraph', () => {
    expect(indents('It was a dark and\nstormy night; the rain\nfell in torrents.\n\nNext one\nhere.')).toEqual([
      [true, false, false],
      [true, false]
    ]);
  });

  it('leaves lines the source already indents alone', () => {
    expect(indents('　　第一段。\n　　第二段。\n第三段。')).toEqual([[true, false, true]]);
  });

  it('starts a paragraph after a blank line that holds whitespace', () => {
    expect(indents('wrapped line\ncontinues here.\n \nnew paragraph\nwraps too')).toEqual([
      [true, false, false, true, false]
    ]);
  });

  it('does not restart a hard-wrapped paragraph where virtualization splits it', () => {
    const lines = Array.from({ length: 200 }, (_, index) => `wrapped line ${index}`);
    const marked = indents(lines.join('\n'));
    expect(marked.length).toBeGreaterThan(1);
    expect(marked.flat()).toEqual(lines.map((_, index) => index === 0));
  });

  it('keeps every character of the text', () => {
    const blocks = parseReaderBlocks('他走了。\n　「去哪裡？」\n\n沒有人\n回答');
    expect(indentTextBlocks(blocks).map((lines) => lines.map((line) => line.text).join('\n'))).toEqual(
      blocks.map((block) => block.text)
    );
  });
});

describe('startsWithVisibleIndent', () => {
  it.each([
    ['　　段落', true],
    ['\n\u2003段落', true],
    ['\u00a0段落', true],
    ['  段落', false],
    ['段落　　', false]
  ])('%j → %s', (text, expected) => {
    expect(startsWithVisibleIndent(text)).toBe(expected);
  });
});
