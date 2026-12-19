export interface SwrStoredEntry<T = unknown> {
  storedAt: number;
  freshUntil: number;
  response: T;
}

const SWR_PREFIX = 'isip_swr_v2:';
const SWR_EVENT_NAME = 'isip:swr-updated';
const MAX_ENTRY_CHARS = 1_200_000;
const MAX_STALE_AGE_MS = 12 * 60 * 60 * 1000; // 12 jam maksimal toleransi cache stale-while-revalidate

function fullStorageKey(scope: string, key: string): string {
  return `${SWR_PREFIX}${scope}:${key}`;
}

export function readSwrEntry<T>(scope: string, key: string): SwrStoredEntry<T> | null {
  if (typeof window === 'undefined' || !window.localStorage) return null;
  try {
    const raw = window.localStorage.getItem(fullStorageKey(scope, key));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as SwrStoredEntry<T> | null;
    if (!parsed || typeof parsed !== 'object' || typeof parsed.storedAt !== 'number') {
      return null;
    }
    if (Date.now() - parsed.storedAt > MAX_STALE_AGE_MS) {
      window.localStorage.removeItem(fullStorageKey(scope, key));
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function writeSwrEntry<T>(scope: string, key: string, freshTtlMs: number, response: T): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    const now = Date.now();
    const payload: SwrStoredEntry<T> = {
      storedAt: now,
      freshUntil: now + freshTtlMs,
      response,
    };
    const serialized = JSON.stringify(payload);
    if (serialized.length > MAX_ENTRY_CHARS) return;

    const storageKey = fullStorageKey(scope, key);
    try {
      window.localStorage.setItem(storageKey, serialized);
    } catch {
      // Bersihkan entri SWR lama apabila kuota localStorage penuh, lalu coba tulis ulang sekali
      clearAllSwrEntries();
      try {
        window.localStorage.setItem(storageKey, serialized);
      } catch {
        // Abaikan jika browser dalam mode privat tanpa kuota tulis
      }
    }
  } catch {
    // Abaikan error serialisasi
  }
}

export function clearSwrScope(scope?: string): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    const prefix = scope ? `${SWR_PREFIX}${scope}:` : SWR_PREFIX;
    const keysToDelete: string[] = [];
    for (let i = 0; i < window.localStorage.length; i += 1) {
      const k = window.localStorage.key(i);
      if (k && k.startsWith(prefix)) {
        keysToDelete.push(k);
      }
    }
    keysToDelete.forEach((k) => window.localStorage.removeItem(k));
  } catch {
    // Abaikan error akses storage
  }
}

export function clearAllSwrEntries(): void {
  clearSwrScope();
}

export function notifySwrUpdate(cacheKey: string): void {
  if (typeof window === 'undefined') return;
  try {
    window.dispatchEvent(new CustomEvent(SWR_EVENT_NAME, { detail: { key: cacheKey } }));
  } catch {
    // Abaikan jika lingkungan non-browser
  }
}

export function subscribeSwrUpdates(listener: (cacheKey: string) => void): () => void {
  if (typeof window === 'undefined') return () => {};
  const handler = (event: Event) => {
    const custom = event as CustomEvent<{ key?: string }>;
    if (custom?.detail?.key) {
      listener(custom.detail.key);
    }
  };
  window.addEventListener(SWR_EVENT_NAME, handler);
  return () => window.removeEventListener(SWR_EVENT_NAME, handler);
}
