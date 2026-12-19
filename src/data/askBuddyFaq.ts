export interface AskBuddyFaqEntry {
  topic: string;
  title: string;
  summary: string;
  steps: string[];
  whereToFind: string;
}

export const ASK_BUDDY_FAQ: Record<string, AskBuddyFaqEntry> = {
  budget: {
    topic: 'budget',
    title: 'Budget Mode',
    summary:
      'Set a weekly or monthly grocery spend target so Grocery Buddy highlights cheaper swaps and tracks what is left in your basket.',
    steps: [
      'Open My List or Results and tap the budget target card.',
      'Enter your Rand limit and pick the loyalty cards you own.',
      'Review suggested cheaper swaps and accept only the ones you want.',
    ],
    whereToFind: 'My List / Buddy results',
  },
  stokvel: {
    topic: 'stokvel',
    title: 'Stokvel Mode',
    summary:
      'A planning and record-keeping tool for group grocery buying (festive hampers or monthly bulk buys). Grocery Buddy never handles money, bank details, or payments.',
    steps: [
      'Open Stokvel from the home screen or navigation.',
      'Create a group with first names only (never phone numbers or ID numbers) and a monthly contribution target.',
      'Track checklists, estimate bulk hamper totals across shops, and share a summary without member amounts by default.',
    ],
    whereToFind: 'Home screen / Stokvel tab',
  },
  scan: {
    topic: 'scan',
    title: 'Barcode Price Check',
    summary:
      'Scan a product barcode with your phone camera to check its price across live South African supermarkets.',
    steps: [
      'Tap the Scan icon in the top header or bottom bar.',
      'Allow camera access and frame the barcode.',
      'Compare matched prices and add the item to your list or pantry.',
    ],
    whereToFind: 'Header or bottom navigation scan button',
  },
  voice: {
    topic: 'voice',
    title: 'Voice List Entry',
    summary:
      'Dictate your grocery items in natural speech instead of typing each line manually.',
    steps: [
      'Go to My List / Build your list.',
      'Tap the microphone button and read out items with sizes or quantities.',
      'Confirm the parsed items before comparing shops.',
    ],
    whereToFind: 'My List / Build step',
  },
  receipts: {
    topic: 'receipts',
    title: 'Till Slip Scanner',
    summary:
      'Upload a photo of a grocery till slip to log actual spending history. After consent, the photo is read in memory and never stored or logged.',
    steps: [
      'Open your Profile or Pantry spend menu and choose Scan till slip.',
      'Read and accept the one-time privacy notice.',
      'Check the extracted store, date, items, and total before saving locally.',
    ],
    whereToFind: 'Profile / Spend tracking',
  },
  photo_list: {
    topic: 'photo_list',
    title: 'Snap Your List',
    summary:
      'Take a photo of a handwritten list, printed list, or WhatsApp screenshot to price every item across all live shops.',
    steps: [
      'Open My List / Build your list.',
      'Tap "Snap your list" and accept the one-time privacy note.',
      'Review the matched items before running your shop comparison.',
    ],
    whereToFind: 'My List / Build step',
  },
  true_cost: {
    topic: 'true_cost',
    title: 'True Cost Comparison',
    summary:
      'Compares more than the sticker total by factoring in your owned loyalty cards, editable delivery fees, free-delivery thresholds, and travel fuel cost.',
    steps: [
      'Run a list comparison to open Results.',
      'Scroll to the True Cost section to switch between delivery and driving.',
      'Adjust fuel price, consumption, or store delivery rules in settings whenever fees change.',
    ],
    whereToFind: 'Buddy Results / Settings',
  },
  data_saver: {
    topic: 'data_saver',
    title: 'Data Saver Mode',
    summary:
      'Turns off product photos automatically to save mobile data on metered connections.',
    steps: [
      'Open the Me / Profile menu.',
      'Toggle "Data saver (hide photos)" on or off.',
      'Product names, prices, and unit prices remain visible while images stay hidden.',
    ],
    whereToFind: 'Me / Profile menu',
  },
  loyalty_cards: {
    topic: 'loyalty_cards',
    title: 'Loyalty Cards',
    summary:
      'Select only the rewards cards you actually own (Xtra Savings, Smart Shopper, SPAR Rewards, WRewards, mCard, Better Rewards, ClubCard) so totals reflect your real discounts.',
    steps: [
      'Open Me / Profile or Budget setup.',
      'Tick the loyalty cards you carry.',
      'Check the Card Wallet in Results to see what unowned cards would save separately.',
    ],
    whereToFind: 'Me / Profile / Results Card Wallet',
  },
  offline: {
    topic: 'offline',
    title: 'Offline Mode',
    summary:
      'Your shopping lists, pantry, stokvel groups, and last downloaded catalogue stay on your device so you can keep checking prices with poor signal.',
    steps: [
      'Load the app once while online so the catalogue caches on your device.',
      'Install Grocery Buddy ZA to your home screen for fast offline launch.',
      'Prices update automatically next time you reconnect.',
    ],
    whereToFind: 'Works automatically after first load',
  },
  share_list: {
    topic: 'share_list',
    title: 'Share List Link',
    summary:
      'Create a compact shareable link you can paste into WhatsApp. Anyone who opens it sees the live priced basket and can add it to their own list without signing in.',
    steps: [
      'Add items to your list and run a comparison.',
      'Tap "Share list link" in Results.',
      'Paste the copied link into WhatsApp or messages.',
    ],
    whereToFind: 'Buddy Results',
  },
  specials: {
    topic: 'specials',
    title: 'Specials & Flyers',
    summary:
      'Browse active supermarket deals, unit prices, and official store flyers across all 8 live South African retailers (SPAR prices reflect the SPAR2U app).',
    steps: [
      'Tap the Deals tab in the bottom navigation bar.',
      'Search, filter by shop or category, or tap a store flyer to browse.',
      'Expired promos are hidden by default so you only see current deals.',
    ],
    whereToFind: 'Deals tab',
  },
  pantry: {
    topic: 'pantry',
    title: 'Pantry & Meal Planner',
    summary:
      'Track what is already in your cupboard, fridge, or freezer and optionally generate simple meal ideas from those ingredients.',
    steps: [
      'Open Pantry from the navigation menu.',
      'Add items manually or scan barcodes.',
      'Generate or refine a meal plan using only what you have on hand.',
    ],
    whereToFind: 'Pantry view',
  },
};

const TOPIC_ALIASES: Record<string, string> = {
  budget: 'budget',
  budget_mode: 'budget',
  spend: 'budget',
  swaps: 'budget',
  stokvel: 'stokvel',
  stokvel_mode: 'stokvel',
  hamper: 'stokvel',
  group: 'stokvel',
  scan: 'scan',
  barcode: 'scan',
  scanner: 'scan',
  price_check: 'scan',
  voice: 'voice',
  mic: 'voice',
  dictate: 'voice',
  receipt: 'receipts',
  receipts: 'receipts',
  till_slip: 'receipts',
  slip: 'receipts',
  photo: 'photo_list',
  photo_list: 'photo_list',
  snap: 'photo_list',
  snap_list: 'photo_list',
  handwritten: 'photo_list',
  true_cost: 'true_cost',
  delivery: 'true_cost',
  fuel: 'true_cost',
  trip_cost: 'true_cost',
  data_saver: 'data_saver',
  data: 'data_saver',
  images: 'data_saver',
  photos: 'data_saver',
  loyalty: 'loyalty_cards',
  loyalty_cards: 'loyalty_cards',
  cards: 'loyalty_cards',
  smart_shopper: 'loyalty_cards',
  xtra: 'loyalty_cards',
  wrewards: 'loyalty_cards',
  clubcard: 'loyalty_cards',
  mcard: 'loyalty_cards',
  offline: 'offline',
  pwa: 'offline',
  install: 'offline',
  share: 'share_list',
  share_list: 'share_list',
  whatsapp: 'share_list',
  specials: 'specials',
  deals: 'specials',
  flyers: 'specials',
  pantry: 'pantry',
  meal_plan: 'pantry',
  meals: 'pantry',
};

export function lookupAskBuddyFaq(topic: string): {
  found: boolean;
  entry?: AskBuddyFaqEntry;
  availableTopics: string[];
} {
  const normalized = String(topic || '')
    .trim()
    .toLowerCase()
    .replace(/[\s-]+/g, '_');
  const direct = TOPIC_ALIASES[normalized];
  if (direct && ASK_BUDDY_FAQ[direct]) {
    return {
      found: true,
      entry: ASK_BUDDY_FAQ[direct],
      availableTopics: Object.keys(ASK_BUDDY_FAQ),
    };
  }
  const fuzzyKey = Object.keys(ASK_BUDDY_FAQ).find(
    (k) => normalized.includes(k) || k.includes(normalized)
  );
  if (fuzzyKey) {
    return {
      found: true,
      entry: ASK_BUDDY_FAQ[fuzzyKey],
      availableTopics: Object.keys(ASK_BUDDY_FAQ),
    };
  }
  return {
    found: false,
    availableTopics: Object.keys(ASK_BUDDY_FAQ),
  };
}
