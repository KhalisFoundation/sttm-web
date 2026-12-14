// Joining a Sangat Sync / Bani Controller session, shared by /sync and /control.

// Waits between tries while the sync server is busy or unreachable: about two
// minutes in all, then the caller shows its error.
export const SYNC_RETRY_DELAYS_MS = [1000, 2000, 4000, 8000, 15000, 30000, 30000, 30000];

export type SyncJoinResult =
  | { ok: true; namespaceString: string }
  // The code isn't an open session (mistyped, or the desktop ended it).
  | { ok: false; reason: 'invalid' }
  // Still busy or unreachable after every retry, or cancelled.
  | { ok: false; reason: 'unavailable' | 'cancelled' };

export interface SyncJoinOptions {
  // Called before each wait, with the attempt number (1 = first retry).
  onRetry?: (attempt: number) => void;
  // Stops retrying (the page was left, or another code was entered).
  isCancelled?: () => boolean;
  delays?: number[];
  sleep?: (ms: number) => Promise<void>;
}

const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

// 429 (too many joins from this network, e.g. a whole hall on one Wi-Fi at
// once) and 5xx (a restart or deploy) pass; so does a network error.
const worthRetrying = (status: number) => status === 429 || status >= 500;

// Asked with credentials, so the browser keeps the cookie the answer sets: it
// leads this device's socket to the server copy holding the session, when the
// API runs on several. A server that answers "*" (older API versions) makes
// the browser refuse a credentialed request, so that one is asked again
// without; a real network error fails both ways and is retried as before.
const ask = async (url: string) => {
  try {
    return await fetch(url, { credentials: 'include' });
  } catch {
    return fetch(url);
  }
};

export async function joinSyncSession(
  baseUrl: string,
  code: string,
  { onRetry, isCancelled = () => false, delays = SYNC_RETRY_DELAYS_MS, sleep = wait }: SyncJoinOptions = {},
): Promise<SyncJoinResult> {
  for (let attempt = 0; ; attempt++) {
    if (isCancelled()) return { ok: false, reason: 'cancelled' };
    try {
      const res = await ask(`${baseUrl}sync/join/${encodeURIComponent(code)}`);
      if (!worthRetrying(res.status)) {
        const body = await res.json().catch(() => undefined);
        const namespaceString = !body?.error ? body?.data?.namespaceString : undefined;
        if (namespaceString) return { ok: true, namespaceString };
        return { ok: false, reason: 'invalid' };
      }
    } catch {
      // Offline, DNS, CORS on an error page, or the server restarting.
    }
    if (attempt >= delays.length) return { ok: false, reason: 'unavailable' };
    onRetry?.(attempt + 1);
    await sleep(delays[attempt]);
  }
}

// Sockets start on websocket, and fall back to polling only where websockets
// are blocked. Polling needs every request of a connection to reach the same
// server copy, which a cross-site page can't promise once the API runs on
// several copies. With credentials, so the session's cookie (see `ask`) goes
// with polling requests too; websocket handshakes always carry it.
export const SYNC_SOCKET_OPTIONS = { transports: ['websocket', 'polling'], tryAllTransports: true, withCredentials: true };

// The server refuses a socket for a session that has ended with this message.
export const isSessionGone = (error: unknown) =>
  (error as { message?: string } | undefined)?.message === 'Invalid namespace';
