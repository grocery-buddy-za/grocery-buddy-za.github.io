import {classifyProduct} from './matcher';
import type {PantryStorage} from '../types/grocery';

export interface BarcodeLookupResult {
  barcode: string;
  name: string;
  quantity: string;
  storage: PantryStorage;
  source: 'sa-local' | 'openfoodfacts' | 'manual';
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

export async function lookupBarcodeProduct(
  rawCode: string
): Promise<BarcodeLookupResult | null> {
  const code = rawCode.replace(/\D/g, '').trim();
  if (!code) return null;

  const localHit = SA_BARCODE_DIRECTORY[code];
  if (localHit) {
    return {
      barcode: code,
      ...localHit,
      source: 'sa-local',
    };
  }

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
        return {
          barcode: code,
          name: qty && !fullName.includes(qty) ? `${fullName} ${qty}` : fullName,
          quantity: qty,
          storage: inferStorage(fullName),
          source: 'openfoodfacts',
        };
      }
    }
  } catch {
    // offline or CORS issue — fall through to null
  }

  return null;
}
