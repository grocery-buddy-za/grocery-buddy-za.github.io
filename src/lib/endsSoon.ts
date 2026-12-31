const DAY_MS = 86_400_000;
export const ENDS_SOON_DAYS = 3;

/** Whole days left until validUntil, only when it is 0..ENDS_SOON_DAYS away. */
export function endsSoonDays(validUntil: string, todayIso: string): number | null {
  const days = Math.round(
    (Date.parse(`${validUntil}T00:00:00Z`) - Date.parse(`${todayIso}T00:00:00Z`)) / DAY_MS
  );
  return days >= 0 && days <= ENDS_SOON_DAYS ? days : null;
}

export function endsSoonLabel(days: number): string {
  if (days === 0) return 'ends today';
  if (days === 1) return 'ends tomorrow';
  return `ends in ${days} days`;
}
