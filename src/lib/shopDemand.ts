// Takealot's list is large. On mobile data, fetch it only once the shopper
// searches, opens an item or leaves the Specials screen.
const listeners = new Set<() => void>();
let needed = false;

type Connection = {type?: string; effectiveType?: string};

export function isMobileData(connection: Connection | undefined): boolean {
  if (!connection) return false;
  return connection.type === 'cellular' || /(^|-)(2g|3g)$/.test(connection.effectiveType || '');
}

export function needAllShops(): void {
  needed = true;
  listeners.forEach((run) => run());
  listeners.clear();
}

/** Runs `load` now on Wi-Fi, otherwise when the shopper first needs every shop. */
export function whenAllShopsNeeded(load: () => void): () => void {
  const connection = (navigator as Navigator & {connection?: Connection}).connection;
  if (needed || !isMobileData(connection) || /[?&]q=/.test(window.location.search)) {
    load();
    return () => {};
  }
  const onFocus = (event: FocusEvent) => {
    const el = event.target as HTMLInputElement | null;
    if (el?.tagName === 'INPUT' && /^(text|search)$/.test(el.type)) needAllShops();
  };
  listeners.add(load);
  document.addEventListener('focusin', onFocus);
  return () => {
    listeners.delete(load);
    document.removeEventListener('focusin', onFocus);
  };
}
