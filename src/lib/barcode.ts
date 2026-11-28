import {classifyProduct, searchSingleItemComparison} from './matcher';
import type {IndexedProduct, PantryStorage} from '../types/grocery';

export interface BarcodeLookupResult {
  barcode: string;
  name: string;
  quantity: string;
  storage: PantryStorage;
  source: 'catalogue' | 'sa-local' | 'openfoodfacts' | 'manual';
  matchedProduct?: IndexedProduct;
}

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
};

export const SAMPLE_BARCODES = [
  {barcode: '6001087358125', label: 'Albany Bread'},
  {barcode: '6001240200018', label: 'Clover Milk 2L'},
  {barcode: '6009522300111', label: 'Koo Baked Beans'},
  {barcode: '6001067100119', label: 'Ricoffy 750g'},
];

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

export async function lookupBarcodeProduct(
  rawCode: string,
  catalogue: IndexedProduct[] = []
): Promise<BarcodeLookupResult | null> {
  const code = rawCode.replace(/\D/g, '').trim();
  if (!code) return null;

  // 1. Direct EAN match inside the indexed SA specials catalogue
  if (catalogue.length > 0) {
    const catalogueHits = catalogue
      .filter((p) => p.eans?.includes(code))
      .sort((a, b) => a.price - b.price);
    if (catalogueHits.length > 0) {
      const best = catalogueHits[0];
      return {
        barcode: code,
        name: best.name,
        quantity: inferQuantityLabel(best.name),
        storage: inferStorage(best.name),
        source: 'catalogue',
        matchedProduct: best,
      };
    }
  }

  // 2. SA Staple offline EAN directory + match to live specials price
  const localHit = SA_BARCODE_DIRECTORY[code];
  if (localHit) {
    const liveMatch =
      catalogue.length > 0
        ? searchSingleItemComparison(localHit.name, catalogue)?.cheapestProduct ||
          undefined
        : undefined;
    return {
      barcode: code,
      ...localHit,
      source: 'sa-local',
      matchedProduct: liveMatch,
    };
  }

  // 3. Open Food Facts lookup + cross-match to SA specials catalogue
  try {
    const res = await fetch(
      `https://world.openfoodfacts.org/api/v2/product/${encodeURIComponent(code)}.json`,
      {headers: {Accept: 'application/json'}}
    );
    if (res.ok) {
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
          qty && !fullName.includes(qty) ? `${fullName} ${qty}` : fullName;
        const liveMatch =
          catalogue.length > 0
            ? searchSingleItemComparison(displayName, catalogue)
                ?.cheapestProduct || undefined
            : undefined;
        return {
          barcode: code,
          name: displayName,
          quantity: qty,
          storage: inferStorage(fullName),
          source: 'openfoodfacts',
          matchedProduct: liveMatch,
        };
      }
    }
  } catch {
    // offline or CORS issue — fall through to null
  }

  return null;
}
