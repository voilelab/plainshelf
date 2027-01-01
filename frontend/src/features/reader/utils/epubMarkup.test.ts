// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { cleanSectionHtml, disableUnhandledLinks, ensureHead } from './epubMarkup';

const parse = (content: string) =>
  new DOMParser().parseFromString(`<html xmlns="http://www.w3.org/1999/xhtml">${content}</html>`, 'application/xhtml+xml');
const clean = (content: string) =>
  new DOMParser().parseFromString(cleanSectionHtml(`<html>${content}</html>`), 'text/html');

describe('EPUB section markup', () => {
  it('gives a section without a head one, and leaves an existing head alone', () => {
    const doc = parse('<body><p>Text</p></body>');
    ensureHead(doc);
    ensureHead(doc);
    expect([...doc.documentElement.children].map((child) => child.localName)).toEqual(['head', 'body']);
  });

  it('drops every link element that is not a plain stylesheet, however it is written', () => {
    const doc = clean(
      '<head><link rel="stylesheet" href="a.css"/><link rel="preconnect stylesheet" href="b.css"/>' +
        '<link rel="alternate stylesheet" href="c.css"/><LINK rel="preconnect" href="http://x"/><link href="d"/>' +
        '<style><!--</style><link rel="preconnect" href="http://y"/>--></style></head>'
    );
    expect([...doc.querySelectorAll('link')].map((link) => [link.getAttribute('rel'), link.getAttribute('href')])).toEqual([
      ['stylesheet', 'a.css'],
      ['stylesheet', 'b.css']
    ]);
  });

  it('drops nested frames, which Chromium preconnects for even when the policy blocks them', () => {
    const doc = clean('<body><iframe src="http://x"></iframe><template shadowrootmode="open"><iframe src="http://x"></iframe></template><p>Text</p></body>');
    expect(doc.body.innerHTML).toBe('<p>Text</p>');
  });

  it('puts a policy that allows only the unpacked book ahead of everything in the section', () => {
    const doc = clean('<head><link rel="stylesheet" href="http://x/a.css"/></head><body><img src="http://x/a.png"></body>');
    const policy = doc.head.firstElementChild as HTMLMetaElement;
    expect(policy.httpEquiv).toBe('Content-Security-Policy');
    expect(policy.content.split('; ')).toEqual([
      "default-src 'none'",
      'img-src data: blob:',
      "style-src 'unsafe-inline' blob:",
      'font-src data: blob:'
    ]);
  });

  it('keeps only links inside the book that the viewer can follow', () => {
    const doc = clean(
      '<body><a href="ch2.xhtml#x">1</a><a href="#note">2</a><a href="https://x">3</a><a href="//x">4</a><a href=" javascript:x">5</a>' +
        '<a href="\\\\x">6</a><a href="/\\x">7</a><a href="ht&#9;tps://x">8</a><a href="&#1;https://x">9</a>' +
        '<map><area href="ch3.xhtml"></map><svg><a xlink:href="ch4.xhtml"></a></svg></body>'
    );
    expect([...doc.querySelectorAll('a[href]')].map((link) => link.getAttribute('href'))).toEqual(['ch2.xhtml#x', '#note']);
    expect(doc.body.innerHTML).not.toMatch(/ch3|ch4/);
  });

  it('leaves book links alone when the frame delivers events to the page', () => {
    const doc = parse('<body><a href="ch2.xhtml">Next</a></body>');
    disableUnhandledLinks(doc);
    expect(doc.querySelectorAll('a[href]')).toHaveLength(1);
  });

  it('disables book links when the frame delivers no events to the page', () => {
    const doc = parse('<body><a href="ch2.xhtml">Next</a></body>');
    vi.spyOn(doc, 'addEventListener').mockImplementation(() => {});
    disableUnhandledLinks(doc);
    expect(doc.querySelectorAll('a[href]')).toHaveLength(0);
  });
});
