import type {CatalogueMeta, CategoryKey, IndexedProduct, ShopKey} from '../types/grocery';
import {filterCurrentSpecials} from './format';
import {matchShoppingList} from './matcher';
import {
  classifyProductType,
  inferQueryTypeSpec,
  type ProductType,
} from './productType';

export interface MatchingBenchmarkItem {
  id: number;
  query: string;
  expectedType: string;
  allowedProductTypes?: ProductType[];
  allowedCategories: CategoryKey[];
  mustMatch?: RegExp;
  rejectPatterns: RegExp[];
  note?: string;
}

export interface BenchmarkJudgment {
  status: 'correct' | 'wrong' | 'missed';
  reason?: string;
}

export interface ShopBenchmarkScore {
  shop: ShopKey;
  currentItems: number;
  matched: number;
  correct: number;
  wrong: number;
  missed: number;
  accuracyPct: number;
  wrongExamples: Array<{query: string; productName: string; category: CategoryKey; reason: string}>;
}

export interface FullBenchmarkReport {
  todayIso: string;
  totalItems: number;
  activeShops: ShopKey[];
  expiredShops: ShopKey[];
  perShop: ShopBenchmarkScore[];
  itemsWithAnyWrongMatch: number;
  itemsCleanAcrossMatchedShops: number;
  totalWrongMatches: number;
}

const PET_RE = /\b(?:dog|cat|puppy|kitten|pet|bird|hamster|rabbit)\s*(?:food|treats?|chews?|litter|biscuits?|pellets?|wet|dry|gravy|jelly|chunks?|pouches?)\b|\bwhiskas\b|\bpedigree\b|\bfriskies\b|\bbobtail\b|\bmontego\b|\broyal\s*canin\b|\bhills\b|\boptiwoof\b|\bfelis\b/i;
const PERSONAL_CARE_RE = /\b(?:shampoo|conditioner|body\s*(?:wash|lotion|butter|oil|scrub|mist|cream|spray)|face\s*(?:wash|scrub|mask|cream|serum|cleanser|toner)|shower\s*gel|soap\s*bar|bar\s*soap|bath\s*(?:oil|salt|salts|bomb|foam|gel|milk)|hair\s*(?:mask|oil|serum|dye|colour|color|spray|gel|cream|mousse)|skin\s*(?:oil|cream|care|lotion)|lip\s*(?:balm|gloss|liner|oil|tint|scrub)|deodorant|perfume|cologne|eau\s*de|mascara|foundation|serum|cleanser|moisturis|spf\s*\d*|sunscreen|toothpaste|mouthwash|lotion|hand\s*(?:cream|wash|lotion)|foot\s*(?:cream|scrub)|tissue\s*oil|bio[- ]?oil|nail\s*polish|cotton\s*pads?|wipes?)\b/i;
const HARDWARE_APPLIANCE_RE = /\b(?:mug|mugs|cup|cups|saucer|plate|bowl|dish|cooking\s*pot|sauce\s*pot|flower\s*pot|frying\s*pan|sauce\s*pan|muffin\s*pan|baking\s*pan|roasting\s*pan|cake\s*pan|kettle|toaster|blender|maker|machine|filter|plunger|french\s*press|grinder|holder|dispenser|rack|tray|knife|fork|spoon|spatula|peeler|slicer|can\s*opener|chopping\s*board|cutting\s*board|ironing\s*board|cheese\s*board|bread\s*board|container|jar\s+empty|water\s*bottle|baby\s*bottle|hot\s*water\s*bottle|flask|thermos|tumbler|coffee\s*table|dining\s*table|cloth|napkin|towel|glove|sponge|brush|scourer|mat|candle|diffuser|spray|freshener|polish|wax|cleaner|detergent|bleach|pod|pods|vape|cable|charger|phone|laptop|toy|doll|book|folder|pen|pencil|gift\s*bag|lunch\s*bag|shopping\s*bag|cooler\s*bag|tote\s*bag|school\s*bag|backpack)\b/i;
const BABY_NON_STAPLE_RE = /\b(?:purity|cerelac|baby\s*(?:food|cereal|formula|pouch|jar|wipes?|oil|wash|lotion|powder|shampoo)|toddler|stage\s*\d)\b/i;
const ALCOHOL_RE = /\b(?:wine|beer|lager|cider|ale|stout|vodka|gin|rum|whisky|whiskey|brandy|liqueur|spirit|tequila|savanna|hunter'?s|brutal\s*fruit|flying\s*fish|castle\s+lite|black\s*label|heineken|amstel|windhoek|smirnoff|klipdrift|richelieu|amarula|baileys|muskadel|sherry|port)\b/i;

export const SA_MATCHING_BENCHMARK: MatchingBenchmarkItem[] = [
  // ── Dairy & Eggs (1–10) ──
  {
    id: 1,
    query: 'milk',
    expectedType: 'Fresh or long-life dairy milk',
    allowedCategories: ['dairy'],
    mustMatch: /\bmilk\b/i,
    rejectPatterns: [
      PERSONAL_CARE_RE,
      PET_RE,
      BABY_NON_STAPLE_RE,
      HARDWARE_APPLIANCE_RE,
      /\b(?:chocolate|dairy\s*milk|cadbury|milky|milkshake|biscuit|cookie|tart|cake|fudge|caramel|powder|condensed|evaporated|creamer|ice\s*cream|yoghurt|yogurt|cheese|butter|oat|almond|soy|coconut|rice\s*milk|soap)\b/i,
    ],
    note: 'Must be plain dairy milk, not Cadbury Dairy Milk, body milk, coconut milk, or milk tart.',
  },
  {
    id: 2,
    query: 'full cream milk 2l',
    expectedType: 'Full cream dairy milk (2L)',
    allowedCategories: ['dairy'],
    mustMatch: /\bmilk\b/i,
    rejectPatterns: [
      PERSONAL_CARE_RE,
      PET_RE,
      BABY_NON_STAPLE_RE,
      /\b(?:chocolate|biscuit|condensed|evaporated|powder|creamer|milkshake|ice\s*cream|almond|oat|soy|coconut|skim|fat\s*free)\b/i,
    ],
  },
  {
    id: 3,
    query: 'long life milk',
    expectedType: 'UHT / long-life dairy milk',
    allowedCategories: ['dairy'],
    mustMatch: /\b(?:milk|uht|long\s*life|everfresh)\b/i,
    rejectPatterns: [
      PERSONAL_CARE_RE,
      PET_RE,
      BABY_NON_STAPLE_RE,
      /\b(?:chocolate|biscuit|condensed|evaporated|milkshake|creamer|almond|oat|soy|coconut)\b/i,
    ],
  },
  {
    id: 4,
    query: 'eggs',
    expectedType: 'Whole fresh chicken eggs',
    allowedCategories: ['dairy'],
    mustMatch: /\beggs?\b/i,
    rejectPatterns: [
      PERSONAL_CARE_RE,
      PET_RE,
      HARDWARE_APPLIANCE_RE,
      /\b(?:sandwich|sandwiches|wrap|roll|bun|burger|pie|quiche|salad|mayo|mayonnaise|noodle|pasta|linguini|spaghetti|easter|chocolate|candy|marshmallow|kinder|cadbury|beacon|creme\s*egg|egg\s*cup|egg\s*white\s*powder|custard|fried\s*egg|egg\s*fried|eggplant|aubergine|vibrat\w*|separator|slicer|poacher|timer|surprise\s*eggs?|boiled\s*eggs?|hard[- ]?boiled|soft[- ]?boiled|poached|scrambled|pickled|multi[- ]?colou?red|speckled|novelty|egg\s+special)\b/i,
    ],
    note: 'Must not match egg sandwiches, hair conditioner, pasta, chocolate Easter eggs, vibrating eggs, yolk separators, surprise eggs, or single boiled eggs.',
  },
  {
    id: 5,
    query: 'large eggs 18',
    expectedType: 'Whole fresh eggs (18 pack)',
    allowedCategories: ['dairy'],
    mustMatch: /\beggs?\b/i,
    rejectPatterns: [
      PERSONAL_CARE_RE,
      PET_RE,
      HARDWARE_APPLIANCE_RE,
      /\b(?:sandwich|wrap|pasta|noodle|easter|chocolate|candy|marshmallow|eggplant|mayo|vibrat\w*|separator|slicer|poacher|timer|surprise\s*eggs?|boiled\s*eggs?|hard[- ]?boiled|soft[- ]?boiled|poached|scrambled|pickled|multi[- ]?colou?red|speckled|novelty)\b/i,
    ],
  },
  {
    id: 6,
    query: 'butter',
    expectedType: 'Dairy butter',
    allowedCategories: ['dairy'],
    mustMatch: /\bbutter\b/i,
    rejectPatterns: [
      PERSONAL_CARE_RE,
      PET_RE,
      HARDWARE_APPLIANCE_RE,
      /\b(?:peanut|almond|cashew|nut|shea|cocoa|body|lip|hair|hand|chicken|popcorn|biscuit|cookie|shortbread|toffee|scotch|croissant|muffin|roll|cake|rusk|sauce|beans|lettuce|butternut|squash|margarine|spread|rama|flora|stork)\b/i,
    ],
    note: 'Must be dairy butter, not peanut butter, body butter, butter biscuits, or butternut.',
  },
  {
    id: 7,
    query: 'margarine',
    expectedType: 'Margarine / spread',
    allowedCategories: ['dairy'],
    mustMatch: /\b(?:margarine|spread|rama|flora|stork|sunshine\s*d|blossom|wooden\s*spoon|holsum)\b/i,
    rejectPatterns: [
      PERSONAL_CARE_RE,
      HARDWARE_APPLIANCE_RE,
      /\b(?:peanut|chocolate|jam|honey|biscuit|cake|rusk|croissant)\b/i,
    ],
  },
  {
    id: 8,
    query: 'cheddar cheese',
    expectedType: 'Cheddar cheese',
    allowedCategories: ['dairy'],
    mustMatch: /\b(?:cheddar|cheese)\b/i,
    rejectPatterns: [
      PET_RE,
      HARDWARE_APPLIANCE_RE,
      /\b(?:chips?|crisps?|niknaks|doritos|simba|curls?|popcorn|cracker|biscuit|tuc|dip|sauce|soup|pasta|macaroni|pizza|pie|sandwich|burger|puffs?|grater|board|cake|cheesecake|spread|flavour)\b/i,
    ],
  },
  {
    id: 9,
    query: 'yoghurt',
    expectedType: 'Dairy yoghurt',
    allowedCategories: ['dairy'],
    mustMatch: /\byog(?:h)?urt\b/i,
    rejectPatterns: [
      PERSONAL_CARE_RE,
      PET_RE,
      BABY_NON_STAPLE_RE,
      /\b(?:covered|coated|raisin|biscuit|cookie|muesli|granola|bar|sweets?|candy|ice\s*cream|dressing|dip|sauce)\b/i,
    ],
  },
  {
    id: 10,
    query: 'amasi',
    expectedType: 'Fermented dairy amasi / maas',
    allowedCategories: ['dairy'],
    mustMatch: /\b(?:amasi|maas|inkomazi)\b/i,
    rejectPatterns: [PERSONAL_CARE_RE, PET_RE, HARDWARE_APPLIANCE_RE],
  },

  // ── Bakery & Bread (11–18) ──
  {
    id: 11,
    query: 'brown bread',
    expectedType: 'Brown bread loaf',
    allowedCategories: ['bakery'],
    mustMatch: /\b(?:bread|loaf)\b/i,
    rejectPatterns: [
      HARDWARE_APPLIANCE_RE,
      /\b(?:crumbs?|rusks?|stick|flour|premix|mix|toastie|sandwich|pudding|knife|bin|box|board|butter|rolls?|buns?|pita|wrap|garlic\s*bread|white\s*bread)\b/i,
    ],
  },
  {
    id: 12,
    query: 'white bread',
    expectedType: 'White bread loaf',
    allowedCategories: ['bakery'],
    mustMatch: /\b(?:bread|loaf)\b/i,
    rejectPatterns: [
      HARDWARE_APPLIANCE_RE,
      /\b(?:crumbs?|rusks?|stick|flour|premix|mix|sandwich|pudding|knife|bin|box|board|garlic\s*bread|brown\s*bread|wholewheat)\b/i,
    ],
  },
  {
    id: 13,
    query: 'burger buns',
    expectedType: 'Burger buns / rolls',
    allowedCategories: ['bakery'],
    mustMatch: /\b(?:buns?|rolls?)\b/i,
    rejectPatterns: [
      PET_RE,
      HARDWARE_APPLIANCE_RE,
      /\b(?:patty|patties|beef|chicken|veggie|sauce|cheese|relish|hot\s*cross|cinnamon)\b/i,
    ],
  },
  {
    id: 14,
    query: 'hot dog rolls',
    expectedType: 'Hot dog rolls',
    allowedCategories: ['bakery'],
    mustMatch: /\b(?:rolls?|buns?)\b/i,
    rejectPatterns: [
      PET_RE,
      HARDWARE_APPLIANCE_RE,
      /\b(?:vienna|sausage|frankfurter|russian|sauce|mustard|toilet\s*rolls?|kitchen\s*rolls?|paper\s*rolls?)\b/i,
    ],
  },
  {
    id: 15,
    query: 'rusks',
    expectedType: 'Bakery rusks',
    allowedCategories: ['bakery', 'snacks'],
    mustMatch: /\brusks?\b/i,
    rejectPatterns: [BABY_NON_STAPLE_RE, PET_RE, HARDWARE_APPLIANCE_RE],
  },
  {
    id: 16,
    query: 'wraps',
    expectedType: 'Tortilla / flatbread wraps',
    allowedCategories: ['bakery', 'pantry'],
    mustMatch: /\b(?:wraps?|tortillas?|flatbread)\b/i,
    rejectPatterns: [
      HARDWARE_APPLIANCE_RE,
      PERSONAL_CARE_RE,
      /\b(?:cling\s*wrap|plastic\s*wrap|bubble\s*wrap|gift\s*wrap|food\s*wrap|foil|bandage|chicken\s*wrap|beef\s*wrap|tuna\s*wrap|veggie\s*wrap|lunch\s*wrap|sandwich\s*wrap)\b/i,
    ],
    note: 'Must not match cling wrap, gift wrap, or ready-made deli wraps.',
  },
  {
    id: 17,
    query: 'croissants',
    expectedType: 'Bakery croissants',
    allowedCategories: ['bakery'],
    mustMatch: /\bcroissants?\b/i,
    rejectPatterns: [HARDWARE_APPLIANCE_RE, /\b(?:ham|cheese\s*&\s*ham|bacon|sandwich|filling)\b/i],
  },
  {
    id: 18,
    query: 'english muffins',
    expectedType: 'English muffins',
    allowedCategories: ['bakery'],
    mustMatch: /\bmuffins?\b/i,
    rejectPatterns: [HARDWARE_APPLIANCE_RE, /\b(?:tin|tray|pan|cup|cases?|liners?|mix|premix|chocolate|blueberry|bran|banana|vanilla|carrot)\b/i],
  },

  // ── Staples, Grains & Pasta (19–30) ──
  {
    id: 19,
    query: 'maize meal',
    expectedType: 'Maize meal / pap meal',
    allowedCategories: ['pantry'],
    mustMatch: /\b(?:maize\s*meal|mielie\s*meal|pap\b|iwisa|ace\b|white\s*star|nyala|super\s*sun)\b/i,
    rejectPatterns: [
      PET_RE,
      BABY_NON_STAPLE_RE,
      HARDWARE_APPLIANCE_RE,
      /\b(?:snack|chips?|crisps?|puffs?|biscuit|cracker|dog|cat)\b/i,
    ],
  },
  {
    id: 20,
    query: 'maize meal 5kg',
    expectedType: 'Maize meal (5kg)',
    allowedCategories: ['pantry'],
    mustMatch: /\b(?:maize\s*meal|mielie\s*meal|iwisa|ace\b|white\s*star|nyala|super\s*sun)\b/i,
    rejectPatterns: [PET_RE, BABY_NON_STAPLE_RE, /\b(?:snack|chips?|crisps?|puffs?)\b/i],
  },
  {
    id: 21,
    query: 'rice',
    expectedType: 'Dry cooking rice',
    allowedCategories: ['pantry'],
    mustMatch: /\brice\b/i,
    rejectPatterns: [
      PERSONAL_CARE_RE,
      PET_RE,
      BABY_NON_STAPLE_RE,
      HARDWARE_APPLIANCE_RE,
      /\b(?:cakes?|crackers?|crisps?|chips?|snacks?|milk|drink|paper|noodles?|vermicelli|vinegar|wine|pudding|risotto\s*sauce|cooker|steamer|mealie\s*rice|cereal|bars?|pops?|crispies|rice\s*krispies|soap|serum|toner)\b/i,
    ],
    note: 'Must be cooking rice, not rice cakes, rice milk, Rice Krispies, or rice cookers.',
  },
  {
    id: 22,
    query: 'tastic rice 2kg',
    expectedType: 'Tastic cooking rice (2kg)',
    allowedCategories: ['pantry'],
    mustMatch: /\brice\b/i,
    rejectPatterns: [PERSONAL_CARE_RE, /\b(?:cakes?|crackers?|cooker|milk|sauce|soup)\b/i],
  },
  {
    id: 23,
    query: 'samp',
    expectedType: 'Dried samp / samp & beans',
    allowedCategories: ['pantry'],
    mustMatch: /\bsamp\b/i,
    rejectPatterns: [PET_RE, PERSONAL_CARE_RE, /\b(?:sample|sampler|shampoo|ready\s*meal|deli|cooked)\b/i],
  },
  {
    id: 24,
    query: 'sugar',
    expectedType: 'Granulated white or brown sugar',
    allowedCategories: ['pantry'],
    mustMatch: /\bsugar\b/i,
    rejectPatterns: [
      PERSONAL_CARE_RE,
      HARDWARE_APPLIANCE_RE,
      /\b(?:free|less|no\s*added|zero|scrub|wax|paste|bowl|jar|spoon|canister|cinnamon\s*sugar|icing\s*sugar|castor|caster|sweets?|candy|cones?|cookies?|biscuits?|snap\s*peas|peas|plum|corn|glazed|papermints?|dentalmate|microbreath|breath\s*refresh\w*|mints?|contour|palette|bronzer|blush\w*|eyeshadow|highlighter|makeup|cosmetic\w*)\b/i,
    ],
    note: 'Must be sugar, not sugar-free drinks, mints, body scrubs, makeup contour palettes, sugar snap peas, or sugar bowls.',
  },
  {
    id: 25,
    query: 'brown sugar',
    expectedType: 'Brown sugar',
    allowedCategories: ['pantry'],
    mustMatch: /\bsugar\b/i,
    rejectPatterns: [PERSONAL_CARE_RE, HARDWARE_APPLIANCE_RE, /\b(?:free|scrub|wax|bowl|canister|sauce|boba|tea|papermints?|dentalmate|microbreath|mints?|contour|palette|bronzer|blush\w*|makeup)\b/i],
  },
  {
    id: 26,
    query: 'cake flour',
    expectedType: 'Cake wheat flour',
    allowedCategories: ['pantry', 'bakery'],
    mustMatch: /\bflour\b/i,
    rejectPatterns: [HARDWARE_APPLIANCE_RE, /\b(?:tortilla|wrap|noodle|paste|mix|premix|self\s*raising|bread\s*flour|maize|corn)\b/i],
  },
  {
    id: 27,
    query: 'bread flour',
    expectedType: 'White/brown bread wheat flour',
    allowedCategories: ['pantry', 'bakery'],
    mustMatch: /\bflour\b/i,
    rejectPatterns: [HARDWARE_APPLIANCE_RE, /\b(?:mix|premix|cake\s*flour|self\s*raising|corn|maize|almond|coconut)\b/i],
  },
  {
    id: 28,
    query: 'oats',
    expectedType: 'Rolled/jungle oats cereal',
    allowedCategories: ['pantry'],
    mustMatch: /\boats?\b/i,
    rejectPatterns: [
      PERSONAL_CARE_RE,
      PET_RE,
      /\b(?:milk|drink|beverage|biscuit|cookie|bar|bars|slice|cracker|muffin|bread|soap|lotion|wash|bath|cream|shampoo|oatmeal\s*stout)\b/i,
    ],
    note: 'Must be cooking oats, not oat milk, oat biscuits, oat bars, or oat soap.',
  },
  {
    id: 29,
    query: 'spaghetti',
    expectedType: 'Dry spaghetti pasta',
    allowedCategories: ['pantry'],
    mustMatch: /\bspaghetti\b/i,
    rejectPatterns: [HARDWARE_APPLIANCE_RE, /\b(?:sauce|bolognese|meatball|ready\s*meal|tinned|canned|in\s*tomato|hoops|rings|shapes|squash|strap)\b/i],
  },
  {
    id: 30,
    query: 'macaroni',
    expectedType: 'Dry macaroni pasta',
    allowedCategories: ['pantry'],
    mustMatch: /\bmacaroni\b/i,
    rejectPatterns: [HARDWARE_APPLIANCE_RE, /\b(?:cheese\s*sauce|mac\s*&\s*cheese|mac\s*and\s*cheese|ready\s*meal|cup|pot|instant|bowl|bake)\b/i],
  },

  // ── Cooking Oils, Sauces & Condiments (31–42) ──
  {
    id: 31,
    query: 'sunflower oil',
    expectedType: 'Sunflower cooking oil',
    allowedCategories: ['pantry'],
    mustMatch: /\b(?:sunflower|oil)\b/i,
    rejectPatterns: [PERSONAL_CARE_RE, HARDWARE_APPLIANCE_RE, /\b(?:seeds?(?!\s*oil)|tuna|pilchard|sardine|mayo|margarine|motor|engine|essential|massage|baby|bath|body|hair|skin)\b/i],
  },
  {
    id: 32,
    query: 'cooking oil 2l',
    expectedType: 'Vegetable/sunflower/canola cooking oil (2L)',
    allowedCategories: ['pantry'],
    mustMatch: /\boil\b/i,
    rejectPatterns: [PERSONAL_CARE_RE, HARDWARE_APPLIANCE_RE, /\b(?:motor|engine|essential|massage|baby|bath|body|hair|skin|tissue|bio[- ]?oil|spray|tuna|olive|coconut|castor)\b/i],
  },
  {
    id: 33,
    query: 'olive oil',
    expectedType: 'Olive cooking oil',
    allowedCategories: ['pantry'],
    mustMatch: /\bolive\s*oil\b/i,
    rejectPatterns: [PERSONAL_CARE_RE, HARDWARE_APPLIANCE_RE, /\b(?:tuna|sardine|pilchard|chips?|crisps?|cracker|biscuit|soap|shampoo|hair|body|baby|bath|oil\s*skin)\b/i],
  },
  {
    id: 34,
    query: 'tomato sauce',
    expectedType: 'Tomato sauce / ketchup bottle',
    allowedCategories: ['pantry'],
    mustMatch: /\b(?:tomato\s*sauce|ketchup|all\s*gold|heinz|wellington)\b/i,
    rejectPatterns: [HARDWARE_APPLIANCE_RE, /\b(?:pilchards?|sardines?|baked\s*beans|beans|tuna|pasta|spaghetti|fish|mackerel|soup|chips?|crisps?|flavour)\b/i],
    note: 'Must be bottled tomato sauce, not pilchards or baked beans in tomato sauce.',
  },
  {
    id: 35,
    query: 'mayonnaise',
    expectedType: 'Mayonnaise jar/squeeze',
    allowedCategories: ['pantry'],
    mustMatch: /\bmayo(?:nnaise)?\b/i,
    rejectPatterns: [HARDWARE_APPLIANCE_RE, /\b(?:tuna|chicken|egg|potato|coleslaw|salad|sandwich|wrap|roll|chips?|crisps?|flavour)\b/i],
  },
  {
    id: 36,
    query: 'chutney',
    expectedType: 'Bottled fruit chutney',
    allowedCategories: ['pantry'],
    mustMatch: /\bchutney\b/i,
    rejectPatterns: [HARDWARE_APPLIANCE_RE, /\b(?:chips?|crisps?|simba|lay'?s|doritos|niknaks|flavour|flavoured|biltong|chicken|pies?|sandwich|wrap|sauce\s*mix|marinade|noodles?)\b/i],
    note: 'Must be bottled chutney (e.g. Mrs Ball’s), not Simba Chutney chips.',
  },
  {
    id: 37,
    query: 'peanut butter',
    expectedType: 'Peanut butter jar',
    allowedCategories: ['pantry'],
    mustMatch: /\bpeanut\s*butter\b/i,
    rejectPatterns: [PERSONAL_CARE_RE, PET_RE, /\b(?:cookies?|biscuits?|chocolate|bar|bars|cereal|oats|ice\s*cream|sweets?|candy|balls?|puffs?|cups?|pretzel|milkshake|protein\s*powder|shake)\b/i],
  },
  {
    id: 38,
    query: 'jam',
    expectedType: 'Fruit jam / preserve jar',
    allowedCategories: ['pantry'],
    mustMatch: /\b(?:jam|preserve|marmalade|conserve)\b/i,
    rejectPatterns: [HARDWARE_APPLIANCE_RE, /\b(?:tomatoes?|tomato\b|biscuits?|cookies?|tart|cake|donut|doughnut|croissant|muffin|pastry|sandwich|sweets?|candy|pajamas?|pyjamas?)\b/i],
    note: 'Must be fruit jam, not jam tomatoes or jam tarts.',
  },
  {
    id: 39,
    query: 'honey',
    expectedType: 'Jarred/squeezed honey',
    allowedCategories: ['pantry'],
    mustMatch: /\bhoney\b/i,
    rejectPatterns: [
      PERSONAL_CARE_RE,
      HARDWARE_APPLIANCE_RE,
      /\b(?:mustard|sauce|marinade|glaze|dressing|tea|rooibos|oats|cereal|muesli|granola|bar|bars|biscuit|cookie|rusk|nuts?|peanuts?|cashews?|almonds?|popcorn|chips?|crisps?|yoghurt|yogurt|ham|bacon|chicken|wings|cough|lozenge|syrup|throat|shampoo|soap|mask|lip|balm|body|hand|cream|lotion|wax|dipper|jar\s*only|melon|honeydew|dew)\b/i,
    ],
    note: 'Must be pure honey, not honey mustard, honey roasted nuts, or honey soap.',
  },
  {
    id: 40,
    query: 'marmite',
    expectedType: 'Marmite savoury spread',
    allowedCategories: ['pantry'],
    mustMatch: /\bmarmite\b/i,
    rejectPatterns: [/\b(?:chips?|crisps?|peanuts?|nuts?|cashews?|rice\s*cakes?|crackers?|biscuits?|cheese|twists?|popcorn|flavour)\b/i],
  },
  {
    id: 41,
    query: 'salt',
    expectedType: 'Table/sea cooking salt',
    allowedCategories: ['pantry'],
    mustMatch: /\bsalt\b/i,
    rejectPatterns: [
      PERSONAL_CARE_RE,
      HARDWARE_APPLIANCE_RE,
      /\b(?:bath|epsom|foot|body|scrub|soak|lamps?|shaker|grinder\s*empty|mill|salted|vinegar|chips?|crisps?|popcorn|crackers?|biscuits?|nuts?|peanuts?|cashews?|butter|margarine|beef|pork|chicken|salmon|fish|cod|snoek|water|nasal|saline|spray|rinse|dishwasher|pool|chlorine|caramel)\b/i,
    ],
    note: 'Must be cooking/table salt, not bath salts, salted caramel, or salt & vinegar chips.',
  },
  {
    id: 42,
    query: 'white vinegar',
    expectedType: 'White spirit/cooking vinegar',
    allowedCategories: ['pantry'],
    mustMatch: /\bvinegar\b/i,
    rejectPatterns: [/\b(?:chips?|crisps?|salt\s*&\s*vinegar|salt\s+and\s+vinegar|flavour|popcorn|nuts?|dressing|sauce|mayo|apple\s*cider|balsamic|red\s*wine|malt)\b/i],
  },

  // ── Canned, Tinned & Instant Goods (43–50) ──
  {
    id: 43,
    query: 'baked beans',
    expectedType: 'Tinned baked beans',
    allowedCategories: ['pantry'],
    mustMatch: /\bbaked\s*beans\b|\bbeans\b/i,
    rejectPatterns: [/\b(?:salad|soup|spread|chips?|crisps?|coffee|jelly\s*beans|green\s*beans|butter\s*beans|kidney\s*beans|sugar\s*beans|speckled)\b/i],
  },
  {
    id: 44,
    query: 'pilchards',
    expectedType: 'Tinned pilchards',
    allowedCategories: ['pantry', 'meat'],
    mustMatch: /\bpilchards?\b/i,
    rejectPatterns: [PET_RE],
  },
  {
    id: 45,
    query: 'tuna',
    expectedType: 'Tinned tuna',
    allowedCategories: ['pantry', 'meat'],
    mustMatch: /\btuna\b/i,
    rejectPatterns: [PET_RE, /\b(?:sandwich|wrap|salad|sushi|melt|pasta|pizza|poke|bowl|mayo\s+sandwich|onigiri)\b/i],
    note: 'Must be tinned tuna, not cat food or deli tuna sandwiches.',
  },
  {
    id: 46,
    query: 'corned beef',
    expectedType: 'Tinned corned beef / meat',
    allowedCategories: ['pantry', 'meat', 'deli'],
    mustMatch: /\bcorned\s*(?:beef|meat)\b/i,
    rejectPatterns: [PET_RE, /\b(?:sandwich|pie|pastry|rolls?|chips?|crisps?)\b/i],
  },
  {
    id: 47,
    query: 'tinned tomatoes',
    expectedType: 'Canned/tinned chopped or peeled tomatoes',
    allowedCategories: ['pantry'],
    mustMatch: /\btomato(?:es)?\b/i,
    rejectPatterns: [/\b(?:sauce|ketchup|soup|paste|puree|(?<!tomato\s)juice|pilchard|sardine|beans|chips?|crisps?|fresh|cherry\s+tomatoes?\s+\d+g\s*punnet|punnet|loose)\b/i],
  },
  {
    id: 48,
    query: 'sweetcorn',
    expectedType: 'Tinned, frozen, or fresh sweetcorn',
    allowedCategories: ['pantry', 'frozen', 'produce'],
    mustMatch: /\bsweet\s*corn\b/i,
    rejectPatterns: [/\b(?:soup|fritter|bread|muffin|chips?|crisps?|popcorn|salad|pizza)\b/i],
  },
  {
    id: 49,
    query: 'soup',
    expectedType: 'Packet or canned soup',
    allowedCategories: ['pantry'],
    mustMatch: /\bsoup\b/i,
    rejectPatterns: [HARDWARE_APPLIANCE_RE, /\b(?:pack|bones?|chicken\s*soup\s*pack|veg\s*pack|soup\s*veg|mix\s+fresh|mug|bowl|spoon|pot|kettle|ladle|flask)\b/i],
  },
  {
    id: 50,
    query: 'instant noodles',
    expectedType: 'Instant noodles pack',
    allowedCategories: ['pantry'],
    mustMatch: /\bnoodles?\b/i,
    rejectPatterns: [HARDWARE_APPLIANCE_RE, /\b(?:pool\s*noodle|egg\s*noodles?\s+dry|pasta|sauce|seasoning\s*only)\b/i],
  },

  // ── Meat, Poultry, Fish & Deli (51–62) ──
  {
    id: 51,
    query: 'chicken',
    expectedType: 'Fresh or frozen chicken meat',
    allowedCategories: ['meat', 'frozen'],
    mustMatch: /\bchicken\b/i,
    rejectPatterns: [
      PET_RE,
      BABY_NON_STAPLE_RE,
      HARDWARE_APPLIANCE_RE,
      /\b(?:stock|cube|cubes|powder|gravy|soup|sauce|marinade|spice|seasoning|rub|noodles?|pasta|ramen|rice|pies?|pastry|mini\s*puffs?|puffs?|fried\s*chicken|rotisserie|robertson'?s?|potty|chips?|crisps?|crackers?|biscuits?|flavour|flavoured|sandwich|wrap|salad|sushi|pizza|samoosa|samosa|spring\s*roll|broth|bouillon|griller\s+spice|mayo|paste|spread|pate|polony|vienna|russian|sausage|frankfurter|bacon|ham|dog|cat|puppy|kitten)\b/i,
    ],
    note: 'Must be real chicken meat, not cat food, chicken stock, chicken noodles, mini puffs, fried deli chicken, or chips.',
  },
  {
    id: 52,
    query: 'chicken breasts',
    expectedType: 'Chicken breast fillets/portions',
    allowedCategories: ['meat', 'frozen'],
    mustMatch: /\bchicken\b.*\bbreasts?\b|\bbreasts?\b.*\bchicken\b/i,
    rejectPatterns: [PET_RE, BABY_NON_STAPLE_RE, /\b(?:sandwich|wrap|salad|pie|soup|noodle|stock|spice|sauce|flavour|dog|cat)\b/i],
  },
  {
    id: 53,
    query: 'chicken wings',
    expectedType: 'Chicken wings/wingettes',
    allowedCategories: ['meat', 'frozen'],
    mustMatch: /\bchicken\b.*\bwings?\b|\bwings?\b.*\bchicken\b/i,
    rejectPatterns: [PET_RE, /\b(?:sauce|spice|marinade|rub|chips?|crisps?|flavour|noodle|soup|stock)\b/i],
  },
  {
    id: 54,
    query: 'beef mince',
    expectedType: 'Fresh/frozen beef mince',
    allowedCategories: ['meat', 'frozen'],
    mustMatch: /\b(?:beef|steak)\b.*\bmince\b|\bmince\b.*\b(?:beef|steak)\b|\bground\s+beef\b/i,
    rejectPatterns: [PET_RE, /\b(?:pie|pies|lasagne|bolognese|sauce|spice|mix|helper|mate|noodle|soup|stock|seasoning|samosa|samoosa|burger|patty|veg|plant|soya|soy|vegan|vegetarian|dog|cat)\b/i],
  },
  {
    id: 55,
    query: 'boerewors',
    expectedType: 'Fresh boerewors sausage',
    allowedCategories: ['meat', 'frozen'],
    mustMatch: /\b(?:boerewors|wors|braaiwors)\b/i,
    rejectPatterns: [PET_RE, /\b(?:spice|seasoning|sauce|roll|bun|pie|chips?|crisps?|flavour|dro[eë]wors|biltong|dog|cat|soya|vegan)\b/i],
  },
  {
    id: 56,
    query: 'lamb chops',
    expectedType: 'Lamb chops',
    allowedCategories: ['meat', 'frozen'],
    mustMatch: /\blamb\b.*\bchops?\b|\bchops?\b.*\blamb\b/i,
    rejectPatterns: [PET_RE, /\b(?:spice|marinade|sauce|rub|flavour|soup|stock|stew|dog|cat)\b/i],
  },
  {
    id: 57,
    query: 'pork chops',
    expectedType: 'Pork chops',
    allowedCategories: ['meat', 'frozen'],
    mustMatch: /\bpork\b.*\bchops?\b|\bchops?\b.*\bpork\b/i,
    rejectPatterns: [PET_RE, /\b(?:spice|marinade|sauce|rub|flavour|soup|stock|dog|cat)\b/i],
  },
  {
    id: 58,
    query: 'bacon',
    expectedType: 'Bacon rashers/bits',
    allowedCategories: ['deli', 'meat', 'frozen'],
    mustMatch: /\bbacon\b/i,
    rejectPatterns: [PET_RE, /\b(?:chips?|crisps?|kips|flavour|flavoured|bits\s+spice|seasoning|soup|noodle|sandwich|burger|pizza|pie|quiche|wrap|croissant|pasta|sauce|dog|cat|vegan|plant)\b/i],
  },
  {
    id: 59,
    query: 'polony',
    expectedType: 'Deli polony',
    allowedCategories: ['deli', 'meat'],
    mustMatch: /\bpolony\b/i,
    rejectPatterns: [PET_RE, /\b(?:sandwich|roll|bread|dog|cat)\b/i],
  },
  {
    id: 60,
    query: 'viennas',
    expectedType: 'Vienna sausages',
    allowedCategories: ['deli', 'meat'],
    mustMatch: /\bviennas?\b/i,
    rejectPatterns: [PET_RE, /\b(?:roll|sandwich|bread|pie|dog|cat|can\s+beans)\b/i],
  },
  {
    id: 61,
    query: 'hake',
    expectedType: 'Fresh or frozen hake fillets/portions',
    allowedCategories: ['meat', 'frozen'],
    mustMatch: /\bhake\b/i,
    rejectPatterns: [PET_RE, /\b(?:sauce|spice|batter\s*mix|chips?\s*meal|sandwich|pie|dog|cat)\b/i],
  },
  {
    id: 62,
    query: 'biltong',
    expectedType: 'Dried beef/game biltong',
    allowedCategories: ['deli', 'snacks', 'meat'],
    mustMatch: /\bbiltong\b/i,
    rejectPatterns: [PET_RE, /\b(?:chips?|crisps?|flavour|flavoured|spice|seasoning|mix|powder|soup|spread|cheese|dip|butter|bread|crackers?|dog|cat|pet)\b/i],
  },

  // ── Fresh Produce — Fruit & Veg (63–76) ──
  {
    id: 63,
    query: 'apples',
    expectedType: 'Fresh apples',
    allowedCategories: ['produce'],
    mustMatch: /\b(?:apples?|granny\s*smith|golden\s*delicious|pink\s*lady|top\s*red|starking|fuji|royal\s*gala|cripps)\b/i,
    rejectPatterns: [
      ALCOHOL_RE,
      PERSONAL_CARE_RE,
      HARDWARE_APPLIANCE_RE,
      BABY_NON_STAPLE_RE,
      /\b(?:juice|nectar|cider|appletiser|soda|drink|vinegar|sauce|pie|tart|cake|crumble|danish|strudel|muffin|biscuit|dried|chips?|crisps?|rings?|strips?|candy|sweets?|gum|jelly|jam|puree|yoghurt|yogurt|tea|coffee|flavour|scented|watch|phone|ipad|iphone|macbook|airpods|pencil|big\s*apple|custard|pineapple)\b/i,
    ],
    note: 'Must be fresh apples, not apple juice, apple cider, dried apple rings, or Apple tech.',
  },
  {
    id: 64,
    query: 'bananas',
    expectedType: 'Fresh bananas',
    allowedCategories: ['produce'],
    mustMatch: /\bbananas?\b/i,
    rejectPatterns: [
      PERSONAL_CARE_RE,
      BABY_NON_STAPLE_RE,
      /\b(?:bread|loaf|cake|muffin|chips?|crisps?|dried|juice|smoothie|milk|milkshake|yoghurt|yogurt|ice\s*cream|custard|sweets?|candy|foam|flavour|oat|cereal|bar|pudding|split|rum|liqueur)\b/i,
    ],
  },
  {
    id: 65,
    query: 'oranges',
    expectedType: 'Fresh oranges',
    allowedCategories: ['produce'],
    mustMatch: /\b(?:oranges?|navel|valencia)\b/i,
    rejectPatterns: [
      ALCOHOL_RE,
      PERSONAL_CARE_RE,
      HARDWARE_APPLIANCE_RE,
      /\b(?:juice|nectar|oros|squash|cordial|soda|fanta|drink|water|marmalade|jam|chocolate|biscuit|cake|sweets?|candy|jelly|oil|peel|zest|flavour|scented|folder|pen|marker|duster|cloth|sock|shirt|bag|tea|river)\b/i,
    ],
  },
  {
    id: 66,
    query: 'lemons',
    expectedType: 'Fresh lemons',
    allowedCategories: ['produce'],
    mustMatch: /\blemons?\b/i,
    rejectPatterns: [
      PERSONAL_CARE_RE,
      HARDWARE_APPLIANCE_RE,
      /\b(?:juice|cordial|squash|drink|soda|lemonade|water|tea|iced\s*tea|creams?|biscuits?|cake|tart|pie|curd|meringue|pepper|spice|herb|sauce|marinade|oil|dishwash|cleaner|bleach|detergent|soap|scent|scented|candle|wipes?|freshener|sweets?|candy|drop|lozenge)\b/i,
    ],
  },
  {
    id: 67,
    query: 'potatoes',
    expectedType: 'Fresh potatoes',
    allowedCategories: ['produce'],
    mustMatch: /\bpotato(?:es)?\b/i,
    rejectPatterns: [
      HARDWARE_APPLIANCE_RE,
      /\b(?:chips?|crisps?|simba|lay'?s|fries|wedges|mash|mashed|instant|bake|salad|soup|starch|flour|sweet\s*potato(?:es)?|roasted|hasselback|jacket|frozen|mccain)\b/i,
    ],
  },
  {
    id: 68,
    query: 'onions',
    expectedType: 'Fresh onions',
    allowedCategories: ['produce'],
    mustMatch: /\bonions?\b/i,
    rejectPatterns: [
      /\b(?:chips?|crisps?|rings?|dip|soup|sauce|mix|powder|flakes?|dried|fried|crispy|pickled|relish|chutney|marmalade|jam|biscuits?|crackers?|bread|rolls?|seasoning|gravy|stock|sour\s*cream)\b/i,
    ],
  },
  {
    id: 69,
    query: 'tomatoes',
    expectedType: 'Fresh tomatoes',
    allowedCategories: ['produce'],
    mustMatch: /\btomato(?:es)?\b/i,
    rejectPatterns: [
      /\b(?:sauce|ketchup|soup|paste|puree|juice|canned|tinned|chopped|diced|peeled|crushed|dried|sun[- ]?dried|relish|chutney|mix|beans|pilchard|sardine|tuna|chips?|crisps?|flavour|seasoning|salsa|pasta|pizza)\b/i,
    ],
  },
  {
    id: 70,
    query: 'carrots',
    expectedType: 'Fresh carrots',
    allowedCategories: ['produce'],
    mustMatch: /\bcarrots?\b/i,
    rejectPatterns: [
      BABY_NON_STAPLE_RE,
      /\b(?:cake|muffin|bread|soup|juice|salad|frozen|mixed\s*veg|canned|tinned|jar|grated\s+salad|coleslaw|chips?|oil|soap|cream|mask)\b/i,
    ],
  },
  {
    id: 71,
    query: 'cabbage',
    expectedType: 'Fresh cabbage',
    allowedCategories: ['produce'],
    mustMatch: /\bcabbage\b/i,
    rejectPatterns: [/\b(?:coleslaw|salad|deli|cooked|braised|kimchi|sauerkraut|soup|rolls?|stuffed|pickled|pap)\b/i],
  },
  {
    id: 72,
    query: 'spinach',
    expectedType: 'Fresh spinach',
    allowedCategories: ['produce'],
    mustMatch: /\bspinach\b/i,
    rejectPatterns: [/\b(?:creamed|frozen|pie|quiche|puff|pastry|tart|dip|soup|pasta|ravioli|tortellini|feta\s+puff|lasagne|pizza|wrap|sandwich|powder|smoothie|juice)\b/i],
  },
  {
    id: 73,
    query: 'butternut',
    expectedType: 'Fresh butternut squash',
    allowedCategories: ['produce'],
    mustMatch: /\bbutternut\b/i,
    rejectPatterns: [BABY_NON_STAPLE_RE, /\b(?:soup|pasta|ravioli|sauce|risotto|roast|roasted|frozen|bread|muffin|cake|crisps?|chips?|puree|bake|quiche|tart)\b/i],
  },
  {
    id: 74,
    query: 'broccoli',
    expectedType: 'Fresh broccoli',
    allowedCategories: ['produce'],
    mustMatch: /\b(?:broccoli|broccolini)\b/i,
    rejectPatterns: [/\b(?:soup|frozen|bake|cheesy|cheese\s*sauce|gratin|pasta|quiche|pie|chips?|powder|supplement|capsule)\b/i],
  },
  {
    id: 75,
    query: 'garlic',
    expectedType: 'Fresh garlic bulbs/cloves/paste',
    allowedCategories: ['produce'],
    mustMatch: /\bgarlic\b/i,
    rejectPatterns: [
      PERSONAL_CARE_RE,
      HARDWARE_APPLIANCE_RE,
      /\b(?:bread|loaf|roll|baguette|butter|naan|wrap|sauce|mayo|aioli|dip|dressing|spice|powder|salt|flakes?|granules?|shaker|seasoning|marinade|chips?|crisps?|crackers?|biscuits?|olives?|mushrooms?|capsule|tablet|odourless|supplement|press|crusher|grater|peeler|oil|herb\s+grinder|polony|sausage|bacon|prawn|chicken)\b/i,
    ],
  },
  {
    id: 76,
    query: 'avocados',
    expectedType: 'Fresh avocados',
    allowedCategories: ['produce'],
    mustMatch: /\b(?:avocados?|avos?)\b/i,
    rejectPatterns: [PERSONAL_CARE_RE, /\b(?:oil|guacamole|dip|sushi|toast|salad|sandwich|wrap|mask|shampoo|conditioner|lotion|cream|serum|hair|body|soap|chips?)\b/i],
  },

  // ── Hot & Cold Drinks (77–86) ──
  {
    id: 77,
    query: 'tea',
    expectedType: 'Tea bags / loose-leaf tea',
    allowedCategories: ['hot'],
    mustMatch: /\b(?:tea|teabags?|rooibos|five\s*roses|joko|freshpak|laager|lipton|twinings|dilmah|glenor)\b/i,
    rejectPatterns: [
      PERSONAL_CARE_RE,
      HARDWARE_APPLIANCE_RE,
      ALCOHOL_RE,
      /\b(?:face|scrub|mask|serum|wash|cream|oil|tree|tea\s*tree|shampoo|conditioner|soap|body|lotion|lip|towel|cloth|pot|teapot|cup|mug|infuser|strainer|kettle|set|cake|teacake|biscuit|rusk|ice\s*tea|iced\s*tea|bottle|can\s+\d+ml|ready\s*to\s*drink|sparkling|kombucha|boba|bubble|candle|diffuser|perfume|spray)\b/i,
    ],
    note: 'Must be tea bags or loose tea, not face scrub, tea tree oil, teacakes, or iced tea.',
  },
  {
    id: 78,
    query: 'rooibos tea',
    expectedType: 'Rooibos tea bags',
    allowedCategories: ['hot'],
    mustMatch: /\brooibos\b/i,
    rejectPatterns: [
      PERSONAL_CARE_RE,
      HARDWARE_APPLIANCE_RE,
      /\b(?:ice\s*tea|iced\s*tea|bos\b.*can|ready\s*to\s*drink|cream|lotion|soap|scrub|mask|oil|wash|shampoo|conditioner|lip|balm|candle|mist|spray|extract|cake|biscuit)\b/i,
    ],
  },
  {
    id: 79,
    query: 'coffee',
    expectedType: 'Coffee (instant, ground, beans, or pods)',
    allowedCategories: ['hot'],
    mustMatch: /\b(?:coffee|nescaf[eé]|ricoffy|frisco|jacobs|douwe|lavazza|illy|kenco)\b/i,
    rejectPatterns: [
      PERSONAL_CARE_RE,
      HARDWARE_APPLIANCE_RE,
      ALCOHOL_RE,
      /\b(?:mug|mugs|cup|cups|pot|maker|machine|filter|filters|press|plunger|grinder|table|tin|canister|jar\s+empty|flask|tumbler|travel|sleeve|stirrer|spoon|scrub|body|face|mask|soap|oil|butter|cake|biscuit|cookie|rusk|flavour|candy|chocolate|toffee|sweets?|ice\s*cream|yoghurt|yogurt|syrup|creamer|whitener|milkshake|iced\s*coffee|cold\s*brew\s+can)\b/i,
    ],
    note: 'Must be coffee to brew/drink, not coffee mugs, coffee tables, body scrubs, or coffee cake.',
  },
  {
    id: 80,
    query: 'instant coffee',
    expectedType: 'Instant coffee jar/refill/sachets',
    allowedCategories: ['hot'],
    mustMatch: /\b(?:coffee|nescaf[eé]|ricoffy|frisco|jacobs|douwe)\b/i,
    rejectPatterns: [
      PERSONAL_CARE_RE,
      HARDWARE_APPLIANCE_RE,
      /\b(?:mug|cup|maker|machine|filter|press|table|scrub|cake|biscuit|creamer|whitener|beans?\s+whole|ground\s+coffee)\b/i,
    ],
  },
  {
    id: 81,
    query: 'hot chocolate',
    expectedType: 'Hot chocolate / drinking chocolate powder',
    allowedCategories: ['hot'],
    mustMatch: /\b(?:hot\s*chocolate|drinking\s*chocolate|cocoa|milo|nesquik|nomu)\b/i,
    rejectPatterns: [HARDWARE_APPLIANCE_RE, PERSONAL_CARE_RE, /\b(?:mug|cup|bomb|cake|muffin|donut|biscuit|ice\s*cream|sauce|syrup|slab|bar)\b/i],
  },
  {
    id: 82,
    query: 'coke',
    expectedType: 'Coca-Cola soft drink',
    allowedCategories: ['drinks'],
    mustMatch: /\b(?:coke|coca[- ]?cola)\b/i,
    rejectPatterns: [ALCOHOL_RE, HARDWARE_APPLIANCE_RE, /\b(?:sweets?|candy|gummy|gummies|lip\s*balm|glass|tumbler|bottle\s*opener|ice\s*cream|float)\b/i],
  },
  {
    id: 83,
    query: 'orange juice',
    expectedType: 'Orange fruit juice',
    allowedCategories: ['drinks'],
    mustMatch: /\borange\b.*\b(?:juice|nectar|blend|100%)\b|\b(?:juice|nectar)\b.*\borange\b|\b(?:oros|liqui[- ]?fruit|ceres|cappy|tropika|rhodes)\b.*\borange\b/i,
    rejectPatterns: [ALCOHOL_RE, PERSONAL_CARE_RE, HARDWARE_APPLIANCE_RE, /\b(?:sweets?|candy|jelly|cordial|concentrate|cleaner|dishwash|oil|soap|soda|fanta|stoney)\b/i],
  },
  {
    id: 84,
    query: 'apple juice',
    expectedType: 'Apple fruit juice',
    allowedCategories: ['drinks'],
    mustMatch: /\bapple\b.*\b(?:juice|nectar|blend|100%|appletiser)\b|\bappletiser\b/i,
    rejectPatterns: [ALCOHOL_RE, PERSONAL_CARE_RE, HARDWARE_APPLIANCE_RE, BABY_NON_STAPLE_RE, /\b(?:vinegar|cider|sweets?|candy|jelly|sauce|pie|cake|shampoo|soap|oil|fresh|bag\s+\d+(?:[.,]\d+)?\s*kg)\b/i],
  },
  {
    id: 85,
    query: 'still water',
    expectedType: 'Bottled still drinking water',
    allowedCategories: ['drinks'],
    mustMatch: /\bwater\b/i,
    rejectPatterns: [
      PERSONAL_CARE_RE,
      HARDWARE_APPLIANCE_RE,
      /\b(?:sparkling|flavoured|flavored|tonic|soda|coconut|rose\s*water|micellar|thermal|spring\s*spray|spray|mist|filter|bottle\s+empty|flask|kettle|jug|dispenser|cooler|heater|pump|gun|balloon|paint|colour|shoe|proof|melon|watermelon)\b/i,
    ],
  },
  {
    id: 86,
    query: 'creamer',
    expectedType: 'Non-dairy coffee/tea creamer',
    allowedCategories: ['hot', 'pantry', 'dairy'],
    mustMatch: /\b(?:creamer|cremora|ellis\s*brown|coffee\s*mate|rich'?s)\b/i,
    rejectPatterns: [PERSONAL_CARE_RE, HARDWARE_APPLIANCE_RE, /\b(?:cream\s*cheese|ice\s*cream|body|hand|face|hair|fresh\s*cream|whipping|pouring)\b/i],
  },

  // ── Snacks & Treats (87–90) ──
  {
    id: 87,
    query: 'chips',
    expectedType: 'Potato/corn crisps & chips',
    allowedCategories: ['snacks', 'frozen'],
    mustMatch: /\b(?:chips?|crisps?|simba|lay'?s|doritos|niknaks|fritos|pringles|stylos|flings|cheetos)\b/i,
    rejectPatterns: [PET_RE, HARDWARE_APPLIANCE_RE, /\b(?:choc|chocolate|baking|wood|braai|poker|micro|computer|oven\s+cleaner|pan)\b/i],
  },
  {
    id: 88,
    query: 'biscuits',
    expectedType: 'Sweet or savoury biscuits',
    allowedCategories: ['snacks', 'bakery'],
    mustMatch: /\b(?:biscuits?|cookies?|bakers|tennis|marie|oreo|romany|eet[- ]?sum[- ]?mor|ginger\s*nut|lemon\s*cream|provita|crackers?)\b/i,
    rejectPatterns: [PET_RE, BABY_NON_STAPLE_RE, HARDWARE_APPLIANCE_RE, /\b(?:dog|cat|puppy|kitten|bobtail|montego|tin\s+empty|jar\s+empty|cutter|mould)\b/i],
  },
  {
    id: 89,
    query: 'chocolate',
    expectedType: 'Chocolate bar/slab/box',
    allowedCategories: ['snacks'],
    mustMatch: /\b(?:choc|chocolate|cadbury|dairy\s*milk|lindt|ferrero|kit\s*kat|bar[- ]?one|lunch\s*bar|tex|aero|ps|whispers|beacon|crunchie|milkybar)\b/i,
    rejectPatterns: [
      PERSONAL_CARE_RE,
      HARDWARE_APPLIANCE_RE,
      ALCOHOL_RE,
      /\b(?:milk|milkshake|drinking|hot\s*chocolate|cocoa|cake|muffin|donut|doughnut|croissant|biscuit|cookie|wafer|spread|ice\s*cream|sauce|syrup|pudding|mousse|yoghurt|yogurt|cereal|oats|muesli|granola|protein|whey|shake|dye|hair|wax|lip|balm|body|lotion|candle|liqueur)\b/i,
    ],
  },
  {
    id: 90,
    query: 'peanuts',
    expectedType: 'Roasted/salted peanuts',
    allowedCategories: ['snacks', 'pantry'],
    mustMatch: /\bpeanuts?\b/i,
    rejectPatterns: [PET_RE, /\b(?:butter|oil|sauce|chocolate|brittle|bar|bars|biscuit|cookie|cake|bird|wild\s*bird)\b/i],
  },

  // ── Household, Personal Care & Baby (91–100) ──
  {
    id: 91,
    query: 'toilet paper',
    expectedType: 'Toilet paper / bath tissue rolls',
    allowedCategories: ['household'],
    mustMatch: /\b(?:toilet\s*(?:paper|rolls?|tissue)|bath\s*tissue|twinsaver|baby\s*soft|babysoft|nova|cuddlers)\b/i,
    rejectPatterns: [/\b(?:holder|brush|cleaner|block|refresh|strips?|seat|mat|bin|stand|wipes?|disinfectant|bleach|gel|spray)\b/i],
  },
  {
    id: 92,
    query: 'washing powder',
    expectedType: 'Laundry washing powder',
    allowedCategories: ['household'],
    mustMatch: /\b(?:washing\s*powder|laundry\s*powder|omo|skip|surf|ariel|maq|sunlight\s+(?:auto|hand|washing|2in1|tropical|spring))\b/i,
    rejectPatterns: [/\b(?:liquid|gel|capsule|pods?|softener|conditioner|dishwash|scour|machine|basket|peg|line|bag)\b/i],
  },
  {
    id: 93,
    query: 'dishwashing liquid',
    expectedType: 'Dishwashing liquid',
    allowedCategories: ['household'],
    mustMatch: /\b(?:dishwash(?:ing|er)?|sunlight\s+dish|dish\s+liquid|liquid\s+dish)\b/i,
    rejectPatterns: [/\b(?:tabs?|tablets?|pods?|capsule|powder|rinse\s*aid|salt|sponge|cloth|brush|rack|mat|auto\s+dish|finish|washing\s*powder|laundry|soap\s*bar)\b/i],
  },
  {
    id: 94,
    query: 'bleach',
    expectedType: 'Household liquid bleach',
    allowedCategories: ['household'],
    mustMatch: /\b(?:bleach|jik|domestos)\b/i,
    rejectPatterns: [PERSONAL_CARE_RE, /\b(?:hair|blond|blonde|teeth|tooth|skin|kit|cream|powder\s*hair|face|body|wipes?)\b/i],
  },
  {
    id: 95,
    query: 'bin bags',
    expectedType: 'Refuse / black bin bags',
    allowedCategories: ['household'],
    mustMatch: /\b(?:bin\s*bags?|refuse\s*bags?|trash\s*bags?|garbage\s*bags?|pedal\s*bin\s*liners?|bin\s*liners?)\b/i,
    rejectPatterns: [/\b(?:bin\s+only|pedal\s*bin\s+\d+l|steel\s*bin|plastic\s*bin|lunch\s*bag|shopping\s*bag|freezer\s*bag|sandwich\s*bag|zip[- ]?lock|dog|poop)\b/i],
  },
  {
    id: 96,
    query: 'toothpaste',
    expectedType: 'Oral care toothpaste tube',
    allowedCategories: ['personal', 'health'],
    mustMatch: /\b(?:toothpaste|colgate|aquafresh|sensodyne|oral[- ]?b|close[- ]?up|mentadent|parodontax|pepsodent)\b/i,
    rejectPatterns: [/\b(?:toothbrush|brush|floss|mouthwash|rinse|holder|dispenser|cap|whitening\s*strips?|denture|fixative|tablets?)\b/i],
  },
  {
    id: 97,
    query: 'soap',
    expectedType: 'Bath bar soap or hand soap',
    allowedCategories: ['personal', 'household'],
    mustMatch: /\b(?:soap|lux|dove|protex|lifebuoy|dettol|palmolive|geisha|sunlight\s+(?:bar|bath|soap|green))\b/i,
    rejectPatterns: [HARDWARE_APPLIANCE_RE, /\b(?:dish|holder|dispenser|saver|box|case|travel\s*case|pouches?|opera|laundry\s*powder|washing\s*powder|bleach|fabric|softener|pad|scour|steel\s*wool|dog|pet|car)\b/i],
    note: 'Must be bath/hand soap, not soap dishes, soap dispensers, or steel wool soap pads.',
  },
  {
    id: 98,
    query: 'shampoo',
    expectedType: 'Hair care shampoo',
    allowedCategories: ['personal', 'health'],
    mustMatch: /\bshampoo\b/i,
    rejectPatterns: [PET_RE, /\b(?:carpet|car|auto|upholstery|rug|dog|cat|pet|horse|brush|comb|towel|cap|rack|holder|conditioner\s+only|dry\s*shampoo\s+cap)\b/i],
  },
  {
    id: 99,
    query: 'deodorant',
    expectedType: 'Body deodorant / roll-on / anti-perspirant',
    allowedCategories: ['personal', 'health'],
    mustMatch: /\b(?:deodorant|deo\b|roll[- ]?on|anti[- ]?perspirant|shield|nivea|rexona|dove|axe|old\s*spice|sure|brut|yardley|playboy|playgirl|dawn)\b/i,
    rejectPatterns: [/\b(?:room|air\s*freshener|fridge|shoe|foot|carpet|car|pet|cat|litter|bin|toilet|drain|dishwasher|vacuum|wash|body\s*lotion|shower\s*gel|soap)\b/i],
  },
  {
    id: 100,
    query: 'nappies',
    expectedType: 'Baby nappies / pull-ups',
    allowedCategories: ['baby'],
    mustMatch: /\b(?:nappies|nappy|diapers?|pull[- ]?ups?|pants\b|pampers|huggies|cuddlers|lil[- ]?lets\s+napp)\b/i,
    rejectPatterns: [/\b(?:bin|bins|bag|bags|liner|liners|rash|cream|balm|ointment|wipes?|disposal|cassette|refill|adult|incontinence|swim\s*cap|pad|table|mat|dog|pet)\b/i],
  },
];

export function getBenchmarkAllowedProductTypes(
  item: MatchingBenchmarkItem
): ProductType[] {
  if (item.allowedProductTypes && item.allowedProductTypes.length > 0) {
    return item.allowedProductTypes.filter((t) => t !== 'other');
  }
  const spec = inferQueryTypeSpec(item.query);
  if (!spec) return [];
  return Array.from(spec.allowedTypes).filter((t) => t !== 'other');
}

export function evaluateBenchmarkMatch(
  item: MatchingBenchmarkItem,
  product: IndexedProduct | undefined | null
): BenchmarkJudgment {
  if (!product) return {status: 'missed'};
  const name = product.name || '';
  const productType = classifyProductType(name, product.category);
  if (productType === 'other') {
    return {
      status: 'wrong',
      reason: 'Unknown product type ("other")',
    };
  }
  const allowedTypes = getBenchmarkAllowedProductTypes(item);
  if (allowedTypes.length === 0) {
    return {
      status: 'wrong',
      reason: `No positive product type configured for "${item.query}"`,
    };
  }
  if (!allowedTypes.includes(productType)) {
    return {
      status: 'wrong',
      reason: `Wrong product type: got "${productType}", expected ${allowedTypes.join('|')}`,
    };
  }
  if (!item.allowedCategories.includes(product.category)) {
    return {
      status: 'wrong',
      reason: `Wrong category: got "${product.category}", expected ${item.allowedCategories.join('|')}`,
    };
  }
  for (const re of item.rejectPatterns) {
    const hit = name.match(re);
    if (hit) {
      return {
        status: 'wrong',
        reason: `Rejected term "${hit[0]}"`,
      };
    }
  }
  if (item.mustMatch && !item.mustMatch.test(name)) {
    return {
      status: 'wrong',
      reason: `Missing expected product term (${item.mustMatch.source})`,
    };
  }
  return {status: 'correct'};
}

export function scoreBenchmarkPerShop(
  catalogue: IndexedProduct[],
  meta: CatalogueMeta | null,
  todayIso: string,
  items: MatchingBenchmarkItem[] = SA_MATCHING_BENCHMARK
): FullBenchmarkReport {
  const activeCatalogue = filterCurrentSpecials(catalogue, meta?.shops, todayIso);
  const byId = new Map<string, IndexedProduct>();
  for (const p of activeCatalogue) byId.set(p.id, p);
  const allShops: ShopKey[] = [
    'checkers',
    'pnp',
    'shoprite',
    'spar',
    'woolworths',
    'makro',
    'dischem',
    'clicks',
  ];

  const countByShop = new Map<ShopKey, number>();
  for (const s of allShops) countByShop.set(s, 0);
  for (const p of activeCatalogue) {
    countByShop.set(p.store, (countByShop.get(p.store) || 0) + 1);
  }

  const activeShops = allShops.filter((s) => (countByShop.get(s) || 0) > 0);
  const expiredShops = allShops.filter((s) => (countByShop.get(s) || 0) === 0);

  const perShopMap = new Map<ShopKey, ShopBenchmarkScore>();
  for (const s of allShops) {
    perShopMap.set(s, {
      shop: s,
      currentItems: countByShop.get(s) || 0,
      matched: 0,
      correct: 0,
      wrong: 0,
      missed: 0,
      accuracyPct: 0,
      wrongExamples: [],
    });
  }

  let itemsWithAnyWrongMatch = 0;
  let itemsCleanAcrossMatchedShops = 0;
  let totalWrongMatches = 0;

  for (const item of items) {
    const res = matchShoppingList(item.query, activeCatalogue, []);
    const picks = res.needs[0]?.picks || {};
    let hadWrong = false;
    let hadMatch = false;

    for (const s of activeShops) {
      const score = perShopMap.get(s)!;
      const pickedId = picks[s];
      const picked = pickedId ? byId.get(pickedId) : undefined;
      if (!picked) {
        score.missed += 1;
        continue;
      }
      hadMatch = true;
      score.matched += 1;
      const judgment = evaluateBenchmarkMatch(item, picked);
      if (judgment.status === 'correct') {
        score.correct += 1;
      } else {
        score.wrong += 1;
        hadWrong = true;
        totalWrongMatches += 1;
        if (score.wrongExamples.length < 15) {
          score.wrongExamples.push({
            query: item.query,
            productName: picked.name,
            category: picked.category,
            reason: judgment.reason || 'wrong match',
          });
        }
      }
    }

    if (hadWrong) itemsWithAnyWrongMatch += 1;
    else if (hadMatch) itemsCleanAcrossMatchedShops += 1;
  }

  const perShop = allShops.map((s) => {
    const sc = perShopMap.get(s)!;
    if (expiredShops.includes(s)) sc.missed = items.length;
    sc.accuracyPct = sc.matched > 0 ? Math.round((sc.correct / sc.matched) * 1000) / 10 : 0;
    return sc;
  });

  return {
    todayIso,
    totalItems: items.length,
    activeShops,
    expiredShops,
    perShop,
    itemsWithAnyWrongMatch,
    itemsCleanAcrossMatchedShops,
    totalWrongMatches,
  };
}
