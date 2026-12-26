/**
 * Temporary seasonal logo decoration rule.
 * Shows the Christmas hat strictly before 1 January 2027 00:00 SAST (UTC+2).
 * South Africa does not observe daylight saving time.
 */
export const CHRISTMAS_HAT_END_ISO = '2027-01-01T00:00:00+02:00';
export const CHRISTMAS_HAT_END_MS = Date.parse(CHRISTMAS_HAT_END_ISO);

const MAX_TIMEOUT_MS = 2_147_483_647;

export function isChristmasHatActive(nowMs: number = Date.now()): boolean {
  return Number.isFinite(nowMs) && nowMs < CHRISTMAS_HAT_END_MS;
}

/**
 * Returns milliseconds remaining until the hat should disappear (clamped to
 * Node/browser setTimeout's safe 32-bit max), or null once already expired.
 */
export function getNextChristmasHatCheckMs(nowMs: number = Date.now()): number | null {
  if (!isChristmasHatActive(nowMs)) return null;
  const remaining = CHRISTMAS_HAT_END_MS - nowMs;
  return Math.min(Math.max(remaining, 1), MAX_TIMEOUT_MS);
}
