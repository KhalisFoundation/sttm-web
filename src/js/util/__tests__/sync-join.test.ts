import { isSessionGone, joinSyncSession } from '../sync-join';

const reply = (status: number, body?: unknown) =>
  ({
    status,
    ok: status >= 200 && status < 300,
    json: () => (body === undefined ? Promise.reject(new Error('not json')) : Promise.resolve(body)),
  }) as Response;

describe('joinSyncSession', () => {
  const realFetch = global.fetch;
  const noWait = { delays: [1, 1, 1], sleep: () => Promise.resolve() };

  afterEach(() => {
    global.fetch = realFetch;
  });

  it('returns the namespace for an open session', async () => {
    global.fetch = jest.fn().mockResolvedValue(reply(200, { data: { namespaceString: 'ABC-XYZ' } }));
    await expect(joinSyncSession('https://api/', 'ABC-XYZ', noWait)).resolves.toEqual({
      ok: true,
      namespaceString: 'ABC-XYZ',
    });
    expect((global.fetch as jest.Mock).mock.calls[0][0]).toBe('https://api/sync/join/ABC-XYZ');
  });

  it("doesn't retry a code that isn't an open session", async () => {
    global.fetch = jest.fn().mockResolvedValue(reply(440, { error: true, data: { error: 'No such host found.' } }));
    await expect(joinSyncSession('https://api/', 'NOP-NOP', noWait)).resolves.toEqual({ ok: false, reason: 'invalid' });
    expect(global.fetch).toHaveBeenCalledTimes(1);
  });

  it('retries while rate limited, restarting or offline, then joins', async () => {
    global.fetch = jest
      .fn()
      .mockResolvedValueOnce(reply(429))
      .mockResolvedValueOnce(reply(502))
      .mockRejectedValueOnce(new TypeError('Failed to fetch'))
      .mockResolvedValue(reply(200, { data: { namespaceString: 'ABC-XYZ' } }));
    const onRetry = jest.fn();
    const result = await joinSyncSession('https://api/', 'ABC-XYZ', {
      ...noWait,
      delays: [1, 1, 1, 1],
      onRetry,
    });
    expect(result).toEqual({ ok: true, namespaceString: 'ABC-XYZ' });
    expect(onRetry.mock.calls).toEqual([[1], [2], [3]]);
  });

  it('gives up after the last wait', async () => {
    global.fetch = jest.fn().mockResolvedValue(reply(429));
    await expect(joinSyncSession('https://api/', 'ABC-XYZ', noWait)).resolves.toEqual({
      ok: false,
      reason: 'unavailable',
    });
    expect(global.fetch).toHaveBeenCalledTimes(4);
  });

  it('stops when cancelled', async () => {
    global.fetch = jest.fn().mockResolvedValue(reply(429));
    let cancelled = false;
    const result = await joinSyncSession('https://api/', 'ABC-XYZ', {
      ...noWait,
      onRetry: () => (cancelled = true),
      isCancelled: () => cancelled,
    });
    expect(result).toEqual({ ok: false, reason: 'cancelled' });
    expect(global.fetch).toHaveBeenCalledTimes(1);
  });
});

describe('isSessionGone', () => {
  it("is true only for the server's refusal of an ended session", () => {
    expect(isSessionGone(new Error('Invalid namespace'))).toBe(true);
    expect(isSessionGone(new Error('xhr poll error'))).toBe(false);
    expect(isSessionGone(undefined)).toBe(false);
  });
});
