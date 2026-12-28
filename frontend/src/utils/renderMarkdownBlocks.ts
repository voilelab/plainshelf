import MarkdownIt from 'markdown-it';
import { BOOK_TEXT_MARKDOWN_OPTIONS } from './safeHtml';
import {
  updateMarkdownFenceState,
  type MarkdownFenceState
} from './markdownLineSyntax';
import {
  assetImageFromMarkdownLine,
  rewriteImageLines,
  type MarkdownAssetImage
} from './markdownAssetImages';
import { externalImageAlt } from './markdownExternalImage';

type ReaderImage = (MarkdownAssetImage & { kind: 'asset' }) | { kind: 'external'; alt: string };

export type ReaderMarkdownAsset = ReaderImage & {
  token: string;
  startOffset: number;
  endOffset: number;
};

type ReaderMarkdownHtmlBlock = {
  type: 'html';
  html: string;
  images: ReaderMarkdownAsset[];
  startOffset: number;
  endOffset: number;
};

export type ReaderMarkdownBlock = ReaderMarkdownHtmlBlock;

const markdown = new MarkdownIt(BOOK_TEXT_MARKDOWN_OPTIONS);

markdown.disable(['link', 'autolink']);

type RenderTokens = Parameters<typeof markdown.renderer.renderToken>[0];

function renderToken(tokens: RenderTokens, index: number): string {
  return markdown.renderer.renderToken(tokens, index, markdown.options);
}

interface ReaderMarkdownEnvironment {
  [key: string]: unknown;
  [key: symbol]: unknown;
  assetTokenPrefix: string;
  images: ReaderMarkdownAsset[];
  imageSources: string[];
}

function readerEnvironment(env: unknown): ReaderMarkdownEnvironment {
  if (
    env &&
    typeof env === 'object' &&
    typeof Reflect.get(env, 'assetTokenPrefix') === 'string' &&
    Array.isArray(Reflect.get(env, 'images')) &&
    Array.isArray(Reflect.get(env, 'imageSources'))
  ) {
    return env as ReaderMarkdownEnvironment;
  }
  return { assetTokenPrefix: '', images: [], imageSources: [] };
}

function restoreImageSources(text: string, env: ReaderMarkdownEnvironment): string {
  if (!env.assetTokenPrefix || !text.includes(env.assetTokenPrefix)) return text;
  return env.imageSources.reduceRight(
    (restored, source, index) => restored.replace(`![](${env.assetTokenPrefix}${index})`, () => source),
    text
  );
}

function assetFromToken(
  rawSrc: string | number | null,
  env: ReaderMarkdownEnvironment
): ReaderMarkdownAsset | null {
  const src = rawSrc === null ? '' : String(rawSrc);
  if (!env.assetTokenPrefix || !src.startsWith(env.assetTokenPrefix)) return null;
  const index = Number(src.slice(env.assetTokenPrefix.length));
  return Number.isInteger(index) ? env.images[index] ?? null : null;
}

function paragraphContainsOnlyAsset(
  tokens: RenderTokens,
  index: number,
  env: ReaderMarkdownEnvironment,
  inlineOffset: -1 | 1
): boolean {
  const inline = tokens[index + inlineOffset];
  const children = inline?.type === 'inline' ? inline.children : null;
  if (!children || children.length !== 1 || children[0].type !== 'image') return false;
  return assetFromToken(children[0].attrGet('src'), env) !== null;
}

markdown.renderer.rules.heading_open = (tokens, index) => {
  const sourceLevel = Number(tokens[index].tag.slice(1));
  tokens[index].tag = sourceLevel === 1 ? 'h2' : sourceLevel === 2 ? 'h3' : 'h4';
  tokens[index].attrSet(
    'class',
    sourceLevel === 1 ? 'reader-md-h1' : sourceLevel === 2 ? 'reader-md-h2' : 'reader-md-h3'
  );
  return renderToken(tokens, index);
};

markdown.renderer.rules.heading_close = (tokens, index) => {
  const sourceLevel = Number(tokens[index].tag.slice(1));
  tokens[index].tag = sourceLevel === 1 ? 'h2' : sourceLevel === 2 ? 'h3' : 'h4';
  return renderToken(tokens, index);
};

markdown.renderer.rules.paragraph_open = (tokens, index, _options, env) => {
  if (paragraphContainsOnlyAsset(tokens, index, readerEnvironment(env), 1)) return '';
  tokens[index].attrJoin('class', 'reader-text-block');
  return renderToken(tokens, index);
};

markdown.renderer.rules.paragraph_close = (tokens, index, _options, env) =>
  paragraphContainsOnlyAsset(tokens, index, readerEnvironment(env), -1) ? '' : renderToken(tokens, index);

markdown.renderer.rules.blockquote_open = (tokens, index) => {
  tokens[index].attrJoin('class', 'reader-text-block reader-text-quote');
  return renderToken(tokens, index);
};

for (const rule of ['bullet_list_open', 'ordered_list_open'] as const) {
  markdown.renderer.rules[rule] = (tokens, index) => {
    tokens[index].attrJoin('class', 'reader-md-list');
    return renderToken(tokens, index);
  };
}

markdown.renderer.rules.fence = (tokens, index) => {
  const content = markdown.utils.escapeHtml(tokens[index].content);
  return `<pre class="reader-md-code"><code>${content}</code></pre>\n`;
};

markdown.renderer.rules.code_block = markdown.renderer.rules.fence;

markdown.renderer.rules.code_inline = (tokens, index, _options, env) => {
  const content = restoreImageSources(tokens[index].content, readerEnvironment(env));
  return `<code class="reader-md-inline-code">${markdown.utils.escapeHtml(content)}</code>`;
};

markdown.renderer.rules.hr = () => '<hr class="reader-md-hr">\n';

markdown.renderer.rules.image = (tokens, index, _options, rawEnv) => {
  const env = readerEnvironment(rawEnv);
  const token = tokens[index];
  const rawSrc = token.attrGet('src');
  const src = rawSrc === null ? '' : String(rawSrc);
  const asset = assetFromToken(rawSrc, env);
  if (asset) {
    return `<span class="reader-asset-slot" title="${markdown.utils.escapeHtml(asset.token)}"></span>`;
  }

  return markdown.utils.escapeHtml(`![${token.content}](${src})`);
};

function readerImageFromLine(rawLine: string): ReaderImage | null {
  const asset = assetImageFromMarkdownLine(rawLine);
  if (asset) return { kind: 'asset', ...asset };
  const alt = externalImageAlt(rawLine);
  return alt === null ? null : { kind: 'external', alt };
}

const PLOT_MARKER_LINE_RE = /^\s*<\/?plot(?:\s[^>]*)?>\s*$/i;

function renderHtmlBlock(
  source: string,
  env: ReaderMarkdownEnvironment
): Pick<ReaderMarkdownHtmlBlock, 'html' | 'images'> | null {
  if (!source.trim()) return null;
  const html = markdown.render(source, env);
  if (!html.trim()) return null;
  const images = env.images.filter((image) => html.includes(`title="${image.token}"`));
  return { html, images };
}

export const READER_BLOCK_CHAR_BUDGET = 2000;
export const READER_BLOCK_LINE_BUDGET = 80;

interface RenderChunk {
  text: string;
  startLine: number;
}

function splitSourceIntoRenderChunks(
  source: string,
  env: ReaderMarkdownEnvironment
): RenderChunk[] {
  const lines = source.split('\n');
  const blocks: Array<{ start: number; end: number }> = [];
  for (const token of markdown.parse(source, env)) {
    if (token.level === 0 && token.map && token.nesting !== -1) {
      blocks.push({ start: token.map[0], end: token.map[1] });
    }
  }
  if (blocks.length <= 1) {
    return [{ text: source, startLine: 0 }];
  }

  const chunks: RenderChunk[] = [];
  let start = -1;
  let end = 0;
  let chars = 0;
  let lineCount = 0;

  const flush = (): void => {
    if (start < 0) return;
    chunks.push({ text: lines.slice(start, end).join('\n'), startLine: start });
    start = -1;
    chars = 0;
    lineCount = 0;
  };

  for (const block of blocks) {
    if (start < 0) start = block.start;
    end = block.end;
    chars += lines.slice(block.start, block.end).join('\n').length;
    lineCount += block.end - block.start;
    if (chars >= READER_BLOCK_CHAR_BUDGET || lineCount >= READER_BLOCK_LINE_BUDGET) {
      flush();
    }
  }
  flush();
  return chunks;
}

let assetDocumentSerial = 0;

function nextAssetTokenPrefix(): string {
  assetDocumentSerial = (assetDocumentSerial + 1) % Number.MAX_SAFE_INTEGER;
  return `plainshelf-reader-asset-${assetDocumentSerial}-`;
}

function removePlotMarkers(source: string): string {
  let fence: MarkdownFenceState | null = null;
  return source.split(/\r?\n/).map((line) => {
    const transition = updateMarkdownFenceState(line, fence);
    const canRemove = !fence && !transition.boundary;
    if (transition.boundary) fence = transition.state;
    return canRemove && PLOT_MARKER_LINE_RE.test(line) ? '' : line;
  }).join('\n');
}

function sourceLineStarts(source: string): number[] {
  const starts = [0];
  for (const match of source.matchAll(/\r?\n/g)) {
    starts.push(match.index + match[0].length);
  }
  return starts;
}

function nextContentOffset(source: string, from: number): number {
  const skipped = source.slice(from).search(/\S/);
  return skipped < 0 ? source.length : from + skipped;
}

export function renderMarkdownBlocks(source: string): ReaderMarkdownBlock[] {
  if (!source.trim()) return [];

  const lineStarts = sourceLineStarts(source);
  const sourceLines = source.split(/\r?\n/);
  const lineStart = (line: number): number => lineStarts[Math.min(line, lineStarts.length - 1)];
  const imageLines: number[] = [];
  const assetTokenPrefix = nextAssetTokenPrefix();
  const rewritten = rewriteImageLines(source, readerImageFromLine, (_image, index, rawLine, lineIndex) => {
    imageLines[index] = lineIndex;
    const indent = rawLine.match(/^[ \t]*/)?.[0] ?? '';
    return `${indent}![](${assetTokenPrefix}${index})`;
  });
  const images = rewritten.images.map((image, index) => {
    const line = imageLines[index];
    const lineEnd = lineStart(line) + sourceLines[line].length;
    return {
      ...image,
      token: `${assetTokenPrefix}${index}`,
      startOffset: lineStart(line),
      endOffset: nextContentOffset(source, lineEnd)
    };
  });
  const imageSources = imageLines.map((line) => sourceLines[line].trim());
  const env: ReaderMarkdownEnvironment = { assetTokenPrefix, images, imageSources };
  const prepared = removePlotMarkers(rewritten.text);

  const rendered: Array<Pick<ReaderMarkdownHtmlBlock, 'html' | 'images'> & { startOffset: number }> = [];
  for (const chunk of splitSourceIntoRenderChunks(prepared, env)) {
    // markdown-it 15.0.2 mutates env.references while parsing reference definitions.
    const block = renderHtmlBlock(chunk.text, { assetTokenPrefix, images, imageSources });
    if (block) {
      rendered.push({ ...block, startOffset: rendered.length === 0 ? 0 : lineStart(chunk.startLine) });
    }
  }
  return rendered.map((block, index) => ({
    type: 'html',
    ...block,
    endOffset: rendered[index + 1]?.startOffset ?? source.length
  }));
}
