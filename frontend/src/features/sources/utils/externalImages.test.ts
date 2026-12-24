import { describe, expect, it } from 'vitest';
import { renderMarkdownBlocks } from '@/utils/renderMarkdownBlocks';
import { findExternalImages, linkDownloadedImages, removeExternalImages } from './externalImages';

const A = 'https://a.test/a.png';
const B = 'http://b.test/b(1).jpg?x=1&amp;y=2';
const names = new Map([[A, 'web-a.png'], [B, 'web-b.jpg']]);

function link(text: string): string {
  return linkDownloadedImages(text, names);
}

function renderedAssets(text: string): string[] {
  return renderMarkdownBlocks(text).flatMap((block) => (block.type === 'html' ? block.images.flatMap((image) => (image.kind === 'asset' ? [image.name] : [])) : []));
}

describe('findExternalImages', () => {
  it('lists each address once with its host, first alt text and every place', () => {
    const text = `![one](${A})\n\ntext ![two](<${A}> "title") ![b](${B})\n`;
    expect(findExternalImages(text)).toEqual([
      { url: A, alt: 'one', host: 'a.test', offsets: [0, text.indexOf('![two]')] },
      { url: B, alt: 'b', host: 'b.test', offsets: [text.indexOf('![b]')] }
    ]);
  });

  it.each([
    ['fenced code', `\`\`\`\n![a](${A})\n\`\`\``],
    ['indented code', `text\n\n    ![a](${A})`],
    ['inline code', `use \`![a](${A})\` here`],
    ['a code span over two lines', `use \`\`one\n![a](${A})\`\` here`],
    ['an HTML attribute', `before <span title="![a](${A})">x</span>`],
    ['an inline HTML comment', `before <!-- ![a](${A}) --> after`],
    ['an escaped mark', `\\![a](${A})`],
    ['a plain link', `[a](${A})`],
    ['a local image', '![a](assets/a.png)'],
    ['a data image', '![a](data:image/png;base64,AAAA)'],
    ['a protocol-relative image', '![a](//a.test/a.png)'],
    ['an address with no host', '![a](https://)']
  ])('ignores %s', (_name, text) => {
    expect(findExternalImages(text)).toEqual([]);
    expect(link(text)).toBe(text);
  });
});

describe('linkDownloadedImages', () => {
  it('replaces an image between HTML tags and after a bare angle bracket', () => {
    expect(link(`1 < 2 <b>![a](${A})</b>`)).toBe('1 < 2 <b>\n![a](assets/web-a.png)\n</b>');
  });

  it('replaces an image that already has its own line', () => {
    expect(link(`before\n\n![a](${A} "title")\n\nafter\n`)).toBe('before\n\n![a](assets/web-a.png)\n\nafter\n');
  });

  it('moves images in a sentence to lines the reader shows', () => {
    const text = link(`before ![a](${A}) between ![b](${B}) after  \nnext`);
    expect(text).toBe('before\n![a](assets/web-a.png)\nbetween\n![b](assets/web-b.jpg)\nafter  \nnext');
    expect(renderedAssets(text)).toEqual(['web-a.png', 'web-b.jpg']);
  });

  it('keeps every CRLF and leaves other lines byte for byte', () => {
    expect(link(`\ta  b \r\n\r\nsee ![a](${A}) now\r\n\`![a](${A})\`\r\n`)).toBe(
      `\ta  b \r\n\r\nsee\r\n![a](assets/web-a.png)\r\nnow\r\n\`![a](${A})\`\r\n`
    );
  });

  it('keeps the link of an image that was not downloaded', () => {
    expect(link(`![gone](https://gone.test/x.png) and ![a](${A})`)).toBe(
      '![gone](https://gone.test/x.png) and\n![a](assets/web-a.png)'
    );
  });

  it.each([
    ['list item text', `- one ![a](${A}) two\n- three`, '- one\n  ![a](assets/web-a.png)\n  two\n- three'],
    ['list item start', `- ![a](${A}) two`, '![a](assets/web-a.png)\n- two'],
    ['list item alone', `- ![a](${A})\n- two`, '![a](assets/web-a.png)\n- two'],
    ['ordered item start', `2. ![a](${A}) two`, '![a](assets/web-a.png)\n\n2. two'],
    ['quote', `> one ![a](${A}) two`, '> one\n![a](assets/web-a.png)\n> two'],
    ['heading text', `# Title ![a](${A})\ntext`, '# Title\n![a](assets/web-a.png)\ntext'],
    ['heading alone', `## ![Logo](${A})`, '## Logo\n![Logo](assets/web-a.png)'],
    ['linked image', `[![a](${A})](https://a.test/)`, '[\n![a](assets/web-a.png)\n](https://a.test/)'],
    ['alt with brackets', `![a [1]](${A})`, '![a (1)](assets/web-a.png)'],
    ['text that would start a list', `![a](${A}) - caption`, '![a](assets/web-a.png)\n\\- caption']
  ])('keeps the structure around a %s', (_name, before, after) => {
    expect(link(before)).toBe(after);
    expect(renderedAssets(after)).toEqual(['web-a.png']);
  });
});

describe('removeExternalImages', () => {
  const remove = (text: string): string => removeExternalImages(text, new Set([A]));

  it.each([
    ['its own line', `before\n\n![a](${A} "title")\n\nafter\n`, 'before\n\nafter\n'],
    ['the first line', `![a](${A})\n\nafter\n`, 'after\n'],
    ['the last line', `before\n\n![a](${A})\n`, 'before\n'],
    ['the only text', `![a](${A})`, ''],
    ['a line between text lines', `one\n![a](${A})\ntwo`, 'one\ntwo'],
    ['consecutive paragraphs', `one\n\n![a](${A})\n\n![a](${A})\n\ntwo`, 'one\n\ntwo'],
    ['the middle of a sentence', `one ![a](${A}) two`, 'one two'],
    ['text without spaces', `前文![a](${A})後文`, '前文後文'],
    ['the start of a sentence', `![a](${A}) two`, 'two'],
    ['the end before a hard break', `one ![a](${A})  \ntwo`, 'one  \ntwo'],
    ['several places on a line', `one ![a](${A}) two ![a](${A}) three`, 'one two three'],
    ['a line of images', `one\n\n![a](${A}) ![a](${A})\n\ntwo`, 'one\n\ntwo'],
    ['CRLF text', `one\r\n\r\n![a](${A})\r\n\r\ntwo ![a](${A}) three\r\n`, 'one\r\n\r\ntwo three\r\n'],
    ['wider spacing', `one\n\n\n![a](${A})\n\ntwo\n\n\n\nthree`, 'one\n\n\ntwo\n\n\n\nthree'],
    ['a link', `one\n\n[![a](${A})](https://a.test/x_(1))\n\ntwo`, 'one\n\ntwo'],
    ['emphasis', `one\n\n**![a](${A})**\n\ntwo`, 'one\n\ntwo'],
    ['between bold words', `**one**![a](${A})**two**`, '**one****two**'],
    ['a list item', `- one\n- ![a](${A})\n- two`, '- one\n- two'],
    ['a list item with text below', `- ![a](${A})\n\n  one\n- two`, '- one\n- two'],
    ['a list item with images below', `- ![a](${A})\n  ![a](${A})\n  one`, '- one'],
    ['a list item continuation', `- one\n\n  ![a](${A})\n\n  two`, '- one\n\n  two'],
    ['a quote', `> one\n>\n> ![a](${A})\n>\n> two`, '> one\n>\n> two'],
    ['the end of a quote', `> one\n>\n> ![a](${A})\n\ntwo`, '> one\n\ntwo'],
    ['a heading', `## One ![a](${A})\ntext`, '## One\ntext'],
    ['a heading of its own', `## ![Logo](${A})\ntext`, '## Logo\ntext'],
    ['an unnamed heading', `one\n\n## ![](${A})\n\ntwo`, 'one\n\ntwo'],
    ['text that would start a list', `![a](${A}) - caption`, '\\- caption']
  ])('removes an image from %s', (_name, before, after) => {
    expect(remove(before)).toBe(after);
  });

  it('leaves code and images that were not chosen byte for byte', () => {
    const text = `\`![a](${A})\`\n\n![b](${B})  \n\n\n\`\`\`\n![a](${A})\n\`\`\`\n`;
    expect(remove(text)).toBe(text);
    expect(remove(`x ![a](${A}) ![b](${B})`)).toBe(`x ![b](${B})`);
  });
});
