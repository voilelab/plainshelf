export class ServerUnreachableError extends Error {
  constructor(cause?: unknown) {
    super('The server is unreachable', { cause });
    this.name = 'ServerUnreachableError';
  }
}
