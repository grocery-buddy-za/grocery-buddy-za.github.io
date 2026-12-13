import {
  ALL_LOYALTY_CARDS,
  classifyProduct,
  getSingleUnitPrice,
  searchSingleItemComparison,
  type SingleItemSearchResult,
} from './matcher';
import type {BarcodeNoteEntry} from './barcodeNotes';
import type {IndexedProduct, LoyaltyCardKey, PantryStorage} from '../types/grocery';

export interface BarcodeLookupResult {
  barcode: string;
  name: string;
  quantity: string;
  storage: PantryStorage;
  source:
    | 'catalogue'
    | 'sa-local'
    | 'openfoodfacts'
    | 'openbeautyfacts'
    | 'saved'
    | 'local-note'
    | 'manual';
  savedNote?: string;
  preferredPackSize?: string;
  note?: string;
  hasCustomMemory?: boolean;
  matchedProduct?: IndexedProduct;
  comparison?: SingleItemSearchResult | null;
}

export interface CustomBarcodeNote {
  barcode: string;
  name: string;
  quantity: string;
  storage: PantryStorage;
  note: string;
  updatedAt: number;
}

export const BARCODE_MEMORY_STORAGE_KEY = 'gb_za_barcode_notes_v1';

type BarcodeStorageReadLike = Pick<Storage, 'getItem'>;
type BarcodeStorageWriteLike = Pick<Storage, 'getItem' | 'setItem'>;

function getDefaultStorage(): Storage | undefined {
  return typeof window !== 'undefined' ? window.localStorage : undefined;
}

export function normalizeBarcodeDigits(raw: string): string {
  return String(raw || '').replace(/\D/g, '').trim();
}

export function readCustomBarcodeMemory(
  storage: BarcodeStorageReadLike | undefined = getDefaultStorage()
): Record<string, CustomBarcodeNote> {
  if (!storage) return {};
  try {
    const raw = storage.getItem(BARCODE_MEMORY_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, Partial<CustomBarcodeNote>>;
    if (!parsed || typeof parsed !== 'object') return {};
    const out: Record<string, CustomBarcodeNote> = {};
    for (const [key, val] of Object.entries(parsed)) {
      const code = normalizeBarcodeDigits(val?.barcode || key);
      const name = typeof val?.name === 'string' ? val.name.trim() : '';
      if (!code || !name) continue;
      const storageLoc: PantryStorage =
        val?.storage === 'fridge' || val?.storage === 'freezer'
          ? val.storage
          : 'pantry';
      out[code] = {
        barcode: code,
        name,
        quantity:
          typeof val?.quantity === 'string' && val.quantity.trim()
            ? val.quantity.trim()
            : '1 pack',
        storage: storageLoc,
        note: typeof val?.note === 'string' ? val.note.trim().slice(0, 180) : '',
        updatedAt:
          typeof val?.updatedAt === 'number' && Number.isFinite(val.updatedAt)
            ? val.updatedAt
            : 0,
      };
    }
    return out;
  } catch {
    return {};
  }
}

export function saveCustomBarcodeMemory(
  entry: Omit<CustomBarcodeNote, 'updatedAt'> & {updatedAt?: number},
  storage: BarcodeStorageWriteLike | undefined = getDefaultStorage()
): CustomBarcodeNote | null {
  const code = normalizeBarcodeDigits(entry.barcode);
  const name = String(entry.name || '').trim();
  if (!code || code.length < 6 || code.length > 14 || !name) {
    return null;
  }
  const normalized: CustomBarcodeNote = {
    barcode: code,
    name: name.slice(0, 140),
    quantity: String(entry.quantity || '').trim().slice(0, 48) || '1 pack',
    storage:
      entry.storage === 'fridge' || entry.storage === 'freezer'
        ? entry.storage
        : 'pantry',
    note: String(entry.note || '').trim().slice(0, 180),
    updatedAt: entry.updatedAt ?? Date.now(),
  };
  if (!storage) return normalized;
  try {
    const existing = readCustomBarcodeMemory(storage);
    existing[code] = normalized;
    storage.setItem(BARCODE_MEMORY_STORAGE_KEY, JSON.stringify(existing));
    return normalized;
  } catch {
    return null;
  }
}

export function removeCustomBarcodeMemory(
  barcode: string,
  storage: BarcodeStorageWriteLike | undefined = getDefaultStorage()
): boolean {
  const code = normalizeBarcodeDigits(barcode);
  if (!code || !storage) return false;
  try {
    const existing = readCustomBarcodeMemory(storage);
    if (!existing[code]) return false;
    delete existing[code];
    storage.setItem(BARCODE_MEMORY_STORAGE_KEY, JSON.stringify(existing));
    return true;
  } catch {
    return false;
  }
}

export type BarcodeLookupOutcome =
  | {
      status: 'found';
      barcode: string;
      result: BarcodeLookupResult;
    }
  | {
      status: 'not-found';
      barcode: string;
      catalogueHasEans: boolean;
    }
  | {
      status: 'network-error';
      barcode: string;
      offline: boolean;
      reason: string;
    }
  | {
      status: 'invalid';
      barcode: string;
      reason: string;
    };

// Common South African supermarket EAN-13 barcodes for instant offline recognition
const SA_BARCODE_DIRECTORY: Record<
  string,
  {name: string; quantity: string; storage: PantryStorage}
> = {
  '6001087358125': {name: 'Albany Superior White Bread 700g', quantity: '1 loaf', storage: 'pantry'},
  '6001087358132': {name: 'Albany Brown Bread 700g', quantity: '1 loaf', storage: 'pantry'},
  '6001240200018': {name: 'Clover Full Cream Milk 2L', quantity: '2 L', storage: 'fridge'},
  '6001007000123': {name: 'Tastic Long Grain Parboiled Rice 2kg', quantity: '2 kg', storage: 'pantry'},
  '6001007011228': {name: 'Ace Super Maize Meal 5kg', quantity: '5 kg', storage: 'pantry'},
  '6009522300111': {name: 'Koo Baked Beans in Tomato Sauce 410g', quantity: '1 tin', storage: 'pantry'},
  '6001067100119': {name: 'Ricoffy Instant Coffee 750g', quantity: '750g', storage: 'pantry'},
  '6001087005500': {name: 'Rama Original Spread 500g', quantity: '500g', storage: 'fridge'},
  '6001087001014': {name: 'Sunlight Dishwashing Liquid 750ml', quantity: '750ml', storage: 'pantry'},
  '5449000000996': {name: 'Coca-Cola Original Taste 2L', quantity: '2 L', storage: 'fridge'},
  '6009141001833': {name: 'Lucky Star Pilchards in Tomato 400g', quantity: '400g', storage: 'pantry'},
  '6001299004124': {name: 'Lancewood Cheddar Cheese 400g', quantity: '400g', storage: 'fridge'},
  '6001052000103': {name: 'Bokomo Weet-Bix Wheat Biscuits 450g', quantity: '450g', storage: 'pantry'},
  '6001087002011': {name: 'All Gold Tomato Sauce 700ml', quantity: '700ml', storage: 'pantry'},
  '6009522301507': {name: 'Koo Mild & Spicy Chakalaka 410g', quantity: '410g', storage: 'pantry'},
  '6001038000019': {name: 'Huletts White Sugar 2.5kg', quantity: '2.5 kg', storage: 'pantry'},
  '6009188000018': {name: 'Nescafe Classic Instant Coffee 200g', quantity: '200g', storage: 'pantry'},
  '6001256000015': {name: 'Brookes Oros Original Orange Squash 2L', quantity: '2 L', storage: 'pantry'},
  '6001087300018': {name: 'Sunlight 2-in-1 Auto Washing Powder 2kg', quantity: '2 kg', storage: 'pantry'},
  '6001045001122': {name: 'Nola Original Mayonnaise 750g', quantity: '750g', storage: 'pantry'},
  '6001087003100': {name: 'Mrs H.S. Balls Original Chutney 470g', quantity: '470g', storage: 'pantry'},
  '6001156001025': {name: 'Five Roses Ceylon Tagless Teabags 102s', quantity: '102 pack', storage: 'pantry'},
  '6001019000104': {name: 'Baby Soft 2-Ply Toilet Tissue 18s', quantity: '18 pack', storage: 'pantry'},
  '6009510801125': {name: 'Simba Cheese & Onion Chips 120g', quantity: '120g', storage: 'pantry'},
};

export const SAMPLE_BARCODES = [
  {barcode: '6001087358125', label: 'Albany Bread'},
  {barcode: '6001240200018', label: 'Clover Milk 2L'},
  {barcode: '6009522300111', label: 'Koo Baked Beans'},
  {barcode: '6001067100119', label: 'Ricoffy 750g'},
];

const EXTERNAL_LOOKUP_TIMEOUT_MS = 8_000;

function inferStorage(name: string): PantryStorage {
  const cat = classifyProduct(name);
  if (cat === 'dairy' || cat === 'drinks') return 'fridge';
  if (cat === 'meat') return 'freezer';
  return 'pantry';
}

function inferQuantityLabel(name: string): string {
  const m = name.match(/(?:(\d+)\s*[x×]\s*)?(\d+(?:[.,]\d+)?)\s*(kg|g|ml|l|ℓ)\b/i);
  if (m) return m[0];
  return '1 pack';
}

function getBarcodeVariants(code: string): string[] {
  const variants = new Set<string>([code]);
  // UPC-A (12 digits) is equivalent to 0-prefixed EAN-13 (13 digits)
  if (code.length === 12) variants.add(`0${code}`);
  if (code.length === 13 && code.startsWith('0')) variants.add(code.slice(1));
  return Array.from(variants);
}

type OpenFactsFetchResult =
  | {
      kind: 'found';
      name: string;
      quantity: string;
      source: 'openfoodfacts' | 'openbeautyfacts';
    }
  | {kind: 'not-found'}
  | {kind: 'network-error'; reason: string};

async function fetchOpenFactsProduct(
  host: 'world.openfoodfacts.org' | 'world.openbeautyfacts.org',
  source: 'openfoodfacts' | 'openbeautyfacts',
  code: string,
  fetchImpl: typeof fetch,
  timeoutMs: number
): Promise<OpenFactsFetchResult> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetchImpl(
      `https://${host}/api/v2/product/${encodeURIComponent(code)}.json`,
      {
        headers: {Accept: 'application/json'},
        signal: controller.signal,
      }
    );
    if (res.status === 404) {
      return {kind: 'not-found'};
    }
    if (!res.ok) {
      return {
        kind: 'network-error',
        reason: `Barcode service returned HTTP ${res.status}.`,
      };
    }
    const json = (await res.json()) as {
      status?: number;
      product?: {
        product_name?: string;
        product_name_en?: string;
        brands?: string;
        quantity?: string;
      };
    };
    const prod = json?.product;
    const baseName = (
      prod?.product_name_en ||
      prod?.product_name ||
      ''
    ).trim();
    if (json?.status === 1 && baseName) {
      const brand = prod?.brands?.split(',')[0]?.trim();
      const fullName =
        brand && !baseName.toLowerCase().includes(brand.toLowerCase())
          ? `${brand} ${baseName}`
          : baseName;
      const qty = (prod?.quantity || '1 pack').trim();
      const displayName =
        qty && !fullName.toLowerCase().includes(qty.toLowerCase())
          ? `${fullName} ${qty}`
          : fullName;
      return {
        kind: 'found',
        name: displayName,
        quantity: qty,
        source,
      };
    }
    return {kind: 'not-found'};
  } catch (err) {
    const isAbort =
      err instanceof Error &&
      (err.name === 'AbortError' || /abort|timed out/i.test(err.message));
    return {
      kind: 'network-error',
      reason: isAbort
        ? 'Barcode lookup timed out. Check your internet connection and retry.'
        : 'Could not reach the online barcode database. Check your connection and retry.',
    };
  } finally {
    clearTimeout(timer);
  }
}

export async function lookupBarcodeDetailed(
  rawCode: string,
  catalogue: IndexedProduct[] = [],
  ownedCards: LoyaltyCardKey[] = ALL_LOYALTY_CARDS,
  options?: {
    fetchImpl?: typeof fetch;
    timeoutMs?: number;
    isOnline?: boolean;
    memoryStorage?: BarcodeStorageReadLike;
    savedNote?: BarcodeNoteEntry | null;
  }
): Promise<BarcodeLookupOutcome> {
  const code = normalizeBarcodeDigits(rawCode);
  if (!code) {
    return {
      status: 'invalid',
      barcode: '',
      reason: 'Enter the digits printed below the barcode (e.g. 6001087358125).',
    };
  }
  if (code.length < 6 || code.length > 14) {
    return {
      status: 'invalid',
      barcode: code,
      reason: `Barcode "${code}" has ${code.length} digits. Standard EAN-8, UPC-E, UPC-A and EAN-13 barcodes are 6 to 14 digits.`,
    };
  }

  const variants = getBarcodeVariants(code);
  const memoryMap = readCustomBarcodeMemory(options?.memoryStorage);
  let customEntry: CustomBarcodeNote | undefined;
  for (const variant of variants) {
    if (memoryMap[variant]) {
      customEntry = memoryMap[variant];
      break;
    }
  }

  const catalogueHasEans = catalogue.some(
    (p) => Array.isArray(p.eans) && p.eans.length > 0
  );

  // 1. Direct EAN match inside the indexed SA specials catalogue
  if (catalogueHasEans) {
    const catalogueHits = catalogue
      .filter((p) => p.eans?.some((ean) => variants.includes(ean)))
      .sort(
        (a, b) =>
          getSingleUnitPrice(a, ownedCards) -
          getSingleUnitPrice(b, ownedCards)
      );
    if (catalogueHits.length > 0) {
      const best = catalogueHits[0];
      const targetName = customEntry?.name || best.name;
      const comparison = searchSingleItemComparison(
        targetName,
        catalogue,
        ownedCards
      );
      return {
        status: 'found',
        barcode: code,
        result: {
          barcode: code,
          name: targetName,
          quantity: customEntry?.quantity || inferQuantityLabel(best.name),
          storage: customEntry?.storage || inferStorage(best.name),
          source: 'catalogue',
          ...(customEntry
            ? {
                hasCustomMemory: true,
                ...(customEntry.note ? {savedNote: customEntry.note} : {}),
              }
            : {}),
          matchedProduct: comparison?.cheapestProduct || best,
          comparison,
        },
      };
    }
  }

  // 2. SA staple offline EAN directory + match to 7-store specials
  for (const variant of variants) {
    const localHit = SA_BARCODE_DIRECTORY[variant];
    if (localHit) {
      const targetName = customEntry?.name || localHit.name;
      const comparison =
        catalogue.length > 0
          ? searchSingleItemComparison(targetName, catalogue, ownedCards)
          : null;
      const liveMatch = comparison?.cheapestProduct || undefined;
      return {
        status: 'found',
        barcode: code,
        result: {
          barcode: code,
          name: targetName,
          quantity: customEntry?.quantity || localHit.quantity,
          storage: customEntry?.storage || localHit.storage,
          source: 'sa-local',
          ...(customEntry
            ? {
                hasCustomMemory: true,
                ...(customEntry.note ? {savedNote: customEntry.note} : {}),
              }
            : {}),
          matchedProduct: liveMatch,
          comparison,
        },
      };
    }
  }

  // 2b. On-device saved barcode memory (works offline & remembers edited pack/notes)
  if (customEntry) {
    const comparison =
      catalogue.length > 0
        ? searchSingleItemComparison(customEntry.name, catalogue, ownedCards)
        : null;
    return {
      status: 'found',
      barcode: code,
      result: {
        barcode: code,
        name: customEntry.name,
        quantity: customEntry.quantity || '1 pack',
        storage: customEntry.storage || 'pantry',
        source: 'saved',
        hasCustomMemory: true,
        ...(customEntry.note ? {savedNote: customEntry.note} : {}),
        matchedProduct: comparison?.cheapestProduct || undefined,
        comparison,
      },
    };
  }

  if (options?.savedNote) {
    const noteEntry = options.savedNote;
    const comparison =
      catalogue.length > 0
        ? searchSingleItemComparison(noteEntry.productName, catalogue, ownedCards)
        : null;
    return {
      status: 'found',
      barcode: code,
      result: {
        barcode: code,
        name: noteEntry.productName,
        quantity: noteEntry.preferredPackSize || '1 pack',
        storage: noteEntry.storage || 'pantry',
        source: 'local-note',
        preferredPackSize: noteEntry.preferredPackSize,
        hasCustomMemory: true,
        ...(noteEntry.note
          ? {savedNote: noteEntry.note, note: noteEntry.note}
          : {}),
        matchedProduct: comparison?.cheapestProduct || undefined,
        comparison,
      },
    };
  }

  // 3. Offline detection before hitting external open databases
  const online =
    options?.isOnline !== undefined
      ? options.isOnline
      : typeof navigator === 'undefined' || navigator.onLine !== false;
  if (!online) {
    return {
      status: 'network-error',
      barcode: code,
      offline: true,
      reason:
        'You appear to be offline. Reconnect to look up this barcode online, or search by product name below.',
    };
  }

  const fetchImpl = options?.fetchImpl || fetch;
  const timeoutMs = options?.timeoutMs ?? EXTERNAL_LOOKUP_TIMEOUT_MS;

  // 4. Open Food Facts lookup (free, no API key)
  const offRes = await fetchOpenFactsProduct(
    'world.openfoodfacts.org',
    'openfoodfacts',
    code,
    fetchImpl,
    timeoutMs
  );
  if (offRes.kind === 'found') {
    const comparison =
      catalogue.length > 0
        ? searchSingleItemComparison(offRes.name, catalogue, ownedCards)
        : null;
    return {
      status: 'found',
      barcode: code,
      result: {
        barcode: code,
        name: offRes.name,
        quantity: offRes.quantity,
        storage: inferStorage(offRes.name),
        source: 'openfoodfacts',
        matchedProduct: comparison?.cheapestProduct || undefined,
        comparison,
      },
    };
  }

  // 5. Fallback to Open Beauty Facts for toiletries/pharmacy items (Clicks / Dis-Chem)
  if (offRes.kind === 'not-found') {
    const obfRes = await fetchOpenFactsProduct(
      'world.openbeautyfacts.org',
      'openbeautyfacts',
      code,
      fetchImpl,
      Math.min(timeoutMs, 5_000)
    );
    if (obfRes.kind === 'found') {
      const comparison =
        catalogue.length > 0
          ? searchSingleItemComparison(obfRes.name, catalogue, ownedCards)
          : null;
      return {
        status: 'found',
        barcode: code,
        result: {
          barcode: code,
          name: obfRes.name,
          quantity: obfRes.quantity,
          storage: inferStorage(obfRes.name),
          source: 'openbeautyfacts',
          matchedProduct: comparison?.cheapestProduct || undefined,
          comparison,
        },
      };
    }
    if (obfRes.kind === 'network-error') {
      return {
        status: 'network-error',
        barcode: code,
        offline: false,
        reason: obfRes.reason,
      };
    }
    return {
      status: 'not-found',
      barcode: code,
      catalogueHasEans,
    };
  }

  return {
    status: 'network-error',
    barcode: code,
    offline: false,
    reason: offRes.reason,
  };
}

export async function lookupBarcodeProduct(
  rawCode: string,
  catalogue: IndexedProduct[] = [],
  ownedCards: LoyaltyCardKey[] = ALL_LOYALTY_CARDS
): Promise<BarcodeLookupResult | null> {
  const outcome = await lookupBarcodeDetailed(rawCode, catalogue, ownedCards);
  return outcome.status === 'found' ? outcome.result : null;
}
