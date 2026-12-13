export const ORDER_SWIPE_THRESHOLD_PX = 72;
export const ORDER_SWIPE_MAX_DRAG_PX = 128;

export type OrderSwipeAction = 'remove' | 'toggle-check' | 'none';

export function clampOrderSwipeOffset(dx: number): number {
  if (!Number.isFinite(dx)) return 0;
  return Math.max(-ORDER_SWIPE_MAX_DRAG_PX, Math.min(ORDER_SWIPE_MAX_DRAG_PX, dx));
}

export function resolveOrderSwipeAction(
  dx: number,
  dy: number,
  threshold = ORDER_SWIPE_THRESHOLD_PX
): OrderSwipeAction {
  if (!Number.isFinite(dx) || !Number.isFinite(dy)) return 'none';
  if (Math.abs(dy) >= Math.abs(dx)) return 'none';
  if (dx <= -threshold) return 'remove';
  if (dx >= threshold) return 'toggle-check';
  return 'none';
}
