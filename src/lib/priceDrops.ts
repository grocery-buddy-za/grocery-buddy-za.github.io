/** Remembers the best price of each watched item between visits. Pure logic. */
export interface SeenPrice {
  key: string;
  price: number;
  was?: number;
  since?: string;
}

export interface CurrentPrice {
  id: string;
  /** Changes when the watch text or the shopper's loyalty cards change. */
  key: string;
  price: number;
}

const SHOW_DAYS = 7;

const daysBetween = (from: string, to: string) =>
  Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000);

export function updateSeenPrices(
  seen: Record<string, SeenPrice>,
  current: CurrentPrice[],
  today: string
): Record<string, SeenPrice> {
  const next: Record<string, SeenPrice> = {};
  for (const {id, key, price} of current) {
    const last = seen[id];
    if (!last || last.key !== key || price > last.price) {
      next[id] = {key, price};
    } else if (price < last.price) {
      next[id] = {key, price, was: last.price, since: today};
    } else if (last.since && daysBetween(last.since, today) < SHOW_DAYS) {
      next[id] = last;
    } else {
      next[id] = {key, price};
    }
  }
  // Keep the memory of items that have no current special right now.
  return {...seen, ...next};
}
