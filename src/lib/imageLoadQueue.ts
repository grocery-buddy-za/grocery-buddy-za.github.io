const MAX_CONCURRENT_IMAGES = 18;
const SLOT_TIMEOUT_MS = 4000;

let activeCount = 0;
const waitQueue: Array<() => void> = [];
const idleListeners = new Set<() => void>();

function notifyIdleIfDone(): void {
  if (activeCount === 0 && waitQueue.length === 0) {
    for (const listener of idleListeners) {
      listener();
    }
  }
}

export function getActiveImageLoadCount(): number {
  return activeCount;
}

export function getPendingImageLoadCount(): number {
  return activeCount + waitQueue.length;
}

export function acquireImageLoadSlot(onGrant: () => void): () => void {
  let released = false;
  let granted = false;
  let slotTimer: ReturnType<typeof setTimeout> | null = null;

  const release = () => {
    if (released) return;
    released = true;
    if (slotTimer !== null) {
      clearTimeout(slotTimer);
      slotTimer = null;
    }
    if (granted) {
      activeCount = Math.max(0, activeCount - 1);
      const next = waitQueue.shift();
      if (next) {
        next();
      } else {
        notifyIdleIfDone();
      }
    } else {
      const idx = waitQueue.indexOf(grant);
      if (idx !== -1) {
        waitQueue.splice(idx, 1);
      }
      notifyIdleIfDone();
    }
  };

  const grant = () => {
    if (released) return;
    granted = true;
    activeCount += 1;
    // Prevent permanent queue deadlock when an offscreen img with loading="lazy"
    // or a stalled CDN connection never fires onLoad/onError.
    slotTimer = setTimeout(release, SLOT_TIMEOUT_MS);
    onGrant();
  };

  if (activeCount < MAX_CONCURRENT_IMAGES) {
    grant();
  } else {
    waitQueue.push(grant);
  }

  return release;
}

export function waitForCurrentImageBatch(timeoutMs = 2500): Promise<void> {
  if (activeCount === 0 && waitQueue.length === 0) {
    return Promise.resolve();
  }
  return new Promise((resolve) => {
    let settled = false;
    const done = () => {
      if (settled) return;
      settled = true;
      idleListeners.delete(done);
      clearTimeout(timer);
      resolve();
    };
    const timer = setTimeout(done, timeoutMs);
    idleListeners.add(done);
  });
}
