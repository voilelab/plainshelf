import fs from 'node:fs';
import path from 'node:path';
import { deflateSync } from 'node:zlib';


interface ZipEntry {
  name: string;
  body: Buffer;
}

const crcTable = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i += 1) {
    let value = i;
    for (let bit = 0; bit < 8; bit += 1) {
      value = value & 1 ? 0xedb88320 ^ (value >>> 1) : value >>> 1;
    }
    table[i] = value >>> 0;
  }
  return table;
})();

function crc32(buffer: Buffer): number {
  let crc = 0xffffffff;
  for (const byte of buffer) {
    crc = crcTable[(crc ^ byte) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function buildStoredZipFixture(entries: ZipEntry[]): Buffer {
  const localParts: Buffer[] = [];
  const centralParts: Buffer[] = [];
  let offset = 0;

  for (const entry of entries) {
    const nameBuffer = Buffer.from(entry.name, 'utf8');
    const crc = crc32(entry.body);
    const size = entry.body.length;

    const localHeader = Buffer.alloc(30);
    localHeader.writeUInt32LE(0x04034b50, 0);
    localHeader.writeUInt16LE(20, 4);
    localHeader.writeUInt16LE(0, 6);
    localHeader.writeUInt16LE(0, 8);
    localHeader.writeUInt16LE(0, 10);
    localHeader.writeUInt16LE(0, 12);
    localHeader.writeUInt32LE(crc, 14);
    localHeader.writeUInt32LE(size, 18);
    localHeader.writeUInt32LE(size, 22);
    localHeader.writeUInt16LE(nameBuffer.length, 26);
    localHeader.writeUInt16LE(0, 28);

    localParts.push(localHeader, nameBuffer, entry.body);

    const centralHeader = Buffer.alloc(46);
    centralHeader.writeUInt32LE(0x02014b50, 0);
    centralHeader.writeUInt16LE(20, 4);
    centralHeader.writeUInt16LE(20, 6);
    centralHeader.writeUInt16LE(0, 8);
    centralHeader.writeUInt16LE(0, 10);
    centralHeader.writeUInt16LE(0, 12);
    centralHeader.writeUInt16LE(0, 14);
    centralHeader.writeUInt32LE(crc, 16);
    centralHeader.writeUInt32LE(size, 20);
    centralHeader.writeUInt32LE(size, 24);
    centralHeader.writeUInt16LE(nameBuffer.length, 28);
    centralHeader.writeUInt16LE(0, 30);
    centralHeader.writeUInt16LE(0, 32);
    centralHeader.writeUInt16LE(0, 34);
    centralHeader.writeUInt16LE(0, 36);
    centralHeader.writeUInt32LE(0, 38);
    centralHeader.writeUInt32LE(offset, 42);

    centralParts.push(centralHeader, nameBuffer);

    offset += localHeader.length + nameBuffer.length + entry.body.length;
  }

  const central = Buffer.concat(centralParts);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(0, 4);
  end.writeUInt16LE(0, 6);
  end.writeUInt16LE(entries.length, 8);
  end.writeUInt16LE(entries.length, 10);
  end.writeUInt32LE(central.length, 12);
  end.writeUInt32LE(offset, 16);
  end.writeUInt16LE(0, 20);

  return Buffer.concat([...localParts, central, end]);
}

export const epubFixtureTitle = 'Hello EPUB';
export const epubFixtureChapters = ['Setting Out', 'The Way Back'];
export const epubFixtureDescription = 'A short book used by the PlainShelf E2E suite.';

const epubEntries: ZipEntry[] = [
  { name: 'mimetype', body: Buffer.from('application/epub+zip') },
  {
    name: 'META-INF/container.xml',
    body: Buffer.from(`<?xml version="1.0"?>
<container xmlns="urn:oasis:names:tc:opendocument:xmlns:container" version="1.0">
  <rootfiles>
    <rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/>
  </rootfiles>
</container>`)
  },
  {
    name: 'OEBPS/content.opf',
    body: Buffer.from(`<?xml version="1.0"?>
<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="pub-id">
  <metadata xmlns:dc="http://purl.org/dc/elements/1.1/">
    <dc:title>${epubFixtureTitle}</dc:title>
    <dc:creator>E2E Author</dc:creator>
    <dc:language>en</dc:language>
    <dc:description>${epubFixtureDescription}</dc:description>
  </metadata>
  <manifest>
    <item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/>
    <item id="c1" href="ch1.xhtml" media-type="application/xhtml+xml"/>
    <item id="c2" href="ch2.xhtml" media-type="application/xhtml+xml"/>
  </manifest>
  <spine><itemref idref="nav"/><itemref idref="c1"/><itemref idref="c2"/></spine>
</package>`)
  },
  {
    name: 'OEBPS/nav.xhtml',
    body: Buffer.from(`<html xmlns:epub="http://www.idpf.org/2007/ops"><body>
<nav epub:type="toc"><ol>
  <li><a href="ch1.xhtml">${epubFixtureChapters[0]}</a></li>
  <li><a href="ch2.xhtml">${epubFixtureChapters[1]}</a></li>
</ol></nav></body></html>`)
  },
  {
    name: 'OEBPS/ch1.xhtml',
    body: Buffer.from(
      '<html><body><h1>Chapter One</h1><p>This text came from a real uploaded EPUB file.</p>' +
      '<p>```ts</p><p>const longReaderExample = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";</p><p>```</p></body></html>'
    )
  },
  {
    name: 'OEBPS/ch2.xhtml',
    body: Buffer.from(
      '<html><body><h1>Chapter Two</h1><p>The second chapter of the EPUB fixture.</p></body></html>'
    )
  }
];

function writeEntries(dir: string, filename: string, entries: ZipEntry[]): string {
  const filePath = path.join(dir, filename);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(filePath, buildStoredZipFixture(entries));
  return filePath;
}

export function writeEpubFixture(dir: string, filename = 'hello.epub'): string {
  return writeEntries(dir, filename, epubEntries);
}

function pngChunk(type: string, data: Buffer): Buffer {
  const body = Buffer.concat([Buffer.from(type), data]);
  const out = Buffer.alloc(body.length + 8);
  out.writeUInt32BE(data.length, 0);
  body.copy(out, 4);
  out.writeUInt32BE(crc32(body), body.length + 4);
  return out;
}

function solidPng(width: number, height: number): Buffer {
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header.set([8, 0, 0, 0, 0], 8);
  const row = Buffer.concat([Buffer.from([0]), Buffer.alloc(width, 128)]);
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    pngChunk('IHDR', header),
    pngChunk('IDAT', deflateSync(Buffer.concat(Array.from({ length: height }, () => row)))),
    pngChunk('IEND', Buffer.alloc(0))
  ]);
}

export const illustratedEpubTitle = 'Illustrated EPUB';
export const illustratedEpubChapter = 'Under the Figure';
export const illustratedEpubParagraphs = [
  `Before the figure. ${'Opening words run on. '.repeat(12)}`,
  `After the figure. ${'Middle words follow. '.repeat(8)}`,
  `Closing paragraph. ${'Closing words go on and on. '.repeat(40)}`
];

export function writeIllustratedEpubFixture(dir: string, filename = 'illustrated.epub'): string {
  const [before, after, closing] = illustratedEpubParagraphs;
  return writeEntries(dir, filename, [
    epubEntries[0],
    epubEntries[1],
    {
      name: 'OEBPS/content.opf',
      body: Buffer.from(`<?xml version="1.0"?>
<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="pub-id">
  <metadata xmlns:dc="http://purl.org/dc/elements/1.1/">
    <dc:title>${illustratedEpubTitle}</dc:title>
    <dc:language>en</dc:language>
  </metadata>
  <manifest>
    <item id="c1" href="ch1.xhtml" media-type="application/xhtml+xml"/>
    <item id="fig" href="fig.png" media-type="image/png"/>
  </manifest>
  <spine><itemref idref="c1"/></spine>
</package>`)
    },
    {
      name: 'OEBPS/ch1.xhtml',
      body: Buffer.from(
        `<html><body><h1>${illustratedEpubChapter}</h1><p>${before}</p>` +
        `<p><img src="fig.png" alt="Tall figure"/></p><p>${after}</p><p>${closing}</p></body></html>`
      )
    },
    { name: 'OEBPS/fig.png', body: solidPng(300, 1400) }
  ]);
}

interface LayoutEpub {
  title: string;
  spineAttributes?: string;
  css: string;
  head?: string;
  chapters: { heading: string; body: string }[];
}

function writeLayoutEpub(dir: string, filename: string, book: LayoutEpub): string {
  const names = book.chapters.map((_, index) => `ch${index + 1}`);
  return writeEntries(dir, filename, [
    epubEntries[0],
    epubEntries[1],
    {
      name: 'OEBPS/content.opf',
      body: Buffer.from(`<?xml version="1.0"?>
<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="pub-id">
  <metadata xmlns:dc="http://purl.org/dc/elements/1.1/">
    <dc:title>${book.title}</dc:title>
    <dc:language>en</dc:language>
  </metadata>
  <manifest>
    <item id="nav" href="nav/toc.xhtml" media-type="application/xhtml+xml" properties="nav"/>
    <item id="css" href="book.css" media-type="text/css"/>
    <item id="fig" href="fig.png" media-type="image/png"/>
    ${names.map((name) => `<item id="${name}" href="text/${name}.xhtml" media-type="application/xhtml+xml"/>`).join('')}
  </manifest>
  <spine ${book.spineAttributes ?? ''}>${names.map((name) => `<itemref idref="${name}"/>`).join('')}</spine>
</package>`)
    },
    {
      name: 'OEBPS/nav/toc.xhtml',
      body: Buffer.from(`<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops"><body>
<nav epub:type="toc"><ol>${book.chapters
        .map(({ heading }, index) => `<li><a href="../text/${names[index]}.xhtml">${heading}</a></li>`)
        .join('')}</ol></nav></body></html>`)
    },
    { name: 'OEBPS/book.css', body: Buffer.from(book.css) },
    { name: 'OEBPS/fig.png', body: solidPng(40, 40) },
    ...book.chapters.map(({ heading, body }, index) => ({
      name: `OEBPS/text/${names[index]}.xhtml`,
      body: Buffer.from(`<html xmlns="http://www.w3.org/1999/xhtml">
<head><title>${heading}</title><link rel="stylesheet" type="text/css" href="../book.css"/>${book.head ?? ''}</head>
<body><h1>${heading}</h1>${body}</body></html>`)
    }))
  ]);
}

const longParagraphs = Array.from({ length: 40 }, (_, i) => `<p>Line ${i + 1}. ${'Many words fill the page. '.repeat(12)}</p>`).join('');

export const hostileEpubTitle = 'Hostile EPUB';
export const hostileEpubColor = 'rgb(1, 102, 53)';

export function writeHostileEpubFixture(dir: string, outsideOrigin: string): string {
  const steal = 'top.stolenToken = String(top.__PLAINSHELF_SECURITY__ &amp;&amp; top.__PLAINSHELF_SECURITY__.token)';
  return writeLayoutEpub(dir, 'hostile.epub', {
    title: hostileEpubTitle,
    css: `@import url("${outsideOrigin}/import.css");
@font-face { font-family: Outside; src: url("${outsideOrigin}/font.woff2"); }
h1 { color: ${hostileEpubColor}; }
p { font-family: Outside, serif; background-image: url("${outsideOrigin}/background.png"); }`,
    head: `<script>${steal}</script><script src="${outsideOrigin}/script.js"></script>
<meta http-equiv="refresh" content="0;url=${outsideOrigin}/refresh"/>
<LINK rel="preconnect" href="${outsideOrigin}"/><link rel="preconnect" href="${outsideOrigin}"/><link rel="stylesheet" href="${outsideOrigin}/outside.css"/>`,
    chapters: [
      {
        heading: 'Opening',
        body: `<p><a href="ch2.xhtml#middle">Jump ahead</a> <a href="javascript:${steal}">Script link</a></p>
<p><img src="../fig.png" alt="Kept figure"/><img src="${outsideOrigin}/pixel.png" alt="Outside figure" onerror="${steal}"/></p>
<iframe src="${outsideOrigin}/frame"></iframe><object data="${outsideOrigin}/object"></object>
<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10" onload="${steal}"/>${longParagraphs}`
      },
      { heading: 'Middle', body: `${longParagraphs}<p id="middle">Landed in the middle.</p>${longParagraphs}` },
      { heading: 'Ending', body: '<p>The end.</p>' }
    ]
  });
}

export const verticalEpubTitle = 'Vertical EPUB';

export function writeVerticalEpubFixture(dir: string): string {
  return writeLayoutEpub(dir, 'vertical.epub', {
    title: verticalEpubTitle,
    spineAttributes: 'page-progression-direction="rtl"',
    css: 'html { writing-mode: vertical-rl; -webkit-writing-mode: vertical-rl; }',
    chapters: [
      { heading: 'First column', body: longParagraphs },
      { heading: 'Second column', body: '<p>The end.</p>' }
    ]
  });
}
