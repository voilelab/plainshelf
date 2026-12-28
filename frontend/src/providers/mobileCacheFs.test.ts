import { beforeEach, describe, expect, it, vi } from 'vitest';

const { rmdirMock, writeFileMock } = vi.hoisted(() => ({
  rmdirMock: vi.fn(),
  writeFileMock: vi.fn()
}));

vi.mock('@capacitor/filesystem', () => ({
  Directory: { Data: 'DATA' },
  Encoding: { UTF8: 'utf8' },
  Filesystem: { rmdir: rmdirMock, writeFile: writeFileMock }
}));

const { removeCacheScope, scopeDir, UNSCOPED_DIR_NAME, writeBinaryFile, writeTextFile } =
  await import('./mobileCacheFs');

beforeEach(() => {
  rmdirMock.mockReset().mockResolvedValue(undefined);
  writeFileMock.mockReset().mockResolvedValue({ uri: 'file:///written' });
});

describe('removeCacheScope', () => {
  it('deletes the directory a shelf downloaded into', async () => {
    await removeCacheScope('http://host:20000|main');

    expect(rmdirMock).toHaveBeenCalledWith({
      path: scopeDir('http://host:20000|main'),
      directory: 'DATA',
      recursive: true
    });
  });

  it('refuses an empty scope key rather than wiping the unscoped directory', async () => {
    await removeCacheScope('');

    expect(rmdirMock).not.toHaveBeenCalled();
    expect(scopeDir('')).toContain(UNSCOPED_DIR_NAME);
  });
});

function androidError(code: string, message: string): Error {
  return Object.assign(new Error(message), { code });
}

describe('writing through the plugin', () => {
  const collision = new Error('Current directory does already exist.');

  it('retries a text write once when a concurrent write created the directory', async () => {
    writeFileMock.mockRejectedValueOnce(collision);

    await writeTextFile('plainshelf-cache/scopes/s/books/b/manifest.json', '{}');

    expect(writeFileMock).toHaveBeenCalledTimes(2);
    expect(writeFileMock.mock.calls[1][0]).toEqual(writeFileMock.mock.calls[0][0]);
    expect(writeFileMock.mock.calls[1][0]).toMatchObject({
      path: 'plainshelf-cache/scopes/s/books/b/manifest.json',
      data: '{}',
      directory: 'DATA',
      encoding: 'utf8',
      recursive: true
    });
  });

  it('retries a binary write on the same collision', async () => {
    writeFileMock.mockRejectedValueOnce(collision);

    await writeBinaryFile('plainshelf-cache/scopes/s/books/b/cover', 'AAAA');

    expect(writeFileMock).toHaveBeenCalledTimes(2);
    expect(writeFileMock.mock.calls[1][0]).toMatchObject({
      path: 'plainshelf-cache/scopes/s/books/b/cover',
      data: 'AAAA',
      directory: 'DATA',
      recursive: true
    });
  });

  it('writes once when nothing collides', async () => {
    await writeTextFile('plainshelf-cache/scopes/s/shelf-snapshot.json', '{}');

    expect(writeFileMock).toHaveBeenCalledTimes(1);
  });

  it('propagates any other write failure', async () => {
    writeFileMock.mockRejectedValueOnce(new Error('Quota exceeded'));

    await expect(writeTextFile('plainshelf-cache/scopes/s/x.json', '{}')).rejects.toThrow(
      'Quota exceeded'
    );
    expect(writeFileMock).toHaveBeenCalledTimes(1);
  });

  it('does not retry twice', async () => {
    writeFileMock.mockRejectedValueOnce(collision).mockRejectedValueOnce(collision);

    await expect(writeTextFile('plainshelf-cache/scopes/s/x.json', '{}')).rejects.toThrow(
      'Current directory does already exist.'
    );
    expect(writeFileMock).toHaveBeenCalledTimes(2);
  });

  describe('on Android', () => {
    const missingParent = androidError(
      'OS-PLUG-FILE-0011',
      'Missing parent directory – possibly recursive=false was passed or parent directory creation failed.'
    );

    it('saves both sources written at once into a new directory', async () => {
      const directories = new Set<string>();
      const files = new Map<string, string>();
      writeFileMock.mockImplementation(async ({ path, data }: { path: string; data: string }) => {
        const parent = path.slice(0, path.lastIndexOf('/'));
        if (!directories.has(parent)) {
          await Promise.resolve();
          if (directories.has(parent)) {
            throw missingParent;
          }
          directories.add(parent);
        }
        files.set(path, data);
        return { uri: path };
      });
      const sources = 'plainshelf-cache/scopes/s/books/b/sources';

      await Promise.all([
        writeTextFile(`${sources}/epub`, 'original'),
        writeTextFile(`${sources}/markdown`, 'converted')
      ]);

      expect(files).toEqual(
        new Map([
          [`${sources}/epub`, 'original'],
          [`${sources}/markdown`, 'converted']
        ])
      );
      expect(writeFileMock).toHaveBeenCalledTimes(3);
    });

    it('reports a missing parent that survives the retry', async () => {
      writeFileMock.mockRejectedValue(missingParent);

      await expect(writeTextFile('plainshelf-cache/scopes/s/x.json', '{}')).rejects.toBe(
        missingParent
      );
      expect(writeFileMock).toHaveBeenCalledTimes(2);
    });

    it('does not retry a failure with another code', async () => {
      const noSpace = androidError(
        'OS-PLUG-FILE-0013',
        "'writeFile' failed with: write failed: ENOSPC (No space left on device)"
      );
      writeFileMock.mockRejectedValue(noSpace);

      await expect(writeTextFile('plainshelf-cache/scopes/s/x.json', '{}')).rejects.toBe(noSpace);
      expect(writeFileMock).toHaveBeenCalledTimes(1);
    });
  });
});
