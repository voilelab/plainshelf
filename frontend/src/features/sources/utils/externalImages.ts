import MarkdownIt from 'markdown-it';

interface ImageLink {
  url: string;
  alt: string;
  host: string;
}

export interface ExternalImage extends ImageLink {
  offsets: number[];
}

interface ImageMatch extends ImageLink {
  start: number;
  end: number;
}

interface SourceLine {
  start: number;
  end: number;
  heading: boolean;
  images: ImageMatch[];
}

const IMAGE_RE =
  /!\[((?:\\.|[^[\]\\\n\r]|\[[^[\]\n\r]*\])*)\]\([ \t]*(?:<(https?:\/\/[^<>\n\r]+)>|(https?:\/\/(?:\\.|[^\s()\\]|\((?:\\.|[^\s()\\])*\))+))(?:[ \t]+(?:"[^"\n\r]*"|'[^'\n\r]*'|\([^()\n\r]*\)))?[ \t]*\)/iy;
const HAS_EXTERNAL_IMAGE_RE = /\]\([ \t]*<?https?:\/\//i;
const CONTAINER_PREFIX_RE = /^[ \t]*(?:(?:>|(?:[-+*]|\d{1,9}[.)])(?=[ \t]))[ \t]*)*/;
const HEADING_PREFIX_RE = /^[ \t]*(?:(?:>|(?:[-+*]|\d{1,9}[.)])(?=[ \t]))[ \t]*)*#{1,6}[ \t]+/;

const HTML_INLINE_RE =
  /<(?:!--[\s\S]*?-->|\/?[a-z][a-z0-9-]*(?:\s+[a-z_:][\w:.-]*(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s"'=<>`]+))?)*\s*\/?>)/iy;

const analyzer = new MarkdownIt({ html: true, linkify: false, typographer: false });

function hostOf(rawUrl: string): string | null {
  try {
    return new URL(rawUrl).host || null;
  } catch {
    return null;
  }
}

function scanImages(text: string, start: number, end: number): ImageMatch[] {
  const images: ImageMatch[] = [];
  let index = start;
  while (index < end) {
    const char = text[index];
    if (char === '\\') {
      index += 2;
      continue;
    }
    if (char === '`') {
      let runEnd = index;
      while (text[runEnd] === '`') runEnd += 1;
      const close = closingBackticks(text, runEnd, end, runEnd - index);
      index = close ?? runEnd;
      continue;
    }
    if (char === '<') {
      HTML_INLINE_RE.lastIndex = index;
      const htmlEnd = HTML_INLINE_RE.test(text) ? HTML_INLINE_RE.lastIndex : index + 1;
      index = htmlEnd <= end ? htmlEnd : index + 1;
      continue;
    }
    if (char === '!' && text[index + 1] === '[') {
      IMAGE_RE.lastIndex = index;
      const match = IMAGE_RE.exec(text);
      const url = match?.[2] ?? match?.[3];
      const host = url ? hostOf(url) : null;
      if (match && url && host && IMAGE_RE.lastIndex <= end) {
        images.push({ url, host, alt: match[1], start: index, end: IMAGE_RE.lastIndex });
        index = IMAGE_RE.lastIndex;
        continue;
      }
    }
    index += 1;
  }
  return images;
}

function closingBackticks(text: string, from: number, end: number, length: number): number | null {
  let index = text.indexOf('`', from);
  while (index >= 0 && index < end) {
    let runEnd = index;
    while (text[runEnd] === '`') runEnd += 1;
    if (runEnd - index === length) return runEnd;
    index = text.indexOf('`', runEnd);
  }
  return null;
}

function sourceLines(text: string): SourceLine[] {
  const lines: SourceLine[] = [];
  let start = 0;
  for (const match of text.matchAll(/\r\n|\n|\r/g)) {
    lines.push({ start, end: match.index, heading: false, images: [] });
    start = match.index + match[0].length;
  }
  lines.push({ start, end: text.length, heading: false, images: [] });
  return lines;
}

function linesWithImages(text: string): SourceLine[] {
  if (!HAS_EXTERNAL_IMAGE_RE.test(text)) return [];
  const lines = sourceLines(text);
  const tokens = analyzer.parse(text, {});
  tokens.forEach((token, tokenIndex) => {
    if (token.type !== 'inline' || !token.map) return;
    const [first, afterLast] = token.map;
    const last = Math.min(afterLast, lines.length) - 1;
    if (last < first) return;
    const opener = tokens[tokenIndex - 1];
    lines[first].heading = opener?.type === 'heading_open' && opener.markup.startsWith('#');
    let line = first;
    for (const image of scanImages(text, lines[first].start, lines[last].end)) {
      while (image.start > lines[line].end) line += 1;
      lines[line].images.push(image);
    }
  });
  return lines.filter((line) => line.images.length > 0);
}

export function findExternalImages(text: string): ExternalImage[] {
  const byUrl = new Map<string, ExternalImage>();
  for (const { images } of linesWithImages(text)) {
    for (const { url, alt, host, start } of images) {
      const known = byUrl.get(url);
      if (known) known.offsets.push(start);
      else byUrl.set(url, { url, alt, host, offsets: [start] });
    }
  }
  return [...byUrl.values()];
}

function assetImage(alt: string, name: string): string {
  const readerAlt = alt.replace(/\\?[[\]]/g, (bracket) => (bracket.endsWith('[') ? '(' : ')'));
  return `![${readerAlt}](assets/${name})`;
}

function escapeBlockStart(text: string): string {
  return text
    .replace(/^(?:[-+*](?=\s|$)|#{1,6}(?=\s|$)|>|=+\s*$|-{2,}\s*$)/, '\\$&')
    .replace(/^(\d{1,9})([.)])(?=\s|$)/, '$1\\$2');
}

function rewriteHeading(line: string, images: ImageMatch[], names: ReadonlyMap<string, string>, newline: string): string {
  const prefix = HEADING_PREFIX_RE.exec(line)?.[0] ?? '';
  const withoutImages = replaceRanges(line, images, () => '').slice(prefix.length);
  const keepsAlt = !withoutImages.replace(/[#\s]/g, '');
  const title = replaceRanges(line, images, ({ alt, start }) =>
    keepsAlt || line[start - 1] === '[' ? alt : ''
  ).slice(prefix.length).replace(/[ \t]{2,}/g, ' ').trim();
  const moved = images.map(({ alt, url }) => assetImage(alt, names.get(url) ?? ''));
  return [...(title ? [prefix + title] : []), ...moved].join(newline);
}

function replaceRanges(line: string, images: ImageMatch[], replace: (image: ImageMatch) => string): string {
  let result = '';
  let from = 0;
  for (const image of images) {
    result += line.slice(from, image.start) + replace(image);
    from = image.end;
  }
  return result + line.slice(from);
}

function rewriteTextLine(line: string, images: ImageMatch[], names: ReadonlyMap<string, string>, newline: string): string {
  const prefix = CONTAINER_PREFIX_RE.exec(line)?.[0] ?? '';
  const continuation = prefix.replace(/[^\s>]/g, ' ');
  const leading = /^[ \t]*/.exec(prefix)?.[0] ?? '';
  const imageIndent = prefix.includes('>') ? '' : continuation;
  const output: string[] = [];
  let hasText = false;

  const pushText = (text: string): void => {
    if (!text.trim()) return;
    const content = output.length > 0 ? escapeBlockStart(text.trimStart()) : text;
    if (!hasText && output.length > 0 && /\d/.test(prefix)) output.push('');
    output.push((hasText ? continuation : prefix) + content);
    hasText = true;
  };

  let from = prefix.length;
  for (const image of images) {
    pushText(line.slice(from, image.start).trimEnd());
    output.push((hasText ? imageIndent : prefix.includes('>') ? '' : leading) + assetImage(image.alt, names.get(image.url) ?? ''));
    from = image.end;
  }
  pushText(line.slice(from));
  return output.join(newline);
}

export function linkDownloadedImages(text: string, names: ReadonlyMap<string, string>): string {
  const newline = /\r\n|\n|\r/.exec(text)?.[0] ?? '\n';
  let result = '';
  let from = 0;
  for (const line of linesWithImages(text)) {
    const images = line.images
      .filter(({ url }) => names.has(url))
      .map((image) => ({ ...image, start: image.start - line.start, end: image.end - line.start }));
    if (images.length === 0) continue;
    const rewrite = line.heading ? rewriteHeading : rewriteTextLine;
    result += text.slice(from, line.start) + rewrite(text.slice(line.start, line.end), images, names, newline);
    from = line.end;
  }
  return result + text.slice(from);
}

const EMPTY_LINK_TAIL_RE = /^[ \t]*\]\((?:[^()\\\n\r]|\\.|\([^()\n\r]*\))*\)/;
const EMPHASIS_OPENER_RE = /(?:^|[\s[(])(\*{1,3}|_{1,3}|~~)$/;

function cutImage(line: string, image: ImageMatch, contentStart: number): string {
  let before = line.slice(contentStart, image.start);
  let after = line.slice(image.end);

  for (;;) {
    const linkTail = /(?:^|[^!\\])\[$/.test(before) ? EMPTY_LINK_TAIL_RE.exec(after)?.[0] : undefined;
    const emphasis = EMPHASIS_OPENER_RE.exec(before)?.[1];
    if (linkTail) {
      before = before.slice(0, -1);
      after = after.slice(linkTail.length);
    } else if (emphasis && after.startsWith(emphasis) && !/^[\p{L}\p{N}*_~]/u.test(after.slice(emphasis.length))) {
      before = before.slice(0, -emphasis.length);
      after = after.slice(emphasis.length);
    } else {
      break;
    }
  }

  if (!after.trim()) before = before.trimEnd();
  else if (!before || /[ \t]$/.test(before)) after = after.trimStart();
  return line.slice(0, contentStart) + before + (before ? after : escapeBlockStart(after));
}

function cutImages(line: string, images: ImageMatch[], contentStart: number): string {
  return images.reduceRight((rest, image) => cutImage(rest, image, contentStart), line);
}

function cutFromHeading(line: string, images: ImageMatch[]): string | null {
  const prefix = HEADING_PREFIX_RE.exec(line)?.[0] ?? '';
  const rest = cutImages(line, images, prefix.length);
  if (rest.slice(prefix.length).replace(/[#\s]/g, '')) return rest;
  const title = images.map(({ alt }) => alt.trim()).filter(Boolean).join(' ');
  return title ? prefix + title : null;
}

function cutFromText(line: string, images: ImageMatch[]): string | null {
  const prefix = CONTAINER_PREFIX_RE.exec(line)?.[0] ?? '';
  const rest = cutImages(line, images, prefix.length);
  return rest.slice(prefix.length).trim() ? rest : null;
}

function isBlankLine(line: string): boolean {
  return /^[\s>]*$/.test(line);
}

function indentWidth(line: string): number {
  return (/^[ \t>]*/.exec(line)?.[0] ?? '').replace(/\t/g, '    ').length;
}

export function removeExternalImages(text: string, urls: ReadonlySet<string>): string {
  const cutLines = new Map<number, string | null>();
  for (const line of linesWithImages(text)) {
    const images = line.images
      .filter(({ url }) => urls.has(url))
      .map((image) => ({ ...image, start: image.start - line.start, end: image.end - line.start }));
    if (images.length === 0) continue;
    const cut = line.heading ? cutFromHeading : cutFromText;
    cutLines.set(line.start, cut(text.slice(line.start, line.end), images));
  }
  if (cutLines.size === 0) return text;

  const lines = sourceLines(text);
  const contentOf = ({ start, end }: SourceLine): string => text.slice(start, end);
  const output: string[] = [];
  let itemMarker = '';

  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index];
    const original = contentOf(line);
    const cut = cutLines.get(line.start);
    if (cut !== null) {
      const kept = cut ?? original;
      const newline = text.slice(line.end, lines[index + 1]?.start ?? text.length);
      output.push((itemMarker ? itemMarker + kept.slice(itemMarker.length).trimStart() : kept) + newline);
      itemMarker = '';
      continue;
    }

    const prefix = CONTAINER_PREFIX_RE.exec(original)?.[0] ?? '';
    const marker = itemMarker || (/[^\s>]/.test(prefix) ? prefix : '');
    let next = index + 1;
    while (next < lines.length && isBlankLine(contentOf(lines[next]))) next += 1;
    if (marker && next < lines.length && indentWidth(contentOf(lines[next])) >= marker.length) {
      itemMarker = marker;
      index = next - 1;
      continue;
    }

    itemMarker = '';
    const following = lines[index + 1];
    if (following && !isBlankLine(contentOf(following))) continue;
    if (output.length > 0 && !isBlankLine(output[output.length - 1])) continue;
    if (output.length === 0 || (following && contentOf(following).includes('>'))) index += 1;
    else output.pop();
  }
  return output.join('');
}
