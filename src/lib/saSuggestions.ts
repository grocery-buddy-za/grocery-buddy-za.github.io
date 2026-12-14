import type {DraftItem} from './basketEstimate';
import type {IndexedProduct} from '../types/grocery';

export const COMMON_SA_SUGGESTIONS: readonly string[] = [
  'Albany white bread 700g',
  'Albany brown bread 700g',
  '2l full cream milk',
  '6x1l long life milk',
  '18 large eggs',
  '30 eggs',
  '5kg maize meal',
  '2kg rice',
  'cooking oil 2l',
  'Koo baked beans',
  'butter 500g',
  'Rama margarine 500g',
  'cheddar cheese',
  'chicken portions',
  'beef mince',
  'boerewors',
  'peanut butter',
  '2.5kg white sugar',
  'tea bags',
  'instant coffee',
  '2kg washing powder',
  'Sunlight dishwashing liquid',
  '18 toilet rolls',
  'toothpaste',
  'potatoes',
  'onions',
  'tomatoes',
  'bananas',
  'apples',
  'Coca-Cola 2L',
];

export function buildItemAutocompleteSuggestions(
  itemInput: string,
  draftItems: DraftItem[],
  catalogue: IndexedProduct[]
): string[] {
  const q = itemInput.trim().toLowerCase();
  if (q.length < 2) return [];
  const existing = new Set(draftItems.map((d) => d.label.toLowerCase()));
  const results: string[] = [];
  const seen = new Set<string>();

  for (const staple of COMMON_SA_SUGGESTIONS) {
    const low = staple.toLowerCase();
    if (low.includes(q) && !existing.has(low) && !seen.has(low)) {
      seen.add(low);
      results.push(staple);
      if (results.length >= 4) break;
    }
  }

  if (results.length < 6) {
    for (const prod of catalogue) {
      if (prod.lowerName.includes(q)) {
        const clean = prod.name.trim();
        const low = clean.toLowerCase();
        if (!existing.has(low) && !seen.has(low)) {
          seen.add(low);
          results.push(clean);
          if (results.length >= 6) break;
        }
      }
    }
  }
  return results;
}
