import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const { isMobileRuntimeMock } = vi.hoisted(() => ({
  isMobileRuntimeMock: vi.fn()
}));

vi.mock('@/platform/runtime', () => ({
  isMobileRuntime: isMobileRuntimeMock
}));

const storage = new Map<string, string>();
Object.defineProperty(globalThis, 'window', {
  configurable: true,
  writable: true,
  value: {
    localStorage: {
      getItem: (key: string) => storage.get(key) ?? null,
      setItem: (key: string, value: string) => void storage.set(key, value),
      removeItem: (key: string) => void storage.delete(key)
    }
  }
});

const { ApiError, fetchFile, fetchJson, InterruptedDownloadError, NetworkError, setActiveShelfID, setApiTransport, setIncidentReporter } = await import('./client');
const { reportIncident, useErrorIncident } = await import('@/composables/useErrorIncident');
const { incident: shownIncident, dismissIncident } = useErrorIncident();
setIncidentReporter(reportIncident);

const SHELF = 'main';

function okResponse(): Response {
  return new Response(null, { status: 204 });
}

describe('assertWritableRequest', () => {
  let fetchMock: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    isMobileRuntimeMock.mockReset();
    isMobileRuntimeMock.mockReturnValue(false);
    (window as unknown as { __PLAINSHELF_READ_ONLY__?: boolean }).__PLAINSHELF_READ_ONLY__ = false;
    setActiveShelfID(SHELF);

    fetchMock = vi.fn().mockResolvedValue(okResponse());
    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  describe('in the mobile shell', () => {
    beforeEach(() => {
      isMobileRuntimeMock.mockReturnValue(true);
    });

    it('allows reads', async () => {
      await fetchJson(`/api/shelves/${SHELF}/books`);
      expect(fetchMock).toHaveBeenCalledOnce();
    });

    it.each([
      ['metadata edit', `/api/shelves/${SHELF}/books/abc`, 'PATCH'],
      ['cover upload', `/api/shelves/${SHELF}/books/abc/cover`, 'PUT'],
      ['cover removal', `/api/shelves/${SHELF}/books/abc/cover`, 'DELETE'],
      ['move to trash', `/api/shelves/${SHELF}/books/abc/trash`, 'POST'],
      ['import', `/api/shelves/${SHELF}/books/import`, 'POST'],
      ['create folder', `/api/shelves/${SHELF}/folders/fiction`, 'POST'],
      ['delete folder', `/api/shelves/${SHELF}/folders/fiction`, 'DELETE'],
      ['empty trash', `/api/shelves/${SHELF}/trash/empty`, 'POST'],
      ['batch operation', `/api/shelves/${SHELF}/book-batches`, 'POST'],
      ['server setting', '/api/setting/cover_to_jpg', 'POST'],
      ['reading activity', `/api/shelves/${SHELF}/reading_activity`, 'POST']
    ])('rejects %s', async (_label, path, method) => {
      await expect(fetchJson(path, { method })).rejects.toThrow(ApiError);
      expect(fetchMock).not.toHaveBeenCalled();
    });
  });

  describe('in the mobile shell on a local shelf', () => {
    const transport = vi.fn();

    beforeEach(() => {
      isMobileRuntimeMock.mockReturnValue(true);
      transport.mockReset().mockResolvedValue(okResponse());
      setApiTransport({ fetch: transport, allowMobileWrites: true });
    });

    afterEach(() => {
      setApiTransport({ fetch: (...args) => fetch(...args), allowMobileWrites: false });
    });

    it('sends writes through the local transport', async () => {
      await fetchJson(`/api/shelves/${SHELF}/books/abc`, { method: 'PATCH' });
      expect(transport).toHaveBeenCalledOnce();
      expect(fetchMock).not.toHaveBeenCalled();
    });

    it('still honours a read-only server flag', async () => {
      (window as unknown as { __PLAINSHELF_READ_ONLY__?: boolean }).__PLAINSHELF_READ_ONLY__ = true;
      await expect(fetchJson(`/api/shelves/${SHELF}/books/abc`, { method: 'PATCH' })).rejects.toThrow(ApiError);
      expect(transport).not.toHaveBeenCalled();
    });
  });

  describe('outside the mobile shell', () => {
    it('allows writes when the server is writable', async () => {
      await fetchJson(`/api/shelves/${SHELF}/books/abc`, { method: 'PATCH' });
      expect(fetchMock).toHaveBeenCalledOnce();
    });

    it('still rejects every write when the server is read-only', async () => {
      (window as unknown as { __PLAINSHELF_READ_ONLY__?: boolean }).__PLAINSHELF_READ_ONLY__ = true;

      await expect(
        fetchJson(`/api/shelves/${SHELF}/books/abc`, { method: 'PATCH' })
      ).rejects.toThrow(ApiError);
      expect(fetchMock).not.toHaveBeenCalled();
    });
  });

  describe('a POST that writes nothing', () => {
    it('is allowed against a read-only server', async () => {
      (window as unknown as { __PLAINSHELF_READ_ONLY__?: boolean }).__PLAINSHELF_READ_ONLY__ = true;

      await fetchJson(`/api/shelves/${SHELF}/scans`, { method: 'POST' }, { readOnlySafe: true });
      expect(fetchMock).toHaveBeenCalledOnce();
    });

    it('is allowed from the mobile shell', async () => {
      isMobileRuntimeMock.mockReturnValue(true);

      await fetchJson(`/api/shelves/${SHELF}/scans`, { method: 'POST' }, { readOnlySafe: true });
      expect(fetchMock).toHaveBeenCalledOnce();
    });

    it('does not exempt a request that omits the flag', async () => {
      (window as unknown as { __PLAINSHELF_READ_ONLY__?: boolean }).__PLAINSHELF_READ_ONLY__ = true;

      await expect(
        fetchJson(`/api/shelves/${SHELF}/scans`, { method: 'POST' })
      ).rejects.toThrow(ApiError);
      expect(fetchMock).not.toHaveBeenCalled();
    });
  });
});

describe('error responses', () => {
  let fetchMock: ReturnType<typeof vi.fn>;

  function errorResponse(
    body: string,
    contentType: string,
    status = 404,
    extraHeaders: Record<string, string> = {}
  ): Response {
    return new Response(body, {
      status,
      headers: { 'Content-Type': contentType, ...extraHeaders }
    });
  }

  async function failedRequest(res: Response): Promise<InstanceType<typeof ApiError>> {
    fetchMock.mockResolvedValue(res);
    try {
      await fetchJson(`/api/shelves/${SHELF}/books/abc`);
    } catch (err) {
      return err as InstanceType<typeof ApiError>;
    }
    throw new Error('request unexpectedly succeeded');
  }

  beforeEach(() => {
    isMobileRuntimeMock.mockReset();
    isMobileRuntimeMock.mockReturnValue(false);
    (window as unknown as { __PLAINSHELF_READ_ONLY__?: boolean }).__PLAINSHELF_READ_ONLY__ = false;
    setActiveShelfID(SHELF);
    dismissIncident();

    fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('shows the envelope message and keeps the code', async () => {
    const err = await failedRequest(
      errorResponse(
        '{"error":{"code":"BOOK_NOT_FOUND","message":"book not found"}}\n',
        'application/json; charset=utf-8'
      )
    );

    expect(err.message).toBe('book not found');
    expect(err.code).toBe('BOOK_NOT_FOUND');
    expect(err.status).toBe(404);
  });

  it('keeps the entries an envelope lists', async () => {
    const err = await failedRequest(
      errorResponse(
        '{"error":{"code":"FOLDER_NOT_EMPTY","message":"folder is not empty","entries":[".DS_Store","child/"]}}\n',
        'application/json; charset=utf-8'
      )
    );

    expect(err.entries).toEqual(['.DS_Store', 'child/']);
  });

  it('keeps the params an envelope carries', async () => {
    const err = await failedRequest(
      errorResponse(
        '{"error":{"code":"IMPORT_FILE_TOO_LARGE","message":"too large","params":{"limit_mb":"100"}}}\n',
        'application/json; charset=utf-8'
      )
    );

    expect(err.params).toEqual({ limit_mb: '100' });
  });

  it('names the rejected origin and allowed_origins for a forbidden origin', async () => {
    const message =
      'origin http://192.168.1.50:20000 is not in app_conf.security.allowed_origins; add it there and restart the server';
    const err = await failedRequest(
      errorResponse(
        JSON.stringify({
          error: { code: 'FORBIDDEN_ORIGIN', message, entries: ['http://192.168.1.50:20000'] }
        }),
        'application/json; charset=utf-8',
        403
      )
    );

    expect(err.message).toBe(message);
    expect(err.code).toBe('FORBIDDEN_ORIGIN');
    expect(err.entries).toEqual(['http://192.168.1.50:20000']);
  });

  it('falls back to the raw text for a plain-text refusal', async () => {
    const err = await failedRequest(errorResponse('shelf not found', 'text/plain; charset=utf-8'));

    expect(err.message).toBe('shelf not found');
    expect(err.code).toBeUndefined();
  });

  it('falls back to the raw text for JSON that is not an envelope', async () => {
    const err = await failedRequest(
      errorResponse('{"taskchain_id":"abc"}', 'application/json; charset=utf-8', 409)
    );

    expect(err.message).toBe('{"taskchain_id":"abc"}');
    expect(err.code).toBeUndefined();
  });

  it('falls back to the status line when the body is empty', async () => {
    const err = await failedRequest(errorResponse('', 'text/plain; charset=utf-8', 502));

    expect(err.message).toContain('502');
    expect(err.code).toBeUndefined();
  });

  it('keeps message human for every body shape', async () => {
    const bodies = [
      ['{"error":{"code":"BOOK_NOT_FOUND","message":"book not found"}}', 'book not found'],
      ['shelf not found', 'shelf not found'],
      ['{"taskchain_id":"abc"}', '{"taskchain_id":"abc"}']
    ] as const;

    for (const [body, expected] of bodies) {
      const err = await failedRequest(errorResponse(body, 'application/json; charset=utf-8'));
      expect(err.message).toBe(expected);
    }
  });

  it('reads the incident out of the envelope', async () => {
    const err = await failedRequest(
      errorResponse(
        '{"error":{"code":"INTERNAL","message":"could not read book","incident":"K7MQ4XZB"}}\n',
        'application/json; charset=utf-8',
        500
      )
    );

    expect(err.incident).toBe('K7MQ4XZB');
    expect(shownIncident.value).toBe('K7MQ4XZB');
  });

  it('falls back to the request-ID header for a plain-text failure', async () => {
    const err = await failedRequest(
      errorResponse('could not read cover', 'text/plain; charset=utf-8', 500, {
        'X-Request-Id': 'ABCD2345'
      })
    );

    expect(err.message).toBe('could not read cover');
    expect(err.incident).toBe('ABCD2345');
    expect(shownIncident.value).toBe('ABCD2345');
  });

  it('keeps but does not raise the reference of a 4xx refusal', async () => {
    const err = await failedRequest(
      errorResponse(
        '{"error":{"code":"FOLDER_NOT_EMPTY","message":"folder is not empty","incident":"K7MQ4XZB"}}',
        'application/json; charset=utf-8',
        409
      )
    );

    expect(err.incident).toBe('K7MQ4XZB');
    expect(shownIncident.value).toBe('');
  });

  it('leaves the incident unset when neither the body nor the header names one', async () => {
    const err = await failedRequest(errorResponse('shelf not found', 'text/plain; charset=utf-8'));

    expect(err.incident).toBeUndefined();
    expect(shownIncident.value).toBe('');
  });

  it('does not raise a reference for a refusal the server calls transient', async () => {
    const err = await failedRequest(
      errorResponse(
        '{"error":{"code":"SHELF_INITIALIZING","message":"shelf is initializing","incident":"K7MQ4XZB"}}',
        'application/json; charset=utf-8',
        503,
        { 'Retry-After': '3' }
      )
    );

    expect(err.incident).toBe('K7MQ4XZB');
    expect(shownIncident.value).toBe('');
  });

  it('does not raise a reference when the shelf source is unreachable', async () => {
    const err = await failedRequest(
      errorResponse(
        '{"error":{"code":"SOURCE_UNAVAILABLE","message":"the shelf source is unavailable","incident":"AQFKZ5AJ"}}',
        'application/json; charset=utf-8',
        503
      )
    );

    expect(err.incident).toBe('AQFKZ5AJ');
    expect(shownIncident.value).toBe('');
  });

  it('raises a reference for a body that is not valid JSON at a 2xx', async () => {
    fetchMock.mockResolvedValue(
      new Response('not json', {
        status: 200,
        headers: { 'Content-Type': 'application/json', 'X-Request-Id': 'ABCD2345' }
      })
    );

    await expect(fetchJson(`/api/shelves/${SHELF}/books`)).rejects.toMatchObject({
      message: 'Invalid JSON response from server.',
      incident: 'ABCD2345'
    });
    expect(shownIncident.value).toBe('ABCD2345');
  });
});

describe('accepted non-2xx statuses', () => {
  let fetchMock: ReturnType<typeof vi.fn>;

  function jsonResponse(body: string, status: number): Response {
    return new Response(body, {
      status,
      headers: { 'Content-Type': 'application/json; charset=utf-8' }
    });
  }

  beforeEach(() => {
    isMobileRuntimeMock.mockReset();
    isMobileRuntimeMock.mockReturnValue(false);
    (window as unknown as { __PLAINSHELF_READ_ONLY__?: boolean }).__PLAINSHELF_READ_ONLY__ = false;
    setActiveShelfID(SHELF);

    fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('accepts the running chain a 409 reports', async () => {
    fetchMock.mockResolvedValue(jsonResponse('{"taskchain_id":"chain-1"}', 409));

    const res = await fetchJson<{ taskchain_id: string }>(
      `/api/shelves/${SHELF}/book-batches`,
      { method: 'POST' },
      { acceptStatuses: [409] }
    );

    expect(res.taskchain_id).toBe('chain-1');
  });

  it('rejects an error envelope arriving at an accepted status', async () => {
    fetchMock.mockResolvedValue(
      jsonResponse(
        '{"error":{"code":"SHELF_READ_ONLY","message":"shelf is opened read-only"}}\n',
        409
      )
    );

    const err = await fetchJson(
      `/api/shelves/${SHELF}/book-batches`,
      { method: 'POST' },
      { acceptStatuses: [409] }
    ).then(
      () => null,
      (e: unknown) => e as InstanceType<typeof ApiError>
    );

    expect(err).toBeInstanceOf(ApiError);
    expect(err?.code).toBe('SHELF_READ_ONLY');
    expect(err?.status).toBe(409);
    expect(err?.message).toBe('shelf is opened read-only');
  });

  it('leaves a 2xx envelope-shaped payload alone', async () => {
    fetchMock.mockResolvedValue(jsonResponse('{"error":{"code":"X","message":"y"}}', 200));

    const res = await fetchJson<{ error: { code: string } }>(`/api/shelves/${SHELF}/books`);

    expect(res.error.code).toBe('X');
  });
});

describe('a request with an explicit target', () => {
  const transport = vi.fn();
  const fetchMock = vi.fn();

  beforeEach(() => {
    transport.mockReset().mockResolvedValue(okResponse());
    fetchMock.mockReset().mockResolvedValue(okResponse());
    vi.stubGlobal('fetch', fetchMock);
    setApiTransport({ fetch: transport, allowMobileWrites: false });
    (window as unknown as { plainshelf?: unknown }).plainshelf = { getApiToken: async () => 'active-token' };
  });

  afterEach(() => {
    setApiTransport({ fetch: (...args) => fetch(...args), allowMobileWrites: false });
    delete (window as unknown as { plainshelf?: unknown }).plainshelf;
    vi.unstubAllGlobals();
  });

  it('goes to that server with its token, bypassing the active transport', async () => {
    await fetchJson('/api/shelves', undefined, { target: { apiBase: 'http://other:20000/', token: 'probe' } });

    expect(transport).not.toHaveBeenCalled();
    expect(fetchMock).toHaveBeenCalledOnce();
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('http://other:20000/api/shelves');
    expect(new Headers(init.headers).get('X-PlainShelf-Token')).toBe('probe');
  });
});

describe('fetchFile', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('tells a download that broke off from a server that never answered', async () => {
    const cut = new ReadableStream({ start: (controller) => controller.error(new TypeError('network error')) });
    vi.stubGlobal('fetch', vi.fn()
      .mockResolvedValueOnce(new Response(cut))
      .mockRejectedValueOnce(new TypeError('Failed to fetch')));

    await expect(fetchFile('/api/package.zip')).rejects.toBeInstanceOf(InterruptedDownloadError);
    await expect(fetchFile('/api/package.zip')).rejects.toBeInstanceOf(NetworkError);
  });
});
