import {
  matchItemAgainstCatalogue,
  parseShoppingList,
  type ListItem,
} from './voiceListParser';
import type {IndexedProduct} from '../types/grocery';

export const LIST_PHOTO_MAX_ITEMS = 80;
export const LIST_PHOTO_MAX_TEXT_LEN = 140;
export const LIST_PHOTO_MAX_UNIT_LEN = 24;
export const LIST_PHOTO_MAX_QTY = 999;

export interface RawPhotoListItem {
  text: string;
  qty?: number;
  unit?: string;
}

export interface ListPhotoValidationOk {
  ok: true;
  items: RawPhotoListItem[];
}

export interface ListPhotoValidationErr {
  ok: false;
  error: string;
}

export type ListPhotoValidationResult =
  | ListPhotoValidationOk
  | ListPhotoValidationErr;

/**
 * Strictly validates the JSON response shape `{ items: [{ text, qty?, unit? }] }`
 * returned by Gemini vision or `/api/list-photo-parse`.
 * Rejects malformed objects, missing `items`, invalid field types, or empty/oversized entries.
 */
export function validateListPhotoResponse(raw: unknown): ListPhotoValidationResult {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return {ok: false, error: 'Invalid response format from list reader.'};
  }
  const obj = raw as Record<string, unknown>;
  if (!Array.isArray(obj.items)) {
    return {ok: false, error: 'List reader response is missing an items array.'};
  }

  const normalized: RawPhotoListItem[] = [];
  for (const entry of obj.items.slice(0, LIST_PHOTO_MAX_ITEMS)) {
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) {
      return {ok: false, error: 'List reader returned a malformed item entry.'};
    }
    const rec = entry as Record<string, unknown>;
    if (typeof rec.text !== 'string') {
      return {ok: false, error: 'Each list item must contain text.'};
    }
    const text = rec.text.replace(/\s+/g, ' ').trim();
    if (!text) continue;
    if (text.length > LIST_PHOTO_MAX_TEXT_LEN) {
      return {ok: false, error: 'A list item line is unexpectedly long.'};
    }

    let qty: number | undefined;
    if (rec.qty !== undefined && rec.qty !== null) {
      if (
        typeof rec.qty !== 'number' ||
        !Number.isFinite(rec.qty) ||
        rec.qty <= 0 ||
        rec.qty > LIST_PHOTO_MAX_QTY
      ) {
        return {ok: false, error: 'Invalid quantity returned by list reader.'};
      }
      qty = Math.round(rec.qty * 100) / 100;
    }

    let unit: string | undefined;
    if (rec.unit !== undefined && rec.unit !== null) {
      if (typeof rec.unit !== 'string') {
        return {ok: false, error: 'Invalid unit returned by list reader.'};
      }
      const cleanUnit = rec.unit.replace(/\s+/g, ' ').trim();
      if (cleanUnit.length > LIST_PHOTO_MAX_UNIT_LEN) {
        return {ok: false, error: 'Invalid unit returned by list reader.'};
      }
      if (cleanUnit) unit = cleanUnit;
    }

    normalized.push({
      text,
      ...(qty !== undefined ? {qty} : {}),
      ...(unit !== undefined ? {unit} : {}),
    });
  }

  return {ok: true, items: normalized};
}

const NON_GROCERY_RE =
  /\b(?:airtime|data\s*bundle|mobile\s*data|vodacom|mtn|cell\s*c|telkom\s*mobile|rain\s*data|prepaid\s*electricity|electricity|eskom\s*token|power\s*token|lotto|powerball|daily\s*lotto|betway|hollywoodbets|dstv|showmax|netflix\s*voucher|uber\s*voucher|play\s*store|google\s*play|itunes|steam\s*voucher|robux|taxi\s*fare|bus\s*ticket|bus\s*fare|school\s*fees?|rent\b|petrol\b|diesel\b|ewallet|e-wallet|capitec\s*pay|fnb\s*transfer|send\s*money|cashback|atm\b|bank\s*fee|municipal\s*bill|water\s*bill)\b/i;

const STANDALONE_CURRENCY_OR_NOTE_RE =
  /^(?:r\s*\d+(?:[.,]\d{1,2})?\s*)+$/i;

/**
 * Identifies non-grocery errands/vouchers commonly scribbled on SA shopping lists
 * (e.g. "r5 airtime", "R50 electricity", "lotto", "data bundle").
 */
export function isNonGroceryLine(rawText: string): boolean {
  const clean = String(rawText || '').replace(/\s+/g, ' ').trim();
  if (!clean) return true;
  if (STANDALONE_CURRENCY_OR_NOTE_RE.test(clean)) return true;
  if (NON_GROCERY_RE.test(clean)) return true;
  return false;
}

/**
 * Normalizes a single structured photo item into a clean string suitable for
 * `parseShoppingList`, handling:
 *   - "2x 2l milk" -> preserved cleanly without double-prefixing
 *   - "bread (brown)" -> "brown bread"
 *   - "milk (full cream, 2l)" -> "full cream 2l milk"
 *   - separate qty/unit fields -> combined once
 *   - "r5 airtime" -> null (rejected as non-grocery)
 */
export function normalizeListPhotoLine(item: RawPhotoListItem): string | null {
  let text = String(item.text || '')
    .replace(/^[-*•\u2022\u25a1\u2610\u2713\u2714\d]+[.)]\s*/, '')
    .replace(/^[-*•\u2022\u25a1\u2610]\s+/, '')
    .replace(/\s+/g, ' ')
    .trim();

  if (!text || isNonGroceryLine(text)) return null;

  // Move parenthetical qualifiers before the noun: "bread (brown)" -> "brown bread"
  text = text.replace(
    /^(.+?)\s*\(([^()]{1,40})\)\s*(.*)$/,
    (_match, head: string, inside: string, tail: string) => {
      const cleanInside = inside.replace(/[,;]+/g, ' ').replace(/\s+/g, ' ').trim();
      const cleanHead = head.trim();
      const cleanTail = tail.trim();
      // Skip notes like "(buy if on special)" or price hints "(R20)"
      if (/\b(?:if\s+on\s+special|maybe|check|optional|urgent|approx)\b/i.test(cleanInside)) {
        return [cleanHead, cleanTail].filter(Boolean).join(' ');
      }
      if (/^r\s*\d+(?:[.,]\d{1,2})?$/i.test(cleanInside)) {
        return [cleanHead, cleanTail].filter(Boolean).join(' ');
      }
      // Keep pack size / descriptor cleanly combined
      return [cleanInside, cleanHead, cleanTail].filter(Boolean).join(' ');
    }
  );

  text = text.replace(/\s+/g, ' ').trim();
  if (!text || isNonGroceryLine(text)) return null;

  // Detect if text already starts with an explicit quantity multiplier like "2x " or "2 x "
  const hasLeadingQty = /^\d{1,3}\s*[x×]\s+/i.test(text);
  const unit = item.unit ? item.unit.replace(/\s+/g, ' ').trim() : '';
  const unitLower = unit.toLowerCase();
  const textLower = text.toLowerCase();

  // Append/prepend unit only if not already mentioned inside text
  if (unit && !textLower.includes(unitLower) && !textLower.includes(unitLower.replace(/\s+/g, ''))) {
    if (/^\d+(?:[.,]\d+)?\s*(?:l|ml|g|kg)$/i.test(unit)) {
      text = hasLeadingQty
        ? text.replace(/^(\d{1,3}\s*[x×]\s+)/i, `$1${unit} `)
        : `${unit} ${text}`;
    } else if (!/^(?:ea|each|unit|item|pc|pcs)$/i.test(unit)) {
      text = `${text} ${unit}`;
    }
  }

  // Apply separate numeric qty only if text does not already carry a leading multiplier
  if (item.qty !== undefined && Number.isFinite(item.qty) && item.qty > 1 && !hasLeadingQty) {
    const qtyRounded = Math.round(item.qty);
    // Avoid doubling when qty equals a pack size number already at start of text (e.g. "2l milk")
    const startsWithSameCount = new RegExp(`^${qtyRounded}(?:\\s+(?!l\\b|ml\\b|g\\b|kg\\b))`, 'i').test(text);
    if (qtyRounded > 1 && !startsWithSameCount) {
      text = `${qtyRounded}x ${text}`;
    }
  }

  // Normalize "2 x 2l milk" -> "2x 2l milk"
  text = text.replace(/^(\d{1,3})\s*[x×]\s+/i, '$1x ');

  return isNonGroceryLine(text) ? null : text;
}

export interface BuildListPhotoResult {
  listItems: ListItem[];
  skipped: string[];
  normalizedLines: string[];
}

/**
 * Normalizes Gemini vision items, rejects non-grocery lines, and runs each
 * through `parseShoppingList` / `matchItemAgainstCatalogue`.
 */
export function buildListPhotoItems(
  rawItems: RawPhotoListItem[],
  catalogue: IndexedProduct[]
): BuildListPhotoResult {
  const skipped: string[] = [];
  const normalizedLines: string[] = [];
  const listItems: ListItem[] = [];

  for (let i = 0; i < rawItems.length; i++) {
    const raw = rawItems[i];
    const normalized = normalizeListPhotoLine(raw);
    if (!normalized) {
      if (raw.text.trim()) skipped.push(raw.text.trim());
      continue;
    }
    normalizedLines.push(normalized);

    const parsed = parseShoppingList(normalized, catalogue);
    if (parsed.length > 0) {
      for (const item of parsed) {
        listItems.push({
          ...item,
          id: `photo-${i}-${item.id}`,
          raw: raw.text.trim(),
        });
      }
      continue;
    }

    const fallbackMatch = matchItemAgainstCatalogue(normalized, catalogue);
    listItems.push({
      id: `photo-${i}-${Date.now().toString(36)}`,
      raw: raw.text.trim(),
      name: normalized.replace(/^\d+x\s+/i, '').trim() || normalized,
      normalizedQuery: normalized,
      quantity:
        raw.qty && Number.isFinite(raw.qty) && raw.qty >= 1 ? Math.round(raw.qty) : 1,
      ...(raw.unit ? {unit: raw.unit} : {}),
      matchedProduct: fallbackMatch.matchedProduct,
      isCustom: fallbackMatch.matchedProduct === null,
      matchScore: fallbackMatch.matchScore,
    });
  }

  return {listItems, skipped, normalizedLines};
}
