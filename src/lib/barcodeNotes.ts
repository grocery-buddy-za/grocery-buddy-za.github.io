import type {PantryStorage} from '../types/grocery';

export const BARCODE_NOTES_STORAGE_KEY = 'gb_za_barcode_notes_v1';
const MAX_STORED_BARCODE_NOTES = 200;

export interface BarcodeNoteEntry {
  barcode: string;
  productName: string;
  preferredPackSize: string;
  storage: PantryStorage;
  note?: string;
  updatedAt: number;
}

export interface KeyValueStorageLike {
  getItem: (key: string) => string | null;
  setItem: (key: string, value: string) => void;
  removeItem: (key: string) => void;
}

function resolveStorage(
  storage?: KeyValueStorageLike | null
): KeyValueStorageLike | null {
  if (storage !== undefined) return storage;
  if (typeof window !== 'undefined' && window.localStorage) {
    return window.localStorage;
  }
  return null;
}

export function normalizeBarcodeDigits(rawCode: string): string {
  return String(rawCode || '').replace(/\D/g, '').trim();
}

export function getBarcodeLookupVariants(code: string): string[] {
  const clean = normalizeBarcodeDigits(code);
  if (!clean) return [];
  const variants = new Set<string>([clean]);
  if (clean.length === 12) variants.add(`0${clean}`);
  if (clean.length === 13 && clean.startsWith('0')) variants.add(clean.slice(1));
  return Array.from(variants);
}

function normalizeStorageLocation(raw: unknown): PantryStorage {
  return raw === 'fridge' || raw === 'freezer' ? raw : 'pantry';
}

export function listBarcodeNotes(
  storage?: KeyValueStorageLike | null
): Record<string, BarcodeNoteEntry> {
  const store = resolveStorage(storage);
  if (!store) return {};
  try {
    const raw = store.getItem(BARCODE_NOTES_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, Partial<BarcodeNoteEntry>>;
    if (!parsed || typeof parsed !== 'object') return {};
    const cleaned: Record<string, BarcodeNoteEntry> = {};
    for (const [key, entry] of Object.entries(parsed)) {
      const code = normalizeBarcodeDigits(entry?.barcode || key);
      if (!code || code.length < 6 || code.length > 14) continue;
      cleaned[code] = {
        barcode: code,
        productName: String(entry?.productName || '').trim(),
        preferredPackSize: String(entry?.preferredPackSize || '').trim(),
        storage: normalizeStorageLocation(entry?.storage),
        ...(typeof entry?.note === 'string' && entry.note.trim()
          ? {note: entry.note.trim()}
          : {}),
        updatedAt:
          typeof entry?.updatedAt === 'number' && Number.isFinite(entry.updatedAt)
            ? entry.updatedAt
            : 0,
      };
    }
    return cleaned;
  } catch {
    return {};
  }
}

export function readBarcodeNote(
  rawCode: string,
  storage?: KeyValueStorageLike | null
): BarcodeNoteEntry | null {
  const variants = getBarcodeLookupVariants(rawCode);
  if (!variants.length) return null;
  const all = listBarcodeNotes(storage);
  for (const variant of variants) {
    if (all[variant]) return all[variant];
  }
  return null;
}

export function saveBarcodeNote(
  input: {
    barcode: string;
    productName: string;
    preferredPackSize?: string;
    storage?: PantryStorage;
    note?: string;
    updatedAt?: number;
  },
  storage?: KeyValueStorageLike | null
): BarcodeNoteEntry | null {
  const code = normalizeBarcodeDigits(input.barcode);
  if (!code || code.length < 6 || code.length > 14) return null;

  const cleanName = String(input.productName || '').trim().slice(0, 120);
  const cleanPack = String(input.preferredPackSize || '').trim().slice(0, 40);
  const cleanNote = String(input.note || '').trim().slice(0, 160);
  if (!cleanName && !cleanPack && !cleanNote) return null;

  const store = resolveStorage(storage);
  const existingMap = listBarcodeNotes(store);

  // Remove any UPC-A / EAN-13 alias before storing canonical key
  for (const variant of getBarcodeLookupVariants(code)) {
    if (variant !== code) {
      delete existingMap[variant];
    }
  }

  const nextEntry: BarcodeNoteEntry = {
    barcode: code,
    productName: cleanName,
    preferredPackSize: cleanPack,
    storage: normalizeStorageLocation(input.storage),
    ...(cleanNote ? {note: cleanNote} : {}),
    updatedAt:
      typeof input.updatedAt === 'number' && Number.isFinite(input.updatedAt)
        ? input.updatedAt
        : Date.now(),
  };

  existingMap[code] = nextEntry;

  const entries = Object.values(existingMap)
    .sort((a, b) => b.updatedAt - a.updatedAt)
    .slice(0, MAX_STORED_BARCODE_NOTES);
  const compactMap = Object.fromEntries(entries.map((e) => [e.barcode, e]));

  if (store) {
    try {
      store.setItem(BARCODE_NOTES_STORAGE_KEY, JSON.stringify(compactMap));
    } catch {
      // ignore quota failures gracefully
    }
  }
  return nextEntry;
}

export function deleteBarcodeNote(
  rawCode: string,
  storage?: KeyValueStorageLike | null
): boolean {
  const variants = getBarcodeLookupVariants(rawCode);
  if (!variants.length) return false;
  const store = resolveStorage(storage);
  const existingMap = listBarcodeNotes(store);
  let removed = false;
  for (const variant of variants) {
    if (existingMap[variant]) {
      delete existingMap[variant];
      removed = true;
    }
  }
  if (removed && store) {
    try {
      store.setItem(BARCODE_NOTES_STORAGE_KEY, JSON.stringify(existingMap));
    } catch {
      // ignore storage errors
    }
  }
  return removed;
}

export function clearBarcodeNotes(storage?: KeyValueStorageLike | null): void {
  const store = resolveStorage(storage);
  if (!store) return;
  try {
    store.removeItem(BARCODE_NOTES_STORAGE_KEY);
  } catch {
    // ignore storage errors
  }
}
