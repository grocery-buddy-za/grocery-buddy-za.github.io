import {matchShoppingList, normalizeSaText} from './matcher';
import type {IndexedProduct, ShopKey} from '../types/grocery';

export interface MatchedCatalogueProduct {
  id: string;
  name: string;
  store: ShopKey;
  price: number;
}

export interface ListItem {
  id: string;
  raw: string;
  name: string;
  normalizedQuery: string;
  quantity: number;
  unit?: string;
  matchedProduct: MatchedCatalogueProduct | null;
  isCustom: boolean;
  matchScore: number;
}

/**
 * Known multi-word products & brands that must never be split on connectors,
 * spaces, or embedded number words (e.g. "two minute noodles", "five roses tea").
 * Ordered longest-first at runtime.
 */
export const PROTECTED_MULTIWORD_PRODUCTS: readonly string[] = [
  'two minute noodles',
  '2 minute noodles',
  '2-minute noodles',
  'five roses tea bags',
  'five roses tea',
  'self raising flour',
  'whole wheat bread',
  'wholewheat bread',
  'full cream milk',
  'low fat milk',
  'long life milk',
  'condensed milk',
  'evaporated milk',
  'dishwashing liquid',
  'sunlight liquid',
  'washing powder',
  'fabric softener',
  'chicken portions',
  'chicken breasts',
  'chicken thighs',
  'chicken wings',
  'chicken drumsticks',
  'sunflower oil',
  'canola oil',
  'olive oil',
  'cooking oil',
  'coconut oil',
  'peanut butter',
  'maize meal',
  'mielie meal',
  'mealie meal',
  'white star maize meal',
  'iwisa maize meal',
  'ace maize meal',
  'toilet paper',
  'toilet rolls',
  'toilet roll',
  'paper towels',
  'kitchen towel',
  'rooibos tea',
  'freshpak rooibos',
  'ceylon tea',
  'green tea',
  'tea bags',
  'baked beans',
  'koo baked beans',
  'green beans',
  'butter beans',
  'tomato sauce',
  'all gold tomato sauce',
  'tomato paste',
  'chilli sauce',
  'sweet chilli sauce',
  'peri peri sauce',
  'soy sauce',
  'worcester sauce',
  'mrs balls chutney',
  'fruit chutney',
  'white bread',
  'brown bread',
  'garlic bread',
  'albany bread',
  'sasko bread',
  'hot dog rolls',
  'burger buns',
  'cheese slices',
  'cheddar cheese',
  'mozzarella cheese',
  'feta cheese',
  'cream cheese',
  'cottage cheese',
  'sour cream',
  'ice cream',
  'orange juice',
  'apple juice',
  'fruit juice',
  'coca cola',
  'coca-cola',
  'creme soda',
  'cream soda',
  'iron brew',
  'ginger beer',
  'cool drink',
  'cool drinks',
  'cold drink',
  'cold drinks',
  'soft drink',
  'soft drinks',
  'fizzy drink',
  'fizzy drinks',
  'sparkling water',
  'still water',
  'spring water',
  'bottled water',
  'beef mince',
  'pork chops',
  'lamb chops',
  'braai pack',
  'braai wors',
  'braai spice',
  'braai meat',
  'braai wood',
  'fire lighters',
  'white sugar',
  'brown sugar',
  'icing sugar',
  'castor sugar',
  'basmati rice',
  'white rice',
  'brown rice',
  'tastic rice',
  'spekko rice',
  'cake flour',
  'bread flour',
  'corn flakes',
  'weet bix',
  'weet-bix',
  'rolled oats',
  'jungle oats',
  'instant coffee',
  'instant noodles',
  'potato chips',
  'simba chips',
  'lays chips',
  'mixed vegetables',
  'mixed veg',
  'sweet corn',
  'sweet potatoes',
  'ouma rusks',
  'buttermilk rusks',
  'muesli rusks',
  'bin bags',
  'refuse bags',
  'baby wipes',
  'wet wipes',
  'hand soap',
  'body wash',
  'shower gel',
  'dog food',
  'cat food',
  'albany',
  'sasko',
  'clover',
  'iwisa',
  'five roses',
  'koo',
  'sunlight',
  'omo',
  'rama',
  'ricoffy',
  'nescafe',
].sort((a, b) => b.length - a.length);

const NUMBER_WORDS: Record<string, number> = {
  one: 1,
  two: 2,
  three: 3,
  four: 4,
  five: 5,
  six: 6,
  seven: 7,
  eight: 8,
  nine: 9,
  ten: 10,
  eleven: 11,
  twelve: 12,
};

const MEASURE_UNITS = new Set([
  'kg',
  'kgs',
  'kilo',
  'kilos',
  'g',
  'gr',
  'gm',
  'gms',
  'gram',
  'grams',
  'litre',
  'litres',
  'liter',
  'liters',
  'ltr',
  'ltrs',
  'l',
  'ml',
]);

const CONTAINER_UNIT_MAP: Record<string, string> = {
  pack: 'pack',
  packs: 'pack',
  pk: 'pack',
  pck: 'pack',
  loaf: 'loaf',
  loaves: 'loaf',
  tin: 'tin',
  tins: 'tin',
  bottle: 'bottle',
  bottles: 'bottle',
  can: 'can',
  cans: 'can',
};

const MEASURE_UNIT_NORMALIZE: Record<string, string> = {
  kg: 'kg',
  kgs: 'kg',
  kilo: 'kg',
  kilos: 'kg',
  g: 'g',
  gr: 'g',
  gm: 'g',
  gms: 'g',
  gram: 'g',
  grams: 'g',
  litre: 'litre',
  litres: 'litre',
  liter: 'litre',
  liters: 'litre',
  ltr: 'litre',
  ltrs: 'litre',
  l: 'l',
  ml: 'ml',
};

const SINGULAR_OVERRIDES: Record<string, string> = {
  milks: 'milk',
  breads: 'bread',
  loaves: 'loaf',
  cokes: 'coke',
  'coca-colas': 'Coca-Cola',
  'coca colas': 'Coca-Cola',
  cooldrinks: 'cooldrink',
  'cool drinks': 'cool drink',
  'cold drinks': 'cold drink',
  'soft drinks': 'soft drink',
  'fizzy drinks': 'fizzy drink',
  fizzers: 'fizzer',
  waters: 'water',
  butters: 'butter',
  cheeses: 'cheese',
  yoghurts: 'yoghurt',
  yogurts: 'yogurt',
  juices: 'juice',
  coffees: 'coffee',
  teas: 'tea',
  sugars: 'sugar',
  flours: 'flour',
  rices: 'rice',
  oils: 'oil',
  meats: 'meat',
  chickens: 'chicken',
  tins: 'tin',
  bottles: 'bottle',
  cans: 'can',
  packs: 'pack',
};

// Natural plural groceries that must stay plural in display
const KEEP_PLURAL_WORDS = new Set([
  'eggs',
  'rusks',
  'beans',
  'noodles',
  'chips',
  'crisps',
  'rolls',
  'oats',
  'bananas',
  'apples',
  'oranges',
  'pears',
  'grapes',
  'tomatoes',
  'potatoes',
  'onions',
  'carrots',
  'peas',
  'sausages',
  'chops',
  'wings',
  'thighs',
  'portions',
  'wipes',
  'nappies',
  'diapers',
  'tissues',
  'biscuits',
  'sweets',
  'snacks',
  'flakes',
  'bags',
  'lighters',
  'towels',
  'vegetables',
  'buns',
]);

// Words that are definitely greeting/chatter rather than shopping items
const NON_ITEM_CHATTER = new Set([
  'hello',
  'hi',
  'hey',
  'thanks',
  'thank you',
  'ok',
  'okay',
  'yes',
  'no',
  'done',
  'finished',
  'stop',
  'shopping list',
  'grocery list',
  'my list',
  'the list',
  'list',
  'nothing',
  'bye',
  'to',
  'of',
  'for',
  'a',
  'an',
  'some',
  'the',
]);

// Standalone single-word staples used to split space-separated dictation
// like "milk milk bread" without splitting unknown multi-word products.
const STANDALONE_STAPLES = new Set([
  'milk',
  'milks',
  'bread',
  'breads',
  'eggs',
  'egg',
  'butter',
  'margarine',
  'cheese',
  'sugar',
  'salt',
  'pepper',
  'rice',
  'pasta',
  'spaghetti',
  'flour',
  'coffee',
  'tea',
  'juice',
  'water',
  'coke',
  'cokes',
  'fanta',
  'sprite',
  'stoney',
  'pepsi',
  'cooldrink',
  'cooldrinks',
  'fizzer',
  'fizzers',
  'apples',
  'apple',
  'bananas',
  'banana',
  'oranges',
  'orange',
  'tomatoes',
  'tomato',
  'onions',
  'onion',
  'potatoes',
  'potato',
  'carrots',
  'carrot',
  'chicken',
  'beef',
  'mince',
  'boerewors',
  'wors',
  'bacon',
  'ham',
  'polony',
  'rusks',
  'amasi',
  'maas',
  'yoghurt',
  'yogurt',
  'cereal',
  'oats',
  'soap',
  'shampoo',
  'toothpaste',
  'bleach',
  'tissues',
  'napkins',
  'nappies',
  'diapers',
  'chips',
  'crisps',
  'biscuits',
  'bikkies',
  'chocolate',
  'jam',
  'honey',
  'marmite',
  'bovril',
  'mayonnaise',
  'mayo',
  'mustard',
  'vinegar',
  'oil',
  'yeast',
  'milkshake',
  'braai',
  'charcoal',
]);

// Canonical SA terms and brand expansion tokens for matching against catalogue
const SA_ALIAS_NORMALIZATION: Array<[RegExp, string]> = [
  [/\bm(?:ie|ee|ea)l(?:ie|y)\s*m(?:ea|e)le?\b/gi, 'maize meal'],
  [/\bmealie\s*m(?:ea|e)le?\b/gi, 'maize meal'],
  [/\bcokes?\b/gi, 'Coca-Cola'],
  [/\bcoca[\s-]+cola\b/gi, 'Coca-Cola'],
  [/\b(?:cool\s*drinks?|cold\s*drinks?|cooldrinks?)\b/gi, 'soft drink'],
  [/\bfizzers?\b/gi, 'fizzy drink'],
];

const SA_SEARCH_EXPANSIONS: Record<string, string[]> = {
  'coca-cola': ['coca', 'cola', 'coke', 'cooldrink', 'soda'],
  coke: ['coca', 'cola', 'coke', 'cooldrink'],
  'maize meal': ['maize', 'meal', 'mielie', 'mealie', 'iwisa', 'ace', 'white star', 'nyala', 'pap'],
  'soft drink': ['coca', 'cola', 'fanta', 'sprite', 'stoney', 'pepsi', 'creme', 'soda', 'cooldrink', 'twist', 'sparletta'],
  'fizzy drink': ['coca', 'cola', 'fanta', 'sprite', 'stoney', 'pepsi', 'creme', 'soda', 'cooldrink', 'twist', 'sparletta', 'fizzer'],
  braai: ['boerewors', 'braai', 'wors', 'chops', 'steak', 'charcoal', 'firelighter', 'spice', 'marinade'],
  rusks: ['rusks', 'rusk', 'ouma', 'buttermilk'],
  amasi: ['amasi', 'maas', 'clover', 'inkomazi'],
  maas: ['maas', 'amasi', 'inkomazi'],
  sasko: ['sasko', 'bread', 'flour'],
  albany: ['albany', 'bread'],
  clover: ['clover', 'milk', 'cheese', 'juice', 'amasi', 'butter'],
  iwisa: ['iwisa', 'maize', 'meal'],
  ace: ['ace', 'maize', 'meal'],
  koo: ['koo', 'beans', 'corn', 'peaches', 'jam'],
  rama: ['rama', 'margarine', 'spread'],
  sunlight: ['sunlight', 'dishwashing', 'liquid', 'soap', 'washing'],
  omo: ['omo', 'washing', 'powder', 'detergent'],
  simba: ['simba', 'chips', 'crisps'],
  lays: ['lays', 'chips', 'crisps'],
  ricoffy: ['ricoffy', 'coffee'],
  nescafe: ['nescafe', 'coffee'],
  'five roses': ['five', 'roses', 'tea'],
  'two minute noodles': ['minute', 'noodles', '2', 'maggi', 'indomie', 'kelloggs'],
};

const SA_DOMAIN_WORDS: string[] = [
  'milk',
  'bread',
  'eggs',
  'maize',
  'meal',
  'mielie',
  'coca-cola',
  'coke',
  'water',
  'butter',
  'margarine',
  'cheese',
  'cheddar',
  'sugar',
  'rice',
  'flour',
  'coffee',
  'ricoffy',
  'nescafe',
  'tea',
  'rooibos',
  'juice',
  'peanut',
  'toilet',
  'paper',
  'cooking',
  'sunflower',
  'olive',
  'baked',
  'beans',
  'tomato',
  'sauce',
  'chicken',
  'beef',
  'mince',
  'boerewors',
  'braai',
  'rusks',
  'ouma',
  'amasi',
  'maas',
  'sasko',
  'albany',
  'clover',
  'iwisa',
  'ace',
  'koo',
  'rama',
  'sunlight',
  'omo',
  'simba',
  'lays',
  'yoghurt',
  'yogurt',
  'noodles',
  'two',
  'minute',
  'cooldrink',
  'fizzer',
  'soft',
  'fizzy',
  'drink',
  'potatoes',
  'onions',
  'tomatoes',
  'bananas',
  'apples',
  'oranges',
  'toothpaste',
  'shampoo',
  'soap',
];

function stripFillers(text: string): string {
  let out = text
    // Strip conversational filler phrases (word boundaries, longest phrases first)
    .replace(
      /\b(?:i\s+would\s+like\s+to\s+buy|i\s+would\s+like\s+to\s+add|i\s+would\s+like|i'?d\s+like\s+to\s+add|i'?d\s+like|can\s+you\s+add|could\s+you\s+add|please\s+add|i\s+want\s+to\s+buy|i\s+want\s+to\s+add|i\s+want\s+to\s+get|i\s+need\s+to\s+buy|i\s+need\s+to\s+add|i\s+need\s+to\s+get|i\s+want|i\s+need|get\s+me|put|add|a\s+list\s+of|on\s+to\s+my\s+list|on\s+my\s+list|to\s+my\s+list|to\s+the\s+list|on\s+the\s+list|please|uh+|um+|erm+)\b/gi,
      ' '
    )
    // Turn "and also" into explicit separator so items on both sides stay separate
    .replace(/\band\s+also\b/gi, ' , ')
    // Remove filler determiners ("some of", "some", "the") unless part of a protected phrase
    .replace(/\b(?:some\s+of|some|the)\b/gi, ' ');

  out = out.replace(/\s+/g, ' ').trim();
  return out;
}

function protectPhrases(text: string): {
  text: string;
  restore: (s: string) => string;
  placeholders: Map<string, string>;
} {
  const placeholders = new Map<string, string>();
  let protectedText = text;
  let counter = 0;

  // Protect decimal numbers like 2.5 or 1.5 so sentence splitting on "." does not break them
  protectedText = protectedText.replace(/\b(\d+)\.(\d+)\b/g, (_m, a, b) => {
    const token = `§dec${counter++}§`;
    placeholders.set(token, `${a}.${b}`);
    return token;
  });

  // Protect known multi-word grocery products (longest first)
  for (const phrase of PROTECTED_MULTIWORD_PRODUCTS) {
    const escaped = phrase.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s+');
    const re = new RegExp(`(?<![a-z0-9])${escaped}(?![a-z0-9])`, 'gi');
    protectedText = protectedText.replace(re, (matched) => {
      const token = `§mw${counter++}§`;
      placeholders.set(token, matched.toLowerCase().replace(/\s+/g, ' '));
      return token;
    });
  }

  const restore = (s: string): string => {
    let res = s;
    for (const [token, original] of placeholders.entries()) {
      res = res.split(token).join(original);
    }
    return res;
  };

  return {text: protectedText, restore, placeholders};
}

function isProtectedToken(token: string): boolean {
  return /^§mw\d+§$/.test(token);
}

function isQuantityToken(token: string): boolean {
  return /^\d+$/.test(token) || Object.prototype.hasOwnProperty.call(NUMBER_WORDS, token);
}

function splitUnpunctuatedStaples(chunk: string): string[] {
  const words = chunk.trim().split(/\s+/).filter(Boolean);
  if (words.length < 2) return [chunk];

  // Never split if chunk contains measurement units or "of" / "x" multipliers
  if (words.some((w) => w === 'of' || w === 'x' || w === '×' || MEASURE_UNITS.has(w) || CONTAINER_UNIT_MAP[w])) {
    return [chunk];
  }

  // Check if all words are standalone staples, protected phrases, or quantity prefixes paired with a staple
  const groups: string[] = [];
  let i = 0;
  while (i < words.length) {
    const cur = words[i];
    if (isQuantityToken(cur) && i + 1 < words.length) {
      const next = words[i + 1];
      if (isProtectedToken(next) || STANDALONE_STAPLES.has(next)) {
        groups.push(`${cur} ${next}`);
        i += 2;
        continue;
      }
      return [chunk];
    }
    if (isProtectedToken(cur) || STANDALONE_STAPLES.has(cur)) {
      groups.push(cur);
      i += 1;
      continue;
    }
    return [chunk];
  }

  return groups.length > 1 ? groups : [chunk];
}

function normalizeDisplaySingular(phrase: string): string {
  const cleaned = phrase.trim().replace(/\s+/g, ' ');
  if (!cleaned) return '';
  const lower = cleaned.toLowerCase();

  if (SINGULAR_OVERRIDES[lower]) return SINGULAR_OVERRIDES[lower];

  const words = lower.split(' ');
  const last = words[words.length - 1];
  if (KEEP_PLURAL_WORDS.has(last)) {
    return words.join(' ');
  }
  if (SINGULAR_OVERRIDES[last]) {
    words[words.length - 1] = SINGULAR_OVERRIDES[last];
    return words.join(' ');
  }
  if (last.length > 3 && last.endsWith('s') && !last.endsWith('ss') && !last.endsWith('us')) {
    // Only strip trailing 's' on known singularizable grocery words or simple countables
    const stem = last.slice(0, -1);
    if (STANDALONE_STAPLES.has(stem) || CONTAINER_UNIT_MAP[stem]) {
      words[words.length - 1] = stem;
    }
  }
  return words.join(' ');
}

function applySaCanonicalName(rawName: string): {displayName: string; searchKey: string} {
  let out = rawName.trim().replace(/\s+/g, ' ');
  for (const [re, replacement] of SA_ALIAS_NORMALIZATION) {
    out = out.replace(re, replacement);
  }
  out = out.trim().replace(/\s+/g, ' ');

  // Deduplication/matching key ignores superficial connector differences
  const searchKey = out
    .toLowerCase()
    .replace(/\b(?:loaf|tin|bottle|can|pack)\s+of\s+/g, (m) => m)
    .trim();

  return {displayName: out, searchKey};
}

interface ExtractedChunk {
  quantity: number;
  unit?: string;
  name: string;
}

function extractQuantityAndUnit(
  chunk: string,
  restore: (s: string) => string
): ExtractedChunk | null {
  let work = chunk.trim().replace(/\s+/g, ' ');
  if (!work) return null;

  let quantity = 1;
  let unit: string | undefined;

  // 1. Trailing or leading explicit multiplier: "milk x2", "milk x 2", "2x milk"
  const trailingMult = work.match(/^(.+?)\s*[x×]\s*(\d+)\s*$/i);
  const leadingMult = work.match(/^(\d+)\s*[x×]\s*(.+)$/i);
  if (trailingMult) {
    const num = Number(trailingMult[2]);
    if (num >= 1 && num <= 99) {
      quantity = num;
      work = trailingMult[1].trim();
    }
  } else if (leadingMult) {
    const num = Number(leadingMult[1]);
    if (num >= 1 && num <= 99) {
      quantity = num;
      work = leadingMult[2].trim();
    }
  }

  // 2. Half a dozen / a dozen / N dozen
  if (/\bhalf\s+(?:a\s+)?dozen(?:\s+of)?\b/i.test(work)) {
    quantity = 6;
    work = work.replace(/\bhalf\s+(?:a\s+)?dozen(?:\s+of)?\b/gi, ' ').trim();
  } else {
    const dozenMatch = work.match(/\b(?:(\d+|one|two|three|four|five|six|a)\s+)?dozen(?:\s+of)?\b/i);
    if (dozenMatch) {
      const prefix = dozenMatch[1]?.toLowerCase();
      const mult = !prefix || prefix === 'a' ? 1 : NUMBER_WORDS[prefix] ?? Number(prefix) ?? 1;
      if (mult >= 1 && mult <= 12) {
        quantity = mult * 12;
        work = work.replace(dozenMatch[0], ' ').trim();
      }
    }
  }

  // 3. Leading quantity + compact measure unit like "2l milk", "2kg maize meal", "500ml cream"
  // or spaced measure unit like "2 litres milk", "2 litres of milk", "5 kg maize meal"
  const spacedMeasureMatch = work.match(
    /^(.+?)\s+(kgs?|kilos?|g|gr|gms?|grams?|litres?|liters?|ltrs?|l|ml)\b(?:\s+of\b)?\s+(.+)$/i
  );
  const resolvedSpacedNum = spacedMeasureMatch ? restore(spacedMeasureMatch[1]).trim() : '';
  if (spacedMeasureMatch && /^\d+(?:\.\d+)?$/.test(resolvedSpacedNum)) {
    const rawUnit = spacedMeasureMatch[2].toLowerCase();
    const restItem = normalizeDisplaySingular(restore(spacedMeasureMatch[3]));
    unit = rawUnit === 'litres' || rawUnit === 'liters' ? 'litres' : MEASURE_UNIT_NORMALIZE[rawUnit] || rawUnit;
    work = `${resolvedSpacedNum} ${rawUnit} ${restItem}`.replace(/\s+/g, ' ').trim();
    return {quantity, unit, name: work};
  }

  const compactMeasureMatch = work.match(
    /^([^\s]+?)(kgs?|kilos?|g|gr|gms?|grams?|litres?|liters?|ltrs?|l|ml)\b(?:\s+of\b)?\s+(.+)$/i
  );
  const resolvedCompactNum = compactMeasureMatch ? restore(compactMeasureMatch[1]).trim() : '';
  if (compactMeasureMatch && /^\d+(?:\.\d+)?$/.test(resolvedCompactNum)) {
    const rawUnit = compactMeasureMatch[2].toLowerCase();
    const restItem = normalizeDisplaySingular(restore(compactMeasureMatch[3]));
    unit = MEASURE_UNIT_NORMALIZE[rawUnit] || rawUnit;
    work = `${resolvedCompactNum}${rawUnit} ${restItem}`.replace(/\s+/g, ' ').trim();
    return {quantity, unit, name: work};
  }

  // 4. Leading count + container unit: "a loaf of bread", "two loaves of bread", "2 tins of baked beans", "3 bottles water"
  const containerMatch = work.match(
    /^(a|an|\d+|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)\s+(packs?|pks?|pcks?|loaf|loaves|tins?|bottles?|cans?)\b(?:\s+(of)\b)?\s+(.+)$/i
  );
  if (containerMatch) {
    const qToken = containerMatch[1].toLowerCase();
    const parsedQty =
      qToken === 'a' || qToken === 'an'
        ? 1
        : NUMBER_WORDS[qToken] ?? Math.max(1, Math.min(99, Number(qToken) || 1));
    quantity = quantity > 1 ? quantity : parsedQty;
    const rawUnit = containerMatch[2].toLowerCase();
    const normUnit = CONTAINER_UNIT_MAP[rawUnit] || rawUnit;
    unit = normUnit;
    const hasOf = Boolean(containerMatch[3]);
    const restItem = normalizeDisplaySingular(restore(containerMatch[4]));
    const finalName = hasOf
      ? `${normUnit} of ${restItem}`
      : `${normUnit} ${restItem}`;
    return {quantity, unit, name: finalName.trim()};
  }

  // Standalone container prefix without number, e.g. "loaf of bread"
  const bareContainerMatch = work.match(
    /^(packs?|pks?|pcks?|loaf|loaves|tins?|bottles?|cans?)\s+(?:(of)\s+)?(.+)$/i
  );
  if (bareContainerMatch) {
    const rawUnit = bareContainerMatch[1].toLowerCase();
    const normUnit = CONTAINER_UNIT_MAP[rawUnit] || rawUnit;
    unit = normUnit;
    const hasOf = Boolean(bareContainerMatch[2]);
    const restItem = normalizeDisplaySingular(restore(bareContainerMatch[3]));
    const finalName = hasOf
      ? `${normUnit} of ${restItem}`
      : `${normUnit} ${restItem}`;
    return {quantity, unit, name: finalName.trim()};
  }

  // 5. Simple leading digit or word quantity: "2 milk", "two milks", "three §mw0§"
  const simpleQtyMatch = work.match(
    /^(\d+|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)\s+(.+)$/i
  );
  if (simpleQtyMatch) {
    const qToken = simpleQtyMatch[1].toLowerCase();
    const parsedQty = NUMBER_WORDS[qToken] ?? Number(qToken);
    if (parsedQty >= 1 && parsedQty <= 99) {
      quantity = quantity > 1 ? quantity : parsedQty;
      work = simpleQtyMatch[2].trim();
    }
  } else if (/^(?:a|an)\s+(.+)$/i.test(work)) {
    work = work.replace(/^(?:a|an)\s+/i, '').trim();
  }

  // Now restore any protected multi-word products & decimals
  work = restore(work).replace(/\s+/g, ' ').trim();
  if (!work || NON_ITEM_CHATTER.has(work.toLowerCase())) {
    return null;
  }

  // Detect any embedded measure unit even without leading qty change (e.g. "milk 2 litres" or "flour 2kg")
  if (!unit) {
    const embeddedUnit = work.match(
      /\b\d+(?:\.\d+)?\s*(kgs?|kilos?|g|gr|gms?|grams?|litres?|liters?|ltrs?|ml|l)\b/i
    );
    if (embeddedUnit) {
      const rawU = embeddedUnit[1].toLowerCase();
      unit = rawU === 'litres' || rawU === 'liters' ? 'litres' : MEASURE_UNIT_NORMALIZE[rawU] || rawU;
    }
  }

  const normalizedName = normalizeDisplaySingular(work);
  if (!normalizedName || NON_ITEM_CHATTER.has(normalizedName.toLowerCase())) {
    return null;
  }

  return {quantity, unit, name: normalizedName};
}

/**
 * Bounded Damerau-Levenshtein distance for mis-heard speech tokens.
 */
export function damerauLevenshtein(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  if (a === b) return 0;
  if (m === 0) return n;
  if (n === 0) return m;

  const dp: number[][] = Array.from({length: m + 1}, () =>
    new Array<number>(n + 1).fill(0)
  );
  for (let i = 0; i <= m; i++) dp[i][0] = i;
  for (let j = 0; j <= n; j++) dp[0][j] = j;

  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      let best = Math.min(
        dp[i - 1][j] + 1,
        dp[i][j - 1] + 1,
        dp[i - 1][j - 1] + cost
      );
      if (
        i > 1 &&
        j > 1 &&
        a[i - 1] === b[j - 2] &&
        a[i - 2] === b[j - 1]
      ) {
        best = Math.min(best, dp[i - 2][j - 2] + cost);
      }
      dp[i][j] = best;
    }
  }
  return dp[m][n];
}

function getFuzzyLimit(wordLen: number): number {
  if (wordLen <= 3) return 0;
  if (wordLen <= 5) return 1;
  return 2;
}

const MATCH_IGNORE_TOKENS = new Set([
  'of',
  'the',
  'a',
  'an',
  'loaf',
  'tin',
  'bottle',
  'can',
  'pack',
  'litre',
  'litres',
  'l',
  'ml',
  'kg',
  'g',
  'soft',
  'fizzy',
  'drink',
]);

function buildQuerySearchTokens(itemName: string): {
  coreTokens: string[];
  expandedTokens: string[];
} {
  const lower = itemName.toLowerCase();
  const norm = normalizeSaText(lower);
  const rawTokens = norm
    .replace(/[^\w\s-]/g, ' ')
    .split(/\s+/)
    .filter(
      (t) =>
        t.length >= 2 &&
        !MATCH_IGNORE_TOKENS.has(t) &&
        !/^\d+(?:[.,]\d+)?(?:kg|g|l|ml|litres?)?$/.test(t)
    );

  const expanded = new Set<string>(rawTokens);
  for (const [key, extras] of Object.entries(SA_SEARCH_EXPANSIONS)) {
    if (lower.includes(key) || rawTokens.includes(key)) {
      for (const ex of extras) expanded.add(ex);
    }
  }

  return {
    coreTokens: rawTokens,
    expandedTokens: [...expanded],
  };
}

/**
 * Corrects minor mis-heard words against South African grocery terms & catalogue tokens
 * only when there is no exact match.
 */
function fuzzyMatchToken(
  token: string,
  prodTokens: Set<string>,
  prodNameWords: string[]
): number {
  if (prodTokens.has(token)) return 3;

  const limit = getFuzzyLimit(token.length);
  if (limit === 0) return 0;

  let bestDist = Infinity;
  for (const w of prodNameWords) {
    if (Math.abs(w.length - token.length) > limit) continue;
    const d = damerauLevenshtein(token, w);
    if (d <= limit && d < bestDist) {
      bestDist = d;
    }
  }
  if (bestDist === 1) return 2.2;
  if (bestDist === 2) return 1.5;
  return 0;
}

export function matchItemAgainstCatalogue(
  itemName: string,
  catalogue: IndexedProduct[]
): {matchedProduct: MatchedCatalogueProduct | null; matchScore: number} {
  if (!catalogue || catalogue.length === 0) {
    return {matchedProduct: null, matchScore: 0};
  }

  const {coreTokens, expandedTokens} = buildQuerySearchTokens(itemName);
  if (coreTokens.length === 0 && expandedTokens.length === 0) {
    return {matchedProduct: null, matchScore: 0};
  }

  const lowerName = itemName.toLowerCase();
  const isAliasFamily = Boolean(
    SA_SEARCH_EXPANSIONS[lowerName] ||
      Object.keys(SA_SEARCH_EXPANSIONS).some((k) => lowerName.includes(k))
  );

  // 1. Prefer the app's full SA-aware matcher first (filters out chocolate/chips/spice for staples like milk & bread)
  const cleanSearchQuery = coreTokens.join(' ') || lowerName;
  const {needs} = matchShoppingList(cleanSearchQuery, catalogue);
  if (needs.length > 0) {
    const pickIds = Object.values(needs[0].picks).filter(
      (id): id is string => Boolean(id)
    );
    if (pickIds.length > 0) {
      const idSet = new Set(pickIds);
      const pickedProducts = catalogue
        .filter((p) => idSet.has(p.id))
        .sort((a, b) => {
          const ap = a.cardPrice > 0 && a.cardPrice < a.price ? a.cardPrice : a.price;
          const bp = b.cardPrice > 0 && b.cardPrice < b.price ? b.cardPrice : b.price;
          return ap - bp;
        });
      const best = pickedProducts[0];
      if (best) {
        return {
          matchedProduct: {
            id: best.id,
            name: best.name,
            store: best.store,
            price:
              best.cardPrice > 0 && best.cardPrice < best.price
                ? best.cardPrice
                : best.price,
          },
          matchScore: 10,
        };
      }
    }
  }

  // 2. Fuzzy + SA synonym fallback (for mis-heard words & brand families like "fizzer", "braai", "mielie mele")
  let bestProd: IndexedProduct | null = null;
  let bestScore = 0;

  for (let i = 0; i < catalogue.length; i++) {
    const prod = catalogue[i];
    const prodWords = prod.lowerName
      .replace(/[^\w\s-]/g, ' ')
      .split(/\s+/)
      .filter((w) => w.length >= 2);
    const prodSet = prod.searchTokenSet ?? new Set(prodWords);

    let score = 0;
    let coreExactOrFuzzyHits = 0;

    for (const tok of coreTokens) {
      const pts = fuzzyMatchToken(tok, prodSet, prodWords);
      if (pts > 0) {
        score += pts;
        coreExactOrFuzzyHits++;
      } else if (prod.lowerName.includes(tok) && tok.length >= 4) {
        score += 2;
        coreExactOrFuzzyHits++;
      }
    }

    let aliasHits = 0;
    for (const tok of expandedTokens) {
      if (prodSet.has(tok) || prod.lowerName.includes(tok)) {
        score += 1.25;
        aliasHits++;
      }
    }

    if (
      coreTokens.length > 0 &&
      coreExactOrFuzzyHits === 0 &&
      (!isAliasFamily || aliasHits === 0)
    ) {
      continue;
    }

    // For non-alias multi-word queries (e.g. "handmade chutney"), require ALL core words to match
    // so arbitrary/custom items stay marked as unmatched instead of false-matching snacks or chips.
    if (
      coreTokens.length >= 2 &&
      !isAliasFamily &&
      coreExactOrFuzzyHits < coreTokens.length
    ) {
      continue;
    }

    if (coreExactOrFuzzyHits === coreTokens.length && coreTokens.length > 0) {
      score += 2;
    }

    if (
      score > bestScore ||
      (score === bestScore && bestProd && prod.price < bestProd.price)
    ) {
      bestScore = score;
      bestProd = prod;
    }
  }

  const minThreshold = isAliasFamily ? 1.2 : 2.0;
  if (!bestProd || bestScore < minThreshold) {
    return {matchedProduct: null, matchScore: 0};
  }

  return {
    matchedProduct: {
      id: bestProd.id,
      name: bestProd.name,
      store: bestProd.store,
      price:
        bestProd.cardPrice > 0 && bestProd.cardPrice < bestProd.price
          ? bestProd.cardPrice
          : bestProd.price,
    },
    matchScore: Number(bestScore.toFixed(2)),
  };
}

/**
 * Best-effort correction of minor speech typos on SA grocery words (e.g. "mielie mele" -> "mielie meal" -> "maize meal").
 */
function snapKnownSaTypo(itemName: string): string {
  const words = itemName.split(/\s+/);
  if (words.length > 3) return itemName;
  const corrected = words.map((w) => {
    const low = w.toLowerCase();
    if (low.length < 4 || /^\d/.test(low)) return w;
    if (SA_DOMAIN_WORDS.includes(low)) return w;
    const limit = getFuzzyLimit(low.length);
    let bestWord = w;
    let bestDist = Infinity;
    for (const candidate of SA_DOMAIN_WORDS) {
      if (Math.abs(candidate.length - low.length) > Math.max(limit, 2)) continue;
      const d = damerauLevenshtein(low, candidate);
      if (d <= 1 && d < bestDist) {
        bestDist = d;
        bestWord = candidate;
      }
    }
    return bestWord;
  });
  return corrected.join(' ');
}

/**
 * Deterministic voice shopping-list parser (zero AI / zero external calls).
 * Turns spoken utterances like:
 *   "I want two milks and a loaf of bread"
 * into normalized, deduplicated, catalogue-matched ListItem objects.
 */
export function parseShoppingList(
  text: string,
  catalogue: IndexedProduct[] = []
): ListItem[] {
  const trimmed = (text || '').trim().replace(/\s+/g, ' ');
  if (!trimmed) return [];

  const lower = trimmed.toLowerCase();

  // 1. Protect multi-word product names and decimal numbers BEFORE stripping/splitting
  const {text: protectedText, restore} = protectPhrases(lower);

  // 2. Remove intro / conversational filler phrases
  const withoutFillers = stripFillers(protectedText);
  if (!withoutFillers) return [];

  // 3. Split on explicit delimiters: commas, semicolons, newlines, sentence punctuation, and connectors
  const delimiterSplit = withoutFillers
    .split(/(?:[,;\n.!?]+|\b(?:and|plus|then|also)\b)/gi)
    .map((part) => part.trim())
    .filter(Boolean);

  // 4. Split consecutive unpunctuated staples like "milk milk bread" while keeping protected placeholders intact
  const protectedSegments: string[] = [];
  for (const seg of delimiterSplit) {
    const subParts = splitUnpunctuatedStaples(seg);
    for (const sub of subParts) {
      const cleanedSub = sub.trim().replace(/\s+/g, ' ');
      if (cleanedSub) protectedSegments.push(cleanedSub);
    }
  }

  // 5. Extract quantities, units, normalizations, and merge duplicates in spoken order
  const itemsByKey = new Map<string, ListItem>();

  protectedSegments.forEach((protSeg, index) => {
    const extracted = extractQuantityAndUnit(protSeg, restore);
    if (!extracted) return;

    const rawSeg = restore(protSeg).trim().replace(/\s+/g, ' ');
    const snapped = snapKnownSaTypo(extracted.name);
    const {displayName} = applySaCanonicalName(snapped);
    if (!displayName) return;

    const match = matchItemAgainstCatalogue(displayName, catalogue);

    const dedupeKey = `${displayName.toLowerCase()}::${extracted.unit || ''}`;
    const existing = itemsByKey.get(dedupeKey);
    if (existing) {
      existing.quantity = Math.min(99, existing.quantity + extracted.quantity);
      existing.raw = `${existing.raw}, ${rawSeg}`;
      return;
    }

    itemsByKey.set(dedupeKey, {
      id: `voice-${index}-${displayName.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
      raw: rawSeg,
      name: displayName,
      normalizedQuery:
        extracted.quantity > 1
          ? `${extracted.quantity}x ${displayName}`
          : displayName,
      quantity: extracted.quantity,
      unit: extracted.unit,
      matchedProduct: match.matchedProduct,
      isCustom: match.matchedProduct === null,
      matchScore: match.matchScore,
    });
  });

  return Array.from(itemsByKey.values());
}
