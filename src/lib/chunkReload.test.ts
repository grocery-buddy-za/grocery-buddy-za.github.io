import assert from 'node:assert/strict';
import test from 'node:test';
import {
  CHUNK_RELOAD_COOLDOWN_MS,
  CHUNK_RELOAD_STORAGE_KEY,
  checkServiceWorkerUpdates,
  getChunkErrorMessage,
  isChunkLoadError,
  shouldReloadForChunkError,
  updateServiceWorkersAndReload,
  type MinimalStorage,
} from './chunkReload';

function createMemoryStorage(initial: Record<string, string> = {}): MinimalStorage & {
  data: Map<string, string>;
} {
  const data = new Map<string, string>(Object.entries(initial));
  return {
    data,
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => {
      data.set(key, value);
    },
  };
}

test('isChunkLoadError detects Vite, Safari, Firefox, and Webpack dynamic import errors', () => {
  assert.equal(
    isChunkLoadError('Failed to fetch dynamically imported module: /assets/SpecialsView-xxxx.js'),
    true
  );
  assert.equal(isChunkLoadError(new TypeError('Importing a module script failed.')), true);
  assert.equal(isChunkLoadError('error loading dynamically imported module'), true);
  assert.equal(isChunkLoadError('Loading chunk 42 failed.'), true);
  assert.equal(isChunkLoadError('Loading CSS chunk main-abc failed.'), true);
  assert.equal(isChunkLoadError('Unable to preload CSS for /assets/OrderView-123.css'), true);
  assert.equal(isChunkLoadError(Object.assign(new Error('nope'), {name: 'ChunkLoadError'})), true);
  assert.equal(
    isChunkLoadError(
      'Failed to load module script: Expected a JavaScript module script but the server responded with a MIME type of "text/html".'
    ),
    true
  );
  assert.equal(isChunkLoadError('Cannot read properties of undefined'), false);
  assert.equal(isChunkLoadError('Missing or insufficient permissions'), false);
  assert.equal(isChunkLoadError(''), false);
});

test('getChunkErrorMessage avoids raw URLs and distinguishes offline vs new deploy', () => {
  const online = getChunkErrorMessage(false);
  assert.equal(online.title, 'A new version is available');
  assert.doesNotMatch(online.message, /\.js|\/assets\//i);

  const offline = getChunkErrorMessage(true);
  assert.equal(offline.title, 'Check your connection');
  assert.doesNotMatch(offline.message, /\.js|\/assets\//i);
});

test('shouldReloadForChunkError enforces a 1-minute cooldown in sessionStorage', () => {
  const storage = createMemoryStorage();
  const t0 = 1_700_000_000_000;

  // First failure records timestamp and allows reload
  assert.equal(shouldReloadForChunkError(storage, t0), true);
  assert.equal(storage.getItem(CHUNK_RELOAD_STORAGE_KEY), String(t0));

  // Second failure within 60s is blocked
  assert.equal(shouldReloadForChunkError(storage, t0 + 10_000), false);
  assert.equal(shouldReloadForChunkError(storage, t0 + CHUNK_RELOAD_COOLDOWN_MS - 1), false);
  assert.equal(storage.getItem(CHUNK_RELOAD_STORAGE_KEY), String(t0));

  // Failure at or after 60s allows another reload and updates timestamp
  const tLater = t0 + CHUNK_RELOAD_COOLDOWN_MS;
  assert.equal(shouldReloadForChunkError(storage, tLater), true);
  assert.equal(storage.getItem(CHUNK_RELOAD_STORAGE_KEY), String(tLater));
});

test('shouldReloadForChunkError allows reload if timestamp is invalid and fails safe if storage throws', () => {
  const bad = createMemoryStorage({[CHUNK_RELOAD_STORAGE_KEY]: 'not-a-number'});
  assert.equal(shouldReloadForChunkError(bad, 1000), true);
  assert.equal(bad.getItem(CHUNK_RELOAD_STORAGE_KEY), '1000');

  // If sessionStorage is null or throws (restricted mode), do not loop endlessly
  assert.equal(shouldReloadForChunkError(null, 1000), false);
  const throwing: MinimalStorage = {
    getItem: () => {
      throw new Error('SecurityError');
    },
    setItem: () => {
      throw new Error('QuotaExceededError');
    },
  };
  assert.equal(shouldReloadForChunkError(throwing, 1000), false);
});

test('updateServiceWorkersAndReload updates SW before reloading and respects reload guard', async () => {
  const storage = createMemoryStorage();
  const events: string[] = [];
  const t0 = 1_700_000_000_000;

  const first = await updateServiceWorkersAndReload({
    storage,
    nowMs: t0,
    updateTimeoutMs: 0,
    getRegistrations: async () => [
      {
        update: async () => {
          events.push('sw-update');
        },
      },
    ],
    reload: () => {
      events.push('reload');
    },
  });
  assert.equal(first, true);
  assert.deepEqual(events, ['sw-update', 'reload']);

  // Blocked inside 1-minute cooldown
  const second = await updateServiceWorkersAndReload({
    storage,
    nowMs: t0 + 5_000,
    updateTimeoutMs: 0,
    getRegistrations: async () => [
      {
        update: async () => {
          events.push('sw-update-2');
        },
      },
    ],
    reload: () => {
      events.push('reload-2');
    },
  });
  assert.equal(second, false);
  assert.deepEqual(events, ['sw-update', 'reload']);

  // Explicit user click (force: true) bypasses cooldown and reloads after SW update
  const forced = await updateServiceWorkersAndReload({
    storage,
    nowMs: t0 + 6_000,
    force: true,
    updateTimeoutMs: 0,
    getRegistrations: async () => [
      {
        update: async () => {
          events.push('sw-update-forced');
        },
      },
    ],
    reload: () => {
      events.push('reload-forced');
    },
  });
  assert.equal(forced, true);
  assert.deepEqual(events, ['sw-update', 'reload', 'sw-update-forced', 'reload-forced']);
});

test('updateServiceWorkersAndReload still reloads if SW update rejects', async () => {
  const storage = createMemoryStorage();
  let reloaded = false;
  const ok = await updateServiceWorkersAndReload({
    storage,
    nowMs: 1_700_000_000_000,
    updateTimeoutMs: 0,
    getRegistrations: async () => [
      {
        update: async () => {
          throw new Error('Network offline');
        },
      },
    ],
    reload: () => {
      reloaded = true;
    },
  });
  assert.equal(ok, true);
  assert.equal(reloaded, true);
});

test('checkServiceWorkerUpdates calls update safely on all registrations', async () => {
  let updatedCount = 0;
  await checkServiceWorkerUpdates(async () => [
    {
      update: async () => {
        updatedCount += 1;
      },
    },
    {
      update: async () => {
        throw new Error('Transient error');
      },
    },
    {
      update: async () => {
        updatedCount += 1;
      },
    },
  ]);
  assert.equal(updatedCount, 2);
});
