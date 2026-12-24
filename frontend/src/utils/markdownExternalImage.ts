export const EXTERNAL_IMAGE_RE =
  /!\[((?:\\.|[^[\]\\\n\r]|\[[^[\]\n\r]*\])*)\]\([ \t]*(?:<(https?:\/\/[^<>\n\r]+)>|(https?:\/\/(?:\\.|[^\s()\\]|\((?:\\.|[^\s()\\])*\))+))(?:[ \t]+(?:"[^"\n\r]*"|'[^'\n\r]*'|\([^()\n\r]*\)))?[ \t]*\)/i;

const EXTERNAL_IMAGE_LINE_RE = new RegExp(`^${EXTERNAL_IMAGE_RE.source}$`, 'i');

export function externalImageHost(rawUrl: string): string | null {
  try {
    return new URL(rawUrl).host || null;
  } catch {
    return null;
  }
}

export function externalImageAlt(rawLine: string): string | null {
  const match = EXTERNAL_IMAGE_LINE_RE.exec(rawLine.trim());
  return match && externalImageHost(match[2] ?? match[3]) ? match[1].trim() : null;
}
