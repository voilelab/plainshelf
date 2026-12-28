import type { ReaderTextBlock } from '@/features/reader/utils/parseReaderBlocks';
import type { ReaderSpacing } from '@/features/reader/composables/useReaderTypography';
import type { ReaderMarkdownBlock } from '@/utils/renderMarkdownBlocks';

const FONT_PX = 20;
const CODE_LINE_PX = 26;
const CODE_PADDING_PX = 24;
const CHARS_PER_LINE = 40;
export const IMAGE_RESERVE_PX = 320;
const EXTERNAL_IMAGE_RESERVE_PX = 170;

const CODE_BLOCK_RE = /<pre class="reader-md-code"><code>([\s\S]*?)<\/code><\/pre>/g;

function wrappedProseHeight(chars: number, spacing: ReaderSpacing): number {
  if (chars <= 0) return 0;
  const lines = Math.max(1, Math.ceil(chars / CHARS_PER_LINE));
  return (lines * spacing.lineHeight + spacing.paragraphGapEm) * FONT_PX;
}

export function estimateMarkdownBlockHeight(
  block: Pick<ReaderMarkdownBlock, 'type' | 'html' | 'images'>,
  spacing: ReaderSpacing
): number {
  let height = block.images.reduce(
    (sum, { kind }) => sum + (kind === 'external' ? EXTERNAL_IMAGE_RESERVE_PX : IMAGE_RESERVE_PX),
    0
  );

  const withoutCode = block.html.replace(CODE_BLOCK_RE, (_match, code: string) => {
    height += code.split('\n').length * CODE_LINE_PX + CODE_PADDING_PX;
    return '';
  });

  const prose = withoutCode.replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
  height += wrappedProseHeight(prose.length, spacing);

  return Math.max(height, spacing.lineHeight * FONT_PX);
}

export function estimateTextBlockHeight(block: ReaderTextBlock, spacing: ReaderSpacing): number {
  return Math.max(wrappedProseHeight(block.text.length, spacing), spacing.lineHeight * FONT_PX);
}

export function markdownBlockWeight(block: Pick<ReaderMarkdownBlock, 'startOffset' | 'endOffset'>): number {
  return block.endOffset - block.startOffset;
}

export function textBlockWeight(block: ReaderTextBlock): number {
  return block.text.length;
}
