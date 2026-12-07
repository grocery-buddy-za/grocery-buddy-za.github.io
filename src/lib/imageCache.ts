export interface TtlUrlEntry {
  url: string;
  expiresAt: number;
}

export interface BoundedTtlSet {
  has: (key: string, now?: number) => boolean;
  add: (key: string, now?: number, ttlMs?: number) => void;
  delete: (key: string) => void;
  size: () => number;
  clear: () => void;
  serialize: (now?: number) => Record<string, number>;
  hydrate: (raw: Record<string, unknown>, now?: number) => number;
}

/**
 * Bounded LRU + TTL string set for caching failed / 404 image URLs so missing
 * images aren't re-fetched on every scroll or page reload.
 */
export function createBoundedTtlSet(options: {
  maxEntries: number;
  defaultTtlMs: number;
}): BoundedTtlSet {
  const maxEntries = Math.max(1, options.maxEntries);
  const defaultTtlMs = Math.max(1, options.defaultTtlMs);
  const map = new Map<string, number>();

  const evictOverflow = () => {
    while (map.size > maxEntries) {
      const oldest = map.keys().next().value;
      if (oldest === undefined) break;
      map.delete(oldest);
    }
  };

  return {
    has(key: string, now = Date.now()): boolean {
      const exp = map.get(key);
      if (exp === undefined) return false;
      if (exp <= now) {
        map.delete(key);
        return false;
      }
      return true;
    },
    add(key: string, now = Date.now(), ttlMs = defaultTtlMs): void {
      if (!key) return;
      if (map.has(key)) {
        map.delete(key);
      }
      map.set(key, now + ttlMs);
      evictOverflow();
    },
    delete(key: string): void {
      map.delete(key);
    },
    size(): number {
      return map.size;
    },
    clear(): void {
      map.clear();
    },
    serialize(now = Date.now()): Record<string, number> {
      const out: Record<string, number> = {};
      for (const [k, exp] of map.entries()) {
        if (exp > now) {
          out[k] = exp;
        }
      }
      return out;
    },
    hydrate(raw: Record<string, unknown>, now = Date.now()): number {
      let loaded = 0;
      for (const [k, exp] of Object.entries(raw || {})) {
        if (typeof exp === 'number' && Number.isFinite(exp) && exp > now) {
          if (map.has(k)) map.delete(k);
          map.set(k, exp);
          loaded += 1;
        }
      }
      evictOverflow();
      return loaded;
    },
  };
}

/**
 * Returns true when a secondary "compact" query term actually differs from the
 * primary search term (avoids firing duplicate upstream HTTP requests).
 */
export function shouldRunCompactFallbackQuery(
  primaryTerm: string,
  compactTerm: string
): boolean {
  const a = primaryTerm.trim().toLowerCase();
  const b = compactTerm.trim().toLowerCase();
  return b.length >= 3 && b !== a;
}
