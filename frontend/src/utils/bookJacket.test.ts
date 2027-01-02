import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { jacketTone, splitTitleVolume } from './bookJacket';

describe('jacketTone', () => {
  it('gives one book the same tone every time', () => {
    expect(jacketTone('01HZX3')).toBe(jacketTone('01HZX3'));
  });

  it('uses every tone the stylesheet defines, and no other', () => {
    const css = readFileSync('src/styles.css', 'utf8');
    const defined = new Set([...css.matchAll(/--jacket-(\d+):/g)].map(([, tone]) => Number(tone)));
    const used = new Set(Array.from({ length: 200 }, (_, i) => jacketTone(`book-${i}`)));
    expect([...used].sort()).toEqual([...defined].sort());
  });
});

describe('splitTitleVolume', () => {
  it.each([
    ['轉生成為圖書館員 第12卷', '轉生成為圖書館員', '第12卷'],
    ['轉生成為圖書館員 第 1.5 集', '轉生成為圖書館員', '第 1.5 集'],
    ['本好きの下剋上 第三部', '本好きの下剋上', '第三部'],
    ['銀河英雄傳說 卷10', '銀河英雄傳說', '卷10'],
    ['射鵰英雄傳（下）', '射鵰英雄傳', '（下）'],
    ['Saga Vol. 3', 'Saga', 'Vol. 3'],
    ['Saga 2.5', 'Saga', '2.5']
  ])('splits %s', (title, name, volume) => {
    expect(splitTitleVolume(title)).toEqual({ name, volume });
  });

  it.each(['1984', '第一部', 'Blade Runner 2049', '銀河鐵道之夜', '三體', '模擬試卷2026'])('keeps %s whole', (title) => {
    expect(splitTitleVolume(title)).toEqual({ name: title, volume: '' });
  });
});
