import { expect, it } from 'vitest';
import { importAccept } from './importFormats';

const desktopAndWeb =
  '.epub,.pdf,.cbz,.txt,.md,.fb2,.fb2.zip,.fbz,.mobi,.prc,.azw,.azw3,.azw4,.kfx,.kepub,.cbr,.cb7,.cbt,.djvu,.docx,' +
  '.zip,text/plain,text/markdown,application/epub+zip,application/vnd.comicbook+zip,application/x-cbz,application/pdf';

it('keeps the desktop and web picker filter', () => {
  expect(importAccept()).toBe(desktopAndWeb);
});

it('adds files of unknown type on Android', () => {
  expect(importAccept(true)).toBe(`${desktopAndWeb},application/octet-stream`);
});
