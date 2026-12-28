import { expect, it } from 'vitest';
import { nameFromContentDisposition } from './downloadName';

it.each([
  ['attachment; filename=Plain.md', 'Plain.md'],
  ['attachment; filename="Two words (v \\"2\\").cbz"', 'Two words (v "2").cbz'],
  ["attachment; filename*=utf-8''%E9%9C%A7%E4%B8%AD.epub", '\u9727\u4e2d.epub'],
  ["attachment; filename*=utf-8''%E9%9", null],
  ['attachment', null],
  [null, null]
])('reads the file name of %s', (header, name) => {
  expect(nameFromContentDisposition(header)).toBe(name);
});
