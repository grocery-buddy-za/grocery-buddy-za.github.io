import assert from 'node:assert/strict';
import test from 'node:test';
import {
  type AttemptLoadHandle,
  type BasketImageAttempt,
  type BasketImagesLoadState,
  createBasketImageLoader,
} from './basketImages';

interface MockImg {
  src: string;
}

function createDeferredLoader(
  behavior: Record<
    string,
    {
      delayMs?: number;
      succeed?: boolean;
      neverSettle?: boolean;
    }
  >
) {
  let inFlight = 0;
  let maxObservedInFlight = 0;
  const startedUrls: string[] = [];
  const cancelledUrls: string[] = [];
  const pendingTimers: ReturnType<typeof setTimeout>[] = [];

  const loadAttempt = (attempt: BasketImageAttempt): AttemptLoadHandle<MockImg> => {
    inFlight += 1;
    maxObservedInFlight = Math.max(maxObservedInFlight, inFlight);
    startedUrls.push(attempt.src);
    const spec = behavior[attempt.src] ?? {delayMs: 10, succeed: true};
    let done = false;
    let resolveFn: ((v: MockImg | null) => void) | null = null;
    let timer: ReturnType<typeof setTimeout> | null = null;

    const finish = (v: MockImg | null) => {
      if (done) return;
      done = true;
      inFlight = Math.max(0, inFlight - 1);
      if (timer) clearTimeout(timer);
      resolveFn?.(v);
    };

    const promise = new Promise<MockImg | null>((resolve) => {
      resolveFn = resolve;
      if (spec.neverSettle) return;
      timer = setTimeout(() => {
        finish(spec.succeed === false ? null : {src: attempt.src});
      }, spec.delayMs ?? 10);
      pendingTimers.push(timer);
    });

    return {
      promise,
      cancel: () => {
        if (!done) {
          cancelledUrls.push(attempt.src);
          finish(null);
        }
      },
    };
  };

  return {
    loadAttempt,
    startedUrls,
    cancelledUrls,
    get maxObservedInFlight() {
      return maxObservedInFlight;
    },
    cleanup: () => {
      for (const t of pendingTimers) clearTimeout(t);
    },
  };
}

test('race picks first success in parallel and cancels slower losing attempts', async () => {
  const mock = createDeferredLoader({
    'https://slow.example/a.jpg': {delayMs: 80, succeed: true},
    'https://fast.example/a.jpg': {delayMs: 5, succeed: true},
    'https://dead.example/a.jpg': {delayMs: 2, succeed: false},
  });
  const prepared: string[] = [];
  const decoded: string[] = [];

  const loader = createBasketImageLoader<MockImg>({
    loadAttempt: mock.loadAttempt,
    decode: async (img) => {
      decoded.push(img.src);
    },
    prepare: (img) => {
      prepared.push(img.src);
    },
    scheduleFrame: (cb) => {
      cb();
      return () => undefined;
    },
    timeoutMs: 200,
  });

  try {
    const res = loader.loadBatch([
      {
        id: 'item-a',
        attempts: [
          {src: 'https://slow.example/a.jpg'},
          {src: 'https://fast.example/a.jpg'},
          {src: 'https://dead.example/a.jpg'},
        ],
      },
    ]);
    const finalMap = await res.readyPromise;
    assert.equal(finalMap.get('item-a')?.src, 'https://fast.example/a.jpg');
    assert.deepEqual(decoded, ['https://fast.example/a.jpg']);
    assert.deepEqual(prepared, ['https://fast.example/a.jpg']);
    assert.ok(mock.cancelledUrls.includes('https://slow.example/a.jpg'));
    assert.equal(loader.hasFailedUrl('https://dead.example/a.jpg'), true);
    // Cancelled loser must NOT be added to negative cache
    assert.equal(loader.hasFailedUrl('https://slow.example/a.jpg'), false);
    assert.equal(loader.isCached('item-a'), true);
    assert.equal(loader.hasKnownGoodUrl('https://fast.example/a.jpg'), true);
  } finally {
    mock.cleanup();
  }
});

test('negative cache skips dead URLs on subsequent batches and respects timeout', async () => {
  const mock = createDeferredLoader({
    'https://dead.example/x.jpg': {delayMs: 5, succeed: false},
    'https://hang.example/x.jpg': {neverSettle: true},
    'https://good.example/x.jpg': {delayMs: 25, succeed: true},
  });

  const loader = createBasketImageLoader<MockImg>({
    loadAttempt: mock.loadAttempt,
    scheduleFrame: (cb) => {
      cb();
      return () => undefined;
    },
    timeoutMs: 40,
  });

  try {
    const r1 = loader.loadBatch([
      {
        id: 'item-dead',
        attempts: [
          {src: 'https://dead.example/x.jpg'},
          {src: 'https://hang.example/x.jpg'},
        ],
      },
    ]);
    const map1 = await r1.readyPromise;
    assert.equal(map1.get('item-dead'), null);
    assert.equal(loader.hasFailedUrl('https://dead.example/x.jpg'), true);
    assert.equal(loader.hasFailedUrl('https://hang.example/x.jpg'), true);

    const startedBefore = mock.startedUrls.length;
    const r2 = loader.loadBatch([
      {
        id: 'item-dead',
        attempts: [
          {src: 'https://dead.example/x.jpg'},
          {src: 'https://hang.example/x.jpg'},
        ],
      },
    ]);
    const map2 = await r2.readyPromise;
    assert.equal(map2.get('item-dead'), null);
    // Dead URLs were never retried
    assert.equal(mock.startedUrls.length, startedBefore);

    // If a good fallback exists, dead URLs are skipped and good URL runs
    const r3 = loader.loadBatch([
      {
        id: 'item-mixed',
        attempts: [
          {src: 'https://dead.example/x.jpg'},
          {src: 'https://good.example/x.jpg'},
        ],
      },
    ]);
    const map3 = await r3.readyPromise;
    assert.equal(map3.get('item-mixed')?.src, 'https://good.example/x.jpg');
    assert.equal(
      mock.startedUrls.filter((u) => u === 'https://dead.example/x.jpg').length,
      1
    );
  } finally {
    mock.cleanup();
  }
});

test('progressive updates arrive as items resolve, stale entries drop on shuffle, and concurrency stays <= 6', async () => {
  const mock = createDeferredLoader({
    'https://img/1.jpg': {delayMs: 5, succeed: true},
    'https://img/2.jpg': {delayMs: 25, succeed: true},
    'https://img/3.jpg': {delayMs: 55, succeed: true},
    'https://img/4.jpg': {delayMs: 10, succeed: true},
    'https://img/5.jpg': {delayMs: 15, succeed: true},
    'https://img/6.jpg': {delayMs: 10, succeed: true},
    'https://img/7.jpg': {delayMs: 10, succeed: true},
    'https://img/8.jpg': {delayMs: 10, succeed: true},
  });

  const loader = createBasketImageLoader<MockImg>({
    maxConcurrent: 6,
    loadAttempt: mock.loadAttempt,
    scheduleFrame: (cb) => {
      cb();
      return () => undefined;
    },
    timeoutMs: 200,
  });

  try {
    const snapshots: Array<{keys: string[]; state: BasketImagesLoadState}> = [];
    const batch1 = loader.loadBatch(
      [
        {id: '1', attempts: [{src: 'https://img/1.jpg'}]},
        {id: '2', attempts: [{src: 'https://img/2.jpg'}]},
        {id: '3', attempts: [{src: 'https://img/3.jpg'}]},
        {id: '4', attempts: [{src: 'https://img/4.jpg'}]},
        {id: '5', attempts: [{src: 'https://img/5.jpg'}]},
        {id: '6', attempts: [{src: 'https://img/6.jpg'}]},
        {id: '7', attempts: [{src: 'https://img/7.jpg'}]},
        {id: '8', attempts: [{src: 'https://img/8.jpg'}]},
      ],
      {
        onUpdate: (map, state) => {
          snapshots.push({keys: Array.from(map.keys()).sort(), state});
        },
      }
    );

    const final1 = await batch1.readyPromise;
    assert.equal(final1.size, 8);
    assert.ok(mock.maxObservedInFlight <= 6, `max in-flight was ${mock.maxObservedInFlight}`);
    // Should have observed intermediate progressive updates before 8/8
    assert.ok(
      snapshots.some((s) => s.state.isLoading && s.state.loadedCount > 0 && s.state.loadedCount < 8),
      `Expected progressive loading snapshots, got ${JSON.stringify(snapshots)}`
    );
    assert.equal(snapshots[snapshots.length - 1]?.state.isLoading, false);
    assert.equal(snapshots[snapshots.length - 1]?.state.loadedCount, 8);

    // Shuffle to subset containing only items 1 and 2 — items 3..8 must be dropped from active Map
    let shuffledKeys: string[] = [];
    const batch2 = loader.loadBatch(
      [
        {id: '1', attempts: [{src: 'https://img/1.jpg'}]},
        {id: '2', attempts: [{src: 'https://img/2.jpg'}]},
      ],
      {
        onUpdate: (map) => {
          shuffledKeys = Array.from(map.keys()).sort();
        },
      }
    );
    const final2 = await batch2.readyPromise;
    assert.deepEqual(Array.from(final2.keys()).sort(), ['1', '2']);
    assert.deepEqual(shuffledKeys, ['1', '2']);
    // Positive cache still retains item 3 for quick re-shuffles
    assert.equal(loader.isCached('3'), true);
    // And no new network loads occurred for cached items
    assert.equal(mock.startedUrls.length, 8);
  } finally {
    mock.cleanup();
  }
});

test('prefetchBatches warms upcoming batches in idle time', async () => {
  const mock = createDeferredLoader({
    'https://img/p1.jpg': {delayMs: 5, succeed: true},
    'https://img/p2.jpg': {delayMs: 5, succeed: true},
  });
  const idleCallbacks: Array<() => void> = [];

  const loader = createBasketImageLoader<MockImg>({
    loadAttempt: mock.loadAttempt,
    scheduleFrame: (cb) => {
      cb();
      return () => undefined;
    },
    scheduleIdle: (cb) => {
      idleCallbacks.push(cb);
      return () => undefined;
    },
  });

  try {
    const cancel = loader.prefetchBatches([
      [{id: 'p1', attempts: [{src: 'https://img/p1.jpg'}]}],
      [{id: 'p2', attempts: [{src: 'https://img/p2.jpg'}]}],
    ]);

    assert.equal(mock.startedUrls.length, 0);
    // Flush first idle slice
    idleCallbacks.shift()?.();
    await new Promise((r) => setTimeout(r, 25));
    assert.equal(loader.isCached('p1'), true);
    // Flush second idle slice
    idleCallbacks.shift()?.();
    await new Promise((r) => setTimeout(r, 25));
    assert.equal(loader.isCached('p2'), true);
    cancel();
  } finally {
    mock.cleanup();
  }
});
