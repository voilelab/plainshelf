import { SEPARATING_ELEMENTS } from '@/utils/safeHtml';

interface TextPiece {
  node: Text;
  start: number;
}

export interface CollectedText {
  text: string;
  pieces: TextPiece[];
}

function isImageSlot(node: Node): boolean {
  return node instanceof Element && node.classList.contains('reader-asset-slot');
}

function isSeparateLine(node: Node): boolean {
  return node instanceof Element &&
    (SEPARATING_ELEMENTS.has(node.tagName) || node.classList.contains('reader-text-line'));
}

export function collectText(root: Node): CollectedText {
  const pieces: TextPiece[] = [];
  let text = '';
  const visit = (node: Node): void => {
    if (node instanceof Text) {
      pieces.push({ node, start: text.length });
      text += node.data;
      return;
    }
    if (isImageSlot(node)) return;
    const separate = isSeparateLine(node);
    if (separate) text += '\n';
    node.childNodes.forEach(visit);
    if (separate) text += '\n';
  };
  visit(root);
  return { text, pieces };
}

function lastPiece(pieces: readonly TextPiece[], contains: (piece: TextPiece) => boolean): TextPiece | undefined {
  for (let index = pieces.length - 1; index >= 0; index -= 1) {
    if (contains(pieces[index])) return pieces[index];
  }
  return undefined;
}

export function rangeOf({ pieces }: CollectedText, start: number, end: number): Range | null {
  const first = lastPiece(pieces, (piece) => piece.start <= start);
  const last = lastPiece(pieces, (piece) => piece.start < end);
  if (!first || !last) return null;
  const range = first.node.ownerDocument.createRange();
  range.setStart(first.node, Math.min(first.node.length, start - first.start));
  range.setEnd(last.node, Math.min(last.node.length, end - last.start));
  return range;
}
