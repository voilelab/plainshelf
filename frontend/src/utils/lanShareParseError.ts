export function lanShareParseErrorKey(cause: unknown): string {
  const message = cause instanceof Error ? cause.message : '';
  return message.includes('unsupported QR version') ? 'mobileQR.unsupportedVersion' : 'mobileQR.invalid';
}
