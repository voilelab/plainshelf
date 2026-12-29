const JACKET_TONE_COUNT = 8;

export function jacketTone(bookId: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < bookId.length; i += 1) {
    hash = Math.imul(hash ^ bookId.charCodeAt(i), 0x01000193);
  }
  return ((hash >>> 0) % JACKET_TONE_COUNT) + 1;
}

const TRAILING_VOLUME =
  /[\s_-]*((?:第\s*)?[\d〇零一二三四五六七八九十百]+(?:\.\d+)?\s*[卷冊册集部]|\b(?:vol(?:ume)?\.?|#)\s*\d+(?:\.\d+)?|[（(]\s*(?:[上中下]|\d+(?:\.\d+)?)\s*[)）]|(?<=\s)\d{1,3}(?:\.\d+)?)\s*$/iu;

export function splitTitleVolume(title: string): { name: string; volume: string } {
  const match = TRAILING_VOLUME.exec(title);
  const name = match ? title.slice(0, match.index).trim() : '';
  return match && name ? { name, volume: match[1].trim() } : { name: title.trim(), volume: '' };
}
