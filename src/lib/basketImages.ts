/**
 * Fast, parallel, progressive image loader for Basket Story cards.
 *
 * - Races every attempt URL for an item in parallel (first success wins, losers aborted).
 * - Enforces a global concurrency cap (default 6 in-flight loads across all items).
 * - Applies a per-attempt timeout (default 2500ms).
 * - Keeps a positive cache by item id and a session negative cache of failed/timed-out URLs
 *   so dead links are never retried.
 * - Reports progressive Map updates batched with requestAnimationFrame.
 * - Supports idle-time prefetching of upcoming shuffle batches.
 */

export const BASKET_IMAGE_MAX_CONCURRENT = 6;
export const BASKET_IMAGE_TIMEOUT_MS = 2500;

export interface BasketImageAttempt {
  src: string;
  crossOrigin?: 'anonymous';
}

export interface BasketImageItemInput {
  id: string;
  attempts: BasketImageAttempt[];
}

export interface BasketImagesLoadState {
  loadedCount: number;
  totalCount: number;
  isLoading: boolean;
}

export interface AttemptLoadHandle<TImage> {
  promise: Promise<TImage | null>;
  cancel: () => void;
}

export interface BasketImageLoaderOptions<TImage> {
  maxConcurrent?: number;
  timeoutMs?: number;
  loadAttempt: (attempt: BasketImageAttempt) => AttemptLoadHandle<TImage>;
  decode?: (img: TImage) => Promise<void>;
  prepare?: (img: TImage) => void;
  scheduleFrame?: (cb: () => void) => () => void;
  scheduleIdle?: (cb: () => void) => () => void;
  setTimeoutFn?: (cb: () => void, ms: number) => ReturnType<typeof setTimeout>;
  clearTimeoutFn?: (handle: ReturnType<typeof setTimeout>) => void;
}

export interface LoadBatchOptions<TImage> {
  onUpdate?: (
    images: Map<string, TImage | null>,
    state: BasketImagesLoadState
  ) => void;
  isCancelled?: () => boolean;
}

export interface LoadBatchResult<TImage> {
  readyPromise: Promise<Map<string, TImage | null>>;
  cancel: () => void;
}

interface CacheEntry<TImage> {
  fingerprint: string;
  image: TImage;
}

interface QueueTask {
  cancelled: boolean;
  start: () => void;
}

function defaultScheduleFrame(cb: () => void): () => void {
  if (typeof window !== 'undefined' && typeof window.requestAnimationFrame === 'function') {
    const id = window.requestAnimationFrame(cb);
    return () => window.cancelAnimationFrame(id);
  }
  const timer = setTimeout(cb, 0);
  return () => clearTimeout(timer);
}

function defaultScheduleIdle(cb: () => void): () => void {
  if (typeof window !== 'undefined') {
    const w = window as Window & {
      requestIdleCallback?: (fn: () => void, opts?: {timeout?: number}) => number;
      cancelIdleCallback?: (id: number) => void;
    };
    if (typeof w.requestIdleCallback === 'function') {
      const id = w.requestIdleCallback(cb, {timeout: 800});
      return () => {
        if (typeof w.cancelIdleCallback === 'function') {
          w.cancelIdleCallback(id);
        }
      };
    }
  }
  const timer = setTimeout(cb, 150);
  return () => clearTimeout(timer);
}

function makeFingerprint(attempts: BasketImageAttempt[]): string {
  return attempts.map((a) => `${a.crossOrigin ?? ''}:${a.src}`).join('|');
}

export interface BasketImageLoader<TImage> {
  loadBatch: (
    items: BasketImageItemInput[],
    options?: LoadBatchOptions<TImage>
  ) => LoadBatchResult<TImage>;
  prefetchBatches: (
    batches: BasketImageItemInput[][],
    isCancelled?: () => boolean
  ) => () => void;
  isCached: (itemId: string) => boolean;
  isPreferredForBasket: (
    itemId: string,
    attempts: BasketImageAttempt[]
  ) => boolean;
  hasFailedUrl: (url: string) => boolean;
  hasKnownGoodUrl: (url: string) => boolean;
  getCached: (itemId: string) => TImage | null;
  clearPositiveCache: () => void;
  clearAllCaches: () => void;
  readonly activeInFlightCount: number;
  readonly negativeCacheSize: number;
  readonly positiveCacheSize: number;
}

export function createBasketImageLoader<TImage>(
  options: BasketImageLoaderOptions<TImage>
): BasketImageLoader<TImage> {
  const maxConcurrent = Math.max(
    1,
    Math.floor(options.maxConcurrent ?? BASKET_IMAGE_MAX_CONCURRENT)
  );
  const timeoutMs = Math.max(
    1,
    Math.floor(options.timeoutMs ?? BASKET_IMAGE_TIMEOUT_MS)
  );
  const scheduleFrame = options.scheduleFrame ?? defaultScheduleFrame;
  const scheduleIdle = options.scheduleIdle ?? defaultScheduleIdle;
  const setTimeoutFn =
    options.setTimeoutFn ?? ((cb: () => void, ms: number) => setTimeout(cb, ms));
  const clearTimeoutFn =
    options.clearTimeoutFn ?? ((handle: ReturnType<typeof setTimeout>) => clearTimeout(handle));

  const positiveCache = new Map<string, CacheEntry<TImage>>();
  const negativeCache = new Set<string>();
  const knownGoodUrls = new Set<string>();

  let activeInFlight = 0;
  const queue: QueueTask[] = [];

  const pumpQueue = (): void => {
    while (activeInFlight < maxConcurrent && queue.length > 0) {
      const next = queue.shift();
      if (!next || next.cancelled) continue;
      activeInFlight += 1;
      next.start();
    }
  };

  const runAttemptQueued = (
    attempt: BasketImageAttempt,
    shouldSkip: () => boolean,
    onAbortRegister: (cancelFn: () => void) => void
  ): Promise<{img: TImage | null; aborted: boolean; timedOut: boolean}> => {
    return new Promise((resolve) => {
      if (shouldSkip()) {
        resolve({img: null, aborted: true, timedOut: false});
        return;
      }

      let finished = false;
      let started = false;
      let released = false;
      let handle: AttemptLoadHandle<TImage> | null = null;
      let timer: ReturnType<typeof setTimeout> | null = null;

      const releaseSlot = () => {
        if (started && !released) {
          released = true;
          activeInFlight = Math.max(0, activeInFlight - 1);
          pumpQueue();
        }
      };

      const finish = (
        img: TImage | null,
        aborted: boolean,
        timedOut: boolean
      ) => {
        if (finished) return;
        finished = true;
        if (timer !== null) {
          clearTimeoutFn(timer);
          timer = null;
        }
        releaseSlot();
        resolve({img, aborted, timedOut});
      };

      const task: QueueTask = {
        cancelled: false,
        start: () => {
          if (finished || task.cancelled || shouldSkip()) {
            // Slot was incremented right before start(); release immediately.
            started = true;
            finish(null, true, false);
            return;
          }
          started = true;

          timer = setTimeoutFn(() => {
            if (finished) return;
            try {
              handle?.cancel();
            } catch {
              // ignore cancel error
            }
            finish(null, false, true);
          }, timeoutMs);

          try {
            handle = options.loadAttempt(attempt);
          } catch {
            finish(null, false, false);
            return;
          }

          handle.promise.then(
            (img) => {
              finish(img, false, false);
            },
            () => {
              finish(null, false, false);
            }
          );
        },
      };

      onAbortRegister(() => {
        task.cancelled = true;
        if (finished) return;
        if (started) {
          try {
            handle?.cancel();
          } catch {
            // ignore cancel error
          }
        }
        finish(null, true, false);
      });

      queue.push(task);
      pumpQueue();
    });
  };

  const raceItemAttempts = (
    item: BasketImageItemInput,
    isAborted: () => boolean,
    registerCancel: (fn: () => void) => void
  ): Promise<TImage | null> => {
    const fingerprint = makeFingerprint(item.attempts);
    const cached = positiveCache.get(item.id);
    if (cached && cached.fingerprint === fingerprint) {
      return Promise.resolve(cached.image);
    }

    const candidates = item.attempts.filter((a) => a.src && !negativeCache.has(a.src));
    if (candidates.length === 0) {
      return Promise.resolve(null);
    }

    return new Promise((resolve) => {
      let winnerFound = false;
      let remaining = candidates.length;
      const attemptCancels: Array<() => void> = [];

      const cancelAllAttempts = () => {
        for (const fn of attemptCancels) {
          fn();
        }
      };

      registerCancel(() => {
        if (!winnerFound) {
          winnerFound = true;
          cancelAllAttempts();
          resolve(null);
        }
      });

      for (const attempt of candidates) {
        void runAttemptQueued(
          attempt,
          () => winnerFound || isAborted() || negativeCache.has(attempt.src),
          (fn) => attemptCancels.push(fn)
        ).then(async ({img, aborted}) => {
          if (winnerFound || isAborted()) {
            return;
          }

          if (img !== null) {
            winnerFound = true;
            cancelAllAttempts();
            knownGoodUrls.add(attempt.src);
            if (options.decode) {
              try {
                await options.decode(img);
              } catch {
                // Keep loaded image even if decode rejects in older browsers
              }
            }
            if (isAborted()) {
              resolve(null);
              return;
            }
            if (options.prepare) {
              try {
                options.prepare(img);
              } catch {
                // Ignore cutout/colour warm failure
              }
            }
            positiveCache.set(item.id, {fingerprint, image: img});
            resolve(img);
            return;
          }

          if (!aborted) {
            negativeCache.add(attempt.src);
          }

          remaining -= 1;
          if (remaining <= 0 && !winnerFound) {
            resolve(null);
          }
        });
      }
    });
  };

  const loadBatch = (
    items: BasketImageItemInput[],
    loadOpts?: LoadBatchOptions<TImage>
  ): LoadBatchResult<TImage> => {
    const activeMap = new Map<string, TImage | null>();
    const totalCount = items.length;
    let loadedCount = 0;
    let batchCancelled = false;
    let cancelPendingFrame: (() => void) | null = null;
    const itemCancels: Array<() => void> = [];

    const isAborted = () => batchCancelled || Boolean(loadOpts?.isCancelled?.());

    const emitNow = () => {
      if (isAborted()) return;
      loadOpts?.onUpdate?.(new Map(activeMap), {
        loadedCount,
        totalCount,
        isLoading: loadedCount < totalCount,
      });
    };

    const scheduleEmit = () => {
      if (isAborted() || !loadOpts?.onUpdate) return;
      if (cancelPendingFrame) return;
      cancelPendingFrame = scheduleFrame(() => {
        cancelPendingFrame = null;
        emitNow();
      });
    };

    const cancel = () => {
      batchCancelled = true;
      if (cancelPendingFrame) {
        cancelPendingFrame();
        cancelPendingFrame = null;
      }
      for (const fn of itemCancels) {
        fn();
      }
    };

    if (totalCount === 0) {
      emitNow();
      return {
        readyPromise: Promise.resolve(new Map()),
        cancel,
      };
    }

    const uncachedItems: BasketImageItemInput[] = [];
    for (const item of items) {
      const fp = makeFingerprint(item.attempts);
      const cached = positiveCache.get(item.id);
      if (cached && cached.fingerprint === fp) {
        activeMap.set(item.id, cached.image);
        loadedCount += 1;
        continue;
      }
      const viable = item.attempts.some((a) => a.src && !negativeCache.has(a.src));
      if (!viable) {
        activeMap.set(item.id, null);
        loadedCount += 1;
        continue;
      }
      uncachedItems.push(item);
    }

    // Immediately emit cached/pruned state so shuffled-in cached photos show on frame 0
    // and removed items disappear right away.
    emitNow();

    if (uncachedItems.length === 0) {
      return {
        readyPromise: Promise.resolve(new Map(activeMap)),
        cancel,
      };
    }

    const readyPromise = Promise.all(
      uncachedItems.map((item) =>
        raceItemAttempts(
          item,
          isAborted,
          (fn) => itemCancels.push(fn)
        ).then((img) => {
          if (isAborted()) return;
          activeMap.set(item.id, img);
          loadedCount += 1;
          scheduleEmit();
        })
      )
    ).then(() => {
      if (cancelPendingFrame) {
        cancelPendingFrame();
        cancelPendingFrame = null;
      }
      if (!isAborted()) {
        emitNow();
      }
      return new Map(activeMap);
    });

    return {readyPromise, cancel};
  };

  const prefetchBatches = (
    batches: BasketImageItemInput[][],
    isCancelled?: () => boolean
  ): (() => void) => {
    let cancelled = false;
    let cancelIdle: (() => void) | null = null;
    let activeBatchCancel: (() => void) | null = null;
    const queueBatches = batches.filter((b) => b.length > 0);

    const stop = () => {
      cancelled = true;
      cancelIdle?.();
      cancelIdle = null;
      activeBatchCancel?.();
      activeBatchCancel = null;
    };

    const runNext = () => {
      if (cancelled || isCancelled?.() || queueBatches.length === 0) return;
      const batch = queueBatches.shift()!;
      const res = loadBatch(batch, {
        isCancelled: () => cancelled || Boolean(isCancelled?.()),
      });
      activeBatchCancel = res.cancel;
      void res.readyPromise.then(() => {
        activeBatchCancel = null;
        if (cancelled || isCancelled?.() || queueBatches.length === 0) return;
        cancelIdle = scheduleIdle(runNext);
      });
    };

    if (queueBatches.length > 0) {
      cancelIdle = scheduleIdle(runNext);
    }

    return stop;
  };

  return {
    loadBatch,
    prefetchBatches,
    isCached: (itemId) => positiveCache.has(itemId),
    isPreferredForBasket: (itemId, attempts) =>
      positiveCache.has(itemId) ||
      attempts.some((a) => Boolean(a.src) && knownGoodUrls.has(a.src)),
    hasFailedUrl: (url) => negativeCache.has(url),
    hasKnownGoodUrl: (url) => knownGoodUrls.has(url),
    getCached: (itemId) => positiveCache.get(itemId)?.image ?? null,
    clearPositiveCache: () => {
      positiveCache.clear();
    },
    clearAllCaches: () => {
      positiveCache.clear();
      negativeCache.clear();
      knownGoodUrls.clear();
    },
    get activeInFlightCount() {
      return activeInFlight;
    },
    get negativeCacheSize() {
      return negativeCache.size;
    },
    get positiveCacheSize() {
      return positiveCache.size;
    },
  };
}

/**
 * Create a browser-backed HTMLImageElement loader that keeps CORS/proxy logic
 * intact, decodes winners off the main thread, and warms cutout + colour caches.
 */
export function createBrowserBasketImageLoader(
  prepare?: (img: HTMLImageElement) => void
): BasketImageLoader<HTMLImageElement> {
  return createBasketImageLoader<HTMLImageElement>({
    maxConcurrent: BASKET_IMAGE_MAX_CONCURRENT,
    timeoutMs: BASKET_IMAGE_TIMEOUT_MS,
    loadAttempt: (attempt) => {
      if (typeof Image === 'undefined') {
        return {
          promise: Promise.resolve(null),
          cancel: () => undefined,
        };
      }
      const img = new Image();
      if (attempt.crossOrigin) {
        img.crossOrigin = attempt.crossOrigin;
      }
      img.decoding = 'async';
      let settled = false;
      let resolver: ((v: HTMLImageElement | null) => void) | null = null;

      const finish = (value: HTMLImageElement | null) => {
        if (settled) return;
        settled = true;
        img.onload = null;
        img.onerror = null;
        resolver?.(value);
        resolver = null;
      };

      const promise = new Promise<HTMLImageElement | null>((resolve) => {
        resolver = resolve;
        img.onload = () => {
          if (img.naturalWidth > 0 && img.naturalHeight > 0) {
            finish(img);
          } else {
            finish(null);
          }
        };
        img.onerror = () => finish(null);
        img.src = attempt.src;
      });

      return {
        promise,
        cancel: () => {
          if (settled) return;
          img.onload = null;
          img.onerror = null;
          // Clear src to stop active network fetch for losing attempt URLs
          img.src = '';
          finish(null);
        },
      };
    },
    decode: async (img) => {
      if (typeof img.decode === 'function') {
        await img.decode();
      }
    },
    prepare,
  });
}
