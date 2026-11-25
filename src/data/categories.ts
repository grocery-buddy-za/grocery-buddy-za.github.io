import type {
  CategoryKey,
  ComingSoonShopKey,
  PantryStorage,
  ShopKey,
} from '../types/grocery';

export interface ShopConfig {
  key: ShopKey;
  label: string;
  logo: string;
  url: string;
  color: string;
}

export const SHOPS: ShopConfig[] = [
  {
    key: 'checkers',
    label: 'Checkers',
    logo: '/store-checkers.png',
    url: 'https://www.checkers.co.za',
    color: '#007B7F',
  },
  {
    key: 'pnp',
    label: 'Pick n Pay',
    logo: '/store-pnp.png',
    url: 'https://www.pnp.co.za',
    color: '#003876',
  },
  {
    key: 'shoprite',
    label: 'Shoprite',
    logo: '/store-shoprite.png',
    url: 'https://www.shoprite.co.za',
    color: '#D9261C',
  },
];

export interface ComingSoonShopConfig {
  key: ComingSoonShopKey;
  label: string;
  shortLabel: string;
  accentColor: string;
  url: string;
}

export const COMING_SOON_SHOPS: ComingSoonShopConfig[] = [
  {
    key: 'woolworths',
    label: 'Woolworths',
    shortLabel: 'W',
    accentColor: '#18181B',
    url: 'https://www.woolworths.co.za',
  },
  {
    key: 'spar',
    label: 'SPAR',
    shortLabel: 'SPAR',
    accentColor: '#00843D',
    url: 'https://www.spar.co.za',
  },
];

export interface CategoryDef {
  key: CategoryKey;
  label: string;
  shortLabel: string;
  regex?: RegExp;
}

export const CATEGORIES: CategoryDef[] = [
  {key: 'all', label: 'All Aisles', shortLabel: 'All'},
  {
    key: 'bakery',
    label: 'Bakery & Bread',
    shortLabel: 'Bakery',
    regex:
      /\b(bread|loaf|albany|sasko|blue ribbon|sunbake|roll|bun|hot dog|croissant|muffin|rusk|ouma|vetkoek|scone|bagel|wrap|pita|tortilla|roti|crumpet|waffle|cake|donut|doughnut|pie)\b/i,
  },
  {
    key: 'dairy',
    label: 'Dairy, Eggs & Cheese',
    shortLabel: 'Dairy & Eggs',
    regex:
      /\b(milk|clover|parmalat|uht|full cream|low fat|skim|egg|eggs|cheese|cheddar|gouda|mozzarella|feta|cottage|butter|margarine|rama|stork|lurpak|yoghurt|yogurt|danone|amasi|maas|custard|ultramel|cream|ice cream|ola|magnum|gino)\b/i,
  },
  {
    key: 'meat',
    label: 'Butchery & Deli',
    shortLabel: 'Meat & Fish',
    regex:
      /\b(chicken|breast|thigh|wing|drumstick|beef|steak|mince|boerewors|boer\s*worse?|wors|braaiwors|dro[eë]\s*wors|dorswors|droewors|bangers|sausage|pork|chop|rib|lamb|mutton|bacon|rasher|polony|vienna|russian|ham|bilton?g|fish|hake|haddock|salmon|tuna|pilchard|lucky star|sardine|prawns|calamari|seafood|burger|patty)\b/i,
  },
  {
    key: 'pantry',
    label: 'Pantry & Fresh Produce',
    shortLabel: 'Pantry & Veg',
    regex:
      /\b(maize|ace|iwisa|white star|nyala|pap|samp|rice|tastic|spekko|pasta|spaghetti|macaroni|penne|noodle|2 min|indomie|flour|snowflake|sasko flour|sugar|huletts|selati|oil|sunfoil|excella|b-well|olive|beans|koo|chakalaka|relish|bredie|bobotie|all gold|rhodes|tomato|onion|potato|carrot|cabbage|spinach|butternut|avocado|avo|apple|banana|orange|naartjie|lemon|grape|pear|veg|salad|jam|peanut butter|black cat|yum yum|marmite|bovril|mayo|nola|crosse|chutney|mrs balls|sauce|ketchup|spice|robertson|raja|curry|aromat|knorr|royco|stock|soup|vinegar|salt|cerebos|oats|jungle|weet-?bix|corn flakes|muesli|lentil|chickpea)\b/i,
  },
  {
    key: 'hot',
    label: 'Tea, Coffee & Hot Drinks',
    shortLabel: 'Tea & Coffee',
    regex:
      /\b(coffee|nescafe|rico?ffy|jacobs|frisco|douwe|espresso|cappuccino|tea|five roses|joko|rooibos|freshpak|laager|lipton|creamer|cremora|ellis brown|cocoa|hot chocolate|milo|horlicks|ovaltine)\b/i,
  },
  {
    key: 'drinks',
    label: 'Cold Drinks & Juice',
    shortLabel: 'Cold Drinks',
    regex:
      /\b(coca[- ]?cola|coke|fanta|sprite|stoney|sparletta|creme soda|iron brew|pepsi|7up|mirinda|twist|appletiser|grapetiser|juice|ceres|liquifruit|rhodes juice|tropika|oros|squash|concentrate|water|valpre|bona?qua|aquelle|sparkling|tonic|schweppes|soda water|energy|red bull|monster|switch|score|dragon|powerade|energade|mageu|number one|ice tea|bos)\b/i,
  },
  {
    key: 'liquor',
    label: 'Beer, Wine & Spirits',
    shortLabel: 'Liquor',
    regex:
      /\b(beer|lager|castle|black label|heineken|stella|amstel|windhoek|flying fish|cider|savanna|hunters|bernini|brutal fruit|wine|sauvignon|merlot|cabernet|shiraz|chardonnay|rosé|champagne|prosecco|mcc|vodka|smirnoff|gin|gordon|tanqueray|brandy|klipdrift|richelieu|kwv|viceroy|whisky|whiskey|jameson|johnnie walker|bells|jack daniels|rum|captain morgan|bacardi|tequila|olmeca|amarula|liqueur)\b/i,
  },
  {
    key: 'snacks',
    label: 'Snacks, Sweets & Biscuits',
    shortLabel: 'Snacks',
    regex:
      /\b(chip|chips|crisps|simba|lays|doritos|niknaks|fritos|pringles|popcorn|pretzel|cracker|provita|tuc|biscuit|bakers|tenn[ai]s|marie|oreo|romany|choc|chocolate|cadbury|dairy milk|ps|lunch bar|tex|kitkat|lindt|ferrero|bar[- ]?one|smarties|sweet|candy|jelly|gummy|beacon|maynards|mint|gum|nut|peanut|cashew|almond|raisin|dried fruit)\b/i,
  },
  {
    key: 'household',
    label: 'Household, Cleaning & Care',
    shortLabel: 'Household',
    regex:
      /\b(medirite|savlon|dettol|calpol|panado|sinulex|linctagon|rehidrat|berocca|slow-?mag|centrum|gaviscon|compral|citro-?soda|grand-?pa|bepanthen|epi-?max|sanex|mitchum|pantene|listerine|old spice|creatine|protein|gloot|black bull|nutritech|deep heat|transact|snow soft|vanish|mr\.?\s*min|dinu|fairy|sunlight|omo|skip|surf|ariel|sta-?soft|comfort|handy andy|jik|bleach|domestos|harpic|mr muscle|pine gel|savlon|toilet|twinsaver|baby soft|tissue|paper towel|serviette|glad|foil|cling wrap|bin bag|refuse|sponge|scourer|doom|raid|mortein|peaceful sleep|soap|protex|lifebuoy|lux|dove|nivea|vaseline|body wash|shower gel|shampoo|conditioner|colgate|aquafresh|sensodyne|toothbrush|deodorant|roll[- ]?on|shield|rexona|axe|sure|gillette|razor|always|kotex|lil-lets|pampers|huggies|nappy|nappies|wipe|baby food|purity|pet food|dog|cat|whiskas|pedigree|husky|pamper|bobtail|vitagen|candle|match|lion matches|battery|duracell|energizer|bulb)\b/i,
  },
  {
    key: 'devices',
    label: 'Appliances & Tech',
    shortLabel: 'Appliances',
    regex:
      /\b(tv|qled|uhd|oled|hisense|samsung|lg|tcl|jvc|honor|playstation|smartphone|phone|iphone|galaxy|redmi|router|wi-?fi|lte|laptop|tablet|air ?fryer|microwave|defy|kelvinator|russell hobbs|philips|kenwood|morphy richards|ottimo|platinum|nutribullet|ariete|wahl|fridge|freezer|washing machine|dishwasher|oven|stove|kettle|toaster|blender|mixer|iron|vacuum|pot|pan|cookware|scale)\b/i,
  },
  {key: 'other', label: 'Other Specials', shortLabel: 'Other'},
];

export const CLASSIFICATION_ORDER: CategoryKey[] = [
  'devices',
  'liquor',
  'hot',
  'drinks',
  'bakery',
  'dairy',
  'meat',
  'snacks',
  'household',
  'pantry',
];

export const AISLE_KEYWORDS: Partial<Record<CategoryKey, RegExp>> = {
  devices: /tv|appliance|tech|kitchen|air fryer|microwave|fridge|phone/i,
  liquor: /alcohol|bottle store|braai drinks|wine|beer|cider/i,
  hot: /coffee|tea|mug|kettle/i,
  drinks: /cooldrink|cool drink|juice|soda|water|thirst/i,
  bakery: /bread|bakery|breakfast toast|sandwich/i,
  dairy: /dairy|fridge|cheese|milk|egg/i,
  meat: /braai|butcher|meat|poultry|seafood/i,
  snacks: /snack|tuckshop|sweet|treat|padkos/i,
  household: /clean|laundry|bathroom|toilet|baby|pet|hygiene/i,
  pantry: /cupboard|staple|cooking|grain|veggie|fruit|produce/i,
};

export interface QuickPreset {
  id: string;
  label: string;
  text: string;
}

export const QUICK_PRESETS: QuickPreset[] = [
  {
    id: 'weekly-basics',
    label: 'SA Weekly Basics',
    text: 'Albany white bread 700g, 2l milk, 18 eggs, butter, 5kg maize meal, 2kg rice, cooking oil, baked beans, toilet paper',
  },
  {
    id: 'braai-weekend',
    label: 'Weekend Braai',
    text: 'boerewors, chicken portions, pap, chakalaka, tomato, onion, hamburger rolls, potato chips, coca-cola, ice',
  },
  {
    id: 'school-lunch',
    label: 'Lunchbox Pack',
    text: 'brown bread, peanut butter, cheese slices, apples, bananas, yoghurt, juice boxes, provita, biscuits',
  },
  {
    id: 'monthly-clean',
    label: 'Home & Laundry',
    text: '2kg washing powder, sunlight dishwashing liquid, fabric softener, bleach, 18 toilet rolls, toothpaste, bath soap, refuse bags',
  },
];

export interface PantryQuickStaple {
  name: string;
  quantity: string;
  storage: PantryStorage;
}

export const PANTRY_QUICK_STAPLES: PantryQuickStaple[] = [
  {name: 'Ace Maize Meal 2.5kg', quantity: '1/2 bag', storage: 'pantry'},
  {name: 'Tastic Rice 2kg', quantity: '1 kg left', storage: 'pantry'},
  {name: 'Eggs (Large)', quantity: '6 eggs', storage: 'fridge'},
  {name: 'Full Cream Milk', quantity: '1L', storage: 'fridge'},
  {name: 'Albany Brown Bread', quantity: '1/2 loaf', storage: 'pantry'},
  {name: 'Koo Baked Beans 410g', quantity: '2 tins', storage: 'pantry'},
  {name: 'Pilchards in Tomato 400g', quantity: '2 tins', storage: 'pantry'},
  {name: 'Onions & Tomatoes', quantity: '4 each', storage: 'pantry'},
  {name: 'Potatoes', quantity: '1 kg', storage: 'pantry'},
  {name: 'Chicken Portions', quantity: '1 kg', storage: 'freezer'},
  {name: 'Cheddar Cheese', quantity: '250g', storage: 'fridge'},
  {name: 'Spaghetti Pasta 500g', quantity: '1 pack', storage: 'pantry'},
];
