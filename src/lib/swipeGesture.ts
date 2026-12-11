export const SWIPE_LOCK_THRESHOLD_PX = 10;
export const SWIPE_CHECK_THRESHOLD_PX = 68;
export const SWIPE_REMOVE_THRESHOLD_PX = 72;
export const SWIPE_MAX_OFFSET_PX = 116;

export type SwipeAxisLock = 'pending' | 'horizontal' | 'vertical';
export type SwipeActionOutcome = 'check' | 'remove' | 'none';

export function detectSwipeDirectionLock(
  dx: number,
  dy: number,
  lockThresholdPx: number = SWIPE_LOCK_THRESHOLD_PX
): SwipeAxisLock {
  const absX = Math.abs(dx);
  const absY = Math.abs(dy);
  if (absX < lockThresholdPx && absY < lockThresholdPx) {
    return 'pending';
  }
  if (absX >= lockThresholdPx && absX > absY * 1.2) {
    return 'horizontal';
  }
  if (absY >= lockThresholdPx && absY >= absX) {
    return 'vertical';
  }
  return 'pending';
}

export function clampSwipeOffset(
  dx: number,
  maxOffsetPx: number = SWIPE_MAX_OFFSET_PX
): number {
  if (!Number.isFinite(dx) || dx === 0) return 0;
  const softKnee = maxOffsetPx * 0.72;
  const abs = Math.abs(dx);
  if (abs <= softKnee) {
    return Math.round(dx * 10) / 10;
  }
  const excess = abs - softKnee;
  const damped = Math.min(maxOffsetPx, softKnee + excess * 0.35);
  return Math.round((dx < 0 ? -damped : damped) * 10) / 10;
}

export function resolveSwipeOutcome(
  dx: number,
  options?: {
    checkThresholdPx?: number;
    removeThresholdPx?: number;
    allowRight?: boolean;
    allowLeft?: boolean;
  }
): SwipeActionOutcome {
  const checkThreshold = options?.checkThresholdPx ?? SWIPE_CHECK_THRESHOLD_PX;
  const removeThreshold = options?.removeThresholdPx ?? SWIPE_REMOVE_THRESHOLD_PX;
  const allowRight = options?.allowRight ?? true;
  const allowLeft = options?.allowLeft ?? true;

  if (allowRight && dx >= checkThreshold) return 'check';
  if (allowLeft && dx <= -removeThreshold) return 'remove';
  return 'none';
}

const INTERACTIVE_TAGS = new Set([
  'BUTTON',
  'INPUT',
  'SELECT',
  'TEXTAREA',
  'A',
  'LABEL',
]);

export function isInteractiveSwipeElement(el: unknown): boolean {
  let cur: {
    tagName?: string;
    getAttribute?: (name: string) => string | null;
    parentElement?: unknown;
  } | null = el as {
    tagName?: string;
    getAttribute?: (name: string) => string | null;
    parentElement?: unknown;
  } | null;

  while (cur && typeof cur === 'object') {
    const tag = typeof cur.tagName === 'string' ? cur.tagName.toUpperCase() : '';
    if (INTERACTIVE_TAGS.has(tag)) return true;
    const role =
      typeof cur.getAttribute === 'function' ? cur.getAttribute('role') : null;
    if (role === 'button' || role === 'link' || role === 'checkbox') return true;
    const noSwipe =
      typeof cur.getAttribute === 'function'
        ? cur.getAttribute('data-no-swipe')
        : null;
    if (noSwipe === 'true') return true;
    cur = (cur.parentElement as typeof cur) || null;
  }
  return false;
}
