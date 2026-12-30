export const CHUNK_RELOAD_STORAGE_KEY = 'gb_chunk_reload_at';
export const CHUNK_RELOAD_COOLDOWN_MS = 60_000;

export interface MinimalStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export interface UpdatableRegistration {
  update?: () => Promise<unknown>;
}

const CHUNK_ERROR_PATTERNS = [
  /failed to fetch dynamically imported module/i,
  /error loading dynamically imported module/i,
  /importing a module script failed/i,
  /loading chunk [\w-]+ failed/i,
  /loading css chunk [\w-]+ failed/i,
  /chunkloaderror/i,
  /unable to preload css for/i,
  /failed to load module script.*text\/html/i,
];

/**
 * Returns true when an error comes from a failed lazy-loaded JS/CSS chunk
 * (commonly after a new deploy removes old hashed asset files).
 */
export function isChunkLoadError(errorOrMessage: unknown): boolean {
  const message =
    typeof errorOrMessage === 'string'
      ? errorOrMessage
      : errorOrMessage instanceof Error
        ? `${errorOrMessage.name}: ${errorOrMessage.message}`
        : errorOrMessage && typeof errorOrMessage === 'object' && 'message' in errorOrMessage
          ? String((errorOrMessage as {message?: unknown}).message ?? '')
          : '';
  if (!message) return false;
  return CHUNK_ERROR_PATTERNS.some((re) => re.test(message));
}

export function getChunkErrorMessage(isOffline: boolean): {
  title: string;
  message: string;
} {
  if (isOffline) {
    return {
      title: 'Check your connection',
      message:
        'Check your connection and try again to load this screen. Your saved list is safe on this device.',
    };
  }
  return {
    title: 'A new version is available',
    message:
      'A new version is available. Reload to continue with the latest updates. Your saved list is safe on this device.',
  };
}

function getDefaultSessionStorage(): MinimalStorage | null {
  try {
    if (typeof window !== 'undefined' && window.sessionStorage) {
      return window.sessionStorage;
    }
  } catch {
    return null;
  }
  return null;
}

/**
 * Guards automatic chunk-error reloads using a timestamp in sessionStorage so
 * the app cannot reload more than once per minute. Never touches localStorage
 * or IndexedDB. Returns false if sessionStorage is unavailable/blocked to
 * prevent infinite reload loops.
 */
export function shouldReloadForChunkError(
  storage: MinimalStorage | null | undefined = getDefaultSessionStorage(),
  nowMs: number = Date.now()
): boolean {
  if (!storage) return false;
  try {
    const raw = storage.getItem(CHUNK_RELOAD_STORAGE_KEY);
    if (raw !== null && raw !== '') {
      const lastAt = Number(raw);
      if (
        Number.isFinite(lastAt) &&
        nowMs - lastAt >= 0 &&
        nowMs - lastAt < CHUNK_RELOAD_COOLDOWN_MS
      ) {
        return false;
      }
    }
    storage.setItem(CHUNK_RELOAD_STORAGE_KEY, String(nowMs));
    return true;
  } catch {
    return false;
  }
}

export interface UpdateAndReloadOptions {
  storage?: MinimalStorage | null;
  nowMs?: number;
  force?: boolean;
  updateTimeoutMs?: number;
  getRegistrations?: () => Promise<readonly UpdatableRegistration[]>;
  reload?: () => void;
}

/**
 * Triggers service worker registration updates and performs a full page reload.
 * Respects the 1-minute sessionStorage reload guard unless `force` is true.
 * Never clears localStorage or IndexedDB.
 */
export async function updateServiceWorkersAndReload(
  options: UpdateAndReloadOptions = {}
): Promise<boolean> {
  const {
    storage = getDefaultSessionStorage(),
    nowMs = Date.now(),
    force = false,
    updateTimeoutMs = 1500,
    getRegistrations = () => {
      if (
        typeof navigator !== 'undefined' &&
        'serviceWorker' in navigator &&
        typeof navigator.serviceWorker.getRegistrations === 'function'
      ) {
        return navigator.serviceWorker.getRegistrations();
      }
      return Promise.resolve([]);
    },
    reload = () => {
      if (typeof window !== 'undefined') {
        window.location.reload();
      }
    },
  } = options;

  if (!force && !shouldReloadForChunkError(storage, nowMs)) {
    return false;
  }

  try {
    const updateAll = (async () => {
      const regs = await getRegistrations();
      await Promise.allSettled(
        regs.map((reg) =>
          typeof reg.update === 'function' ? reg.update() : Promise.resolve()
        )
      );
    })();
    if (updateTimeoutMs > 0) {
      let timer: ReturnType<typeof setTimeout> | undefined;
      const timeout = new Promise<void>((resolve) => {
        timer = setTimeout(resolve, updateTimeoutMs);
      });
      await Promise.race([updateAll, timeout]);
      if (timer !== undefined) clearTimeout(timer);
    } else {
      await updateAll;
    }
  } catch {
    // Proceed with reload even if SW update check fails (e.g. offline)
  }

  reload();
  return true;
}

/**
 * Checks all registered service workers for updates (e.g. when a long-open tab
 * becomes visible again). Swallows errors safely when offline.
 */
export async function checkServiceWorkerUpdates(
  getRegistrations?: () => Promise<readonly UpdatableRegistration[]>
): Promise<void> {
  try {
    const loader =
      getRegistrations ??
      (() => {
        if (
          typeof navigator !== 'undefined' &&
          'serviceWorker' in navigator &&
          typeof navigator.serviceWorker.getRegistrations === 'function'
        ) {
          return navigator.serviceWorker.getRegistrations();
        }
        return Promise.resolve([]);
      });
    const regs = await loader();
    await Promise.allSettled(
      regs.map((reg) =>
        typeof reg.update === 'function' ? reg.update() : Promise.resolve()
      )
    );
  } catch {
    // Ignore offline / transient update check failures
  }
}
