export type ShopKey = 'checkers' | 'pnp' | 'shoprite' | 'woolworths' | 'makro';
export type ComingSoonShopKey = 'spar' | 'boxer';
export type ShopMode = 'mix' | ShopKey;
export type AppView = 'pantry' | 'buddy' | 'specials' | 'order' | 'signin';
export type SortOption =
  | 'p-asc'
  | 'p-desc'
  | 'u-asc'
  | 's-asc'
  | 's-desc'
  | 'v'
  | 'd-pct';
export type DealTimingFilter = 'all' | 'ending_soon' | 'extended';
export type LoyaltyCardKey = 'xtra' | 'smart_shopper' | 'wrewards' | 'mcard';
export type LanguageCode =
  | 'en'
  | 'af'
  | 'zu'
  | 'xh'
  | 'nso'
  | 'tn'
  | 'st'
  | 'ts'
  | 'ss'
  | 've'
  | 'nr';

export type CategoryKey =
  | 'all'
  | 'produce'
  | 'pantry'
  | 'snacks'
  | 'meat'
  | 'deli'
  | 'bakery'
  | 'dairy'
  | 'frozen'
  | 'drinks'
  | 'hot'
  | 'liquor'
  | 'baby'
  | 'health'
  | 'personal'
  | 'household'
  | 'pet'
  | 'appliances'
  | 'devices'
  | 'outdoor'
  | 'toys'
  | 'other';

export interface ComboRaw {
  packQty: number;
  singleEst?: number;
  note?: string;
}

export interface MultiBuyRule {
  qty: number;
  bundlePrice: number;
  singlePrice: number;
  note?: string;
}

export interface UnitPriceInfo {
  unitKind: 'mass' | 'volume' | 'count';
  unitMetric: '100g' | '100ml' | 'item';
  totalQuantity: number;
  unitCost: number;
  cardUnitCost: number;
  display: string;
}

export interface RawCatalogueItem {
  name: string;
  price: number;
  cardPrice?: number;
  card?: LoyaltyCardKey;
  wasPrice?: number;
  validUntil?: string;
  eans?: string[];
  combo?: ComboRaw;
  multiBuy?: MultiBuyRule;
  image?: string;
  image_web?: string;
  image_url?: string;
  url?: string;
}

export type RawCatalogueTuple = [
  name: string,
  price: number,
  packQty?: number,
  singleEst?: number,
  image?: string,
];

export interface RawShopCatalogue {
  validFrom: string;
  validUntil: string;
  items: Array<RawCatalogueItem | RawCatalogueTuple>;
}

export interface RawCataloguePayload {
  v?: number;
  updated: string;
  shops: Record<ShopKey, RawShopCatalogue>;
}

/** Compact lightweight search index item loaded immediately on startup */
export interface CompactIndexEntry {
  id: string;
  name: string;
  price: number;
  cardPrice?: number;
  card?: LoyaltyCardKey | null;
  wasPrice?: number;
  validUntil?: string;
  store: ShopKey;
  category: CategoryKey;
  aisleKey?: string;
  aisle?: string;
  eans?: string[];
  multiBuy?: MultiBuyRule | null;
  comboNote?: string;
  image?: string;
  image_web?: string;
  image_url?: string;
  url?: string;
}

export interface CatalogueSplitIndexPayload {
  v: number;
  updated: string;
  totalItems: number;
  shops: Record<ShopKey, ShopMeta>;
  categoryCounts: Record<CategoryKey, number>;
  items: CompactIndexEntry[];
}

export interface CatalogueCategoryChunkPayload {
  v: number;
  updated: string;
  category: CategoryKey;
  items: CompactIndexEntry[];
}

export interface ComboInfo {
  isCombo: boolean;
  packQty: number;
  unitPrice: number;
  saving: number;
  bestChoice: 'combo' | 'single';
  badgeText: string;
  detailText: string;
}

export interface ParsedSize {
  base: number;
  vol: boolean;
  packCount?: number;
}

export interface IndexedProduct {
  id: string;
  name: string;
  lowerName: string;
  normalizedKey: string;
  /** Standard shelf/single price (without loyalty card) */
  price: number;
  /** Loyalty card promotional price (equals price when no card promo) */
  cardPrice: number;
  /** Original single shelf price for non-card promos when reduced */
  wasPrice?: number;
  /** Required loyalty card to unlock cardPrice/multiBuy, or null if open to all shoppers */
  card: LoyaltyCardKey | null;
  /** Optional item-level promo expiry date (YYYY-MM-DD), overriding shop-wide validUntil */
  validUntil?: string;
  store: ShopKey;
  category: CategoryKey;
  aisleKey: string;
  aisle: string;
  size: ParsedSize | null;
  combo: ComboInfo;
  multiBuy: MultiBuyRule | null;
  unitPrice: UnitPriceInfo | null;
  unitDisplay: string;
  /** Precomputed pack count for fast matching on Android */
  packCount?: number | null;
  /** Precomputed normalized word set for fast O(1) matching (memory-only, never persisted) */
  searchTokenSet?: Set<string>;
  eans?: string[];
  url: string;
  image?: string;
  image_web?: string;
  image_url?: string;
}

export interface ShopMeta {
  validFrom: string;
  validUntil: string;
  itemCount: number;
}

export interface CatalogueMeta {
  updated: string;
  lastSyncedAt: number;
  source: 'network' | 'cache' | 'seed';
  shops: Record<ShopKey, ShopMeta>;
}

export interface ListNeed {
  id: string;
  need: string;
  raw: string;
  qty: number;
  picks: Partial<Record<ShopKey, string>>;
}

export interface CustomListItem {
  id: string;
  name: string;
  qty: number;
  estimatedPrice: number;
  checked: boolean;
}

export interface SavedList {
  id: string;
  name: string;
  updatedAt: number;
  budget: number;
  mode: ShopMode;
  needs: ListNeed[];
  order: Record<string, number>;
  checkedIds: string[];
  customItems: CustomListItem[];
}

export interface SubstituteSuggestion {
  needId: string;
  needName: string;
  product: IndexedProduct;
  costForQty: number;
  unitDisplay: string;
}

export interface ShopComparisonRow {
  store: ShopKey;
  label: string;
  loyaltyProgram: 'Xtra Savings' | 'Smart Shopper' | 'WRewards' | 'Makro mCard';
  requiredCard: LoyaltyCardKey | null;
  loyaltySaved: number;
  potentialCardSavings: number;
  total: number;
  totalWithSubstitutes: number;
  missing: string[];
  substitutes: SubstituteSuggestion[];
  comboWins: string[];
  matchedCount: number;
  totalNeeds: number;
  sizeMismatchCount?: number;
}

export type PantryStorage = 'pantry' | 'fridge' | 'freezer';

export interface PantryItem {
  id: string;
  name: string;
  quantity: string;
  storage: PantryStorage;
  category: CategoryKey;
  addedAt: number;
  barcode?: string;
}

export interface PlannedMeal {
  slot: 'Breakfast' | 'Lunch' | 'Dinner' | 'Snack';
  title: string;
  prepMinutes: number;
  description: string;
  pantryIngredientsUsed: string[];
  missingIngredients: string[];
  steps: string[];
}

export interface MealPlanDay {
  dayLabel: string;
  meals: PlannedMeal[];
}

export interface MealPlanShoppingItem {
  item: string;
  reason: string;
}

export interface MealPlanResult {
  planTitle: string;
  summary: string;
  estimatedSavingsNote: string;
  days: MealPlanDay[];
  consolidatedShoppingList: MealPlanShoppingItem[];
  buddyReply?: string;
  source?: 'ai' | 'offline';
  generatedAt: number;
}

export interface WatchedItem {
  id: string;
  query: string;
  targetPrice?: number;
  createdAt: number;
}

export type PushPermissionState =
  | 'granted'
  | 'denied'
  | 'default'
  | 'unsupported';

export interface PriceDropSubscription {
  id: string;
  productId: string;
  productName: string;
  store: ShopKey;
  targetPrice: number;
  currentPrice: number;
  enabled: boolean;
  pushSubscribed: boolean;
  pushEndpoint?: string;
  lastNotifiedPrice?: number;
  lastNotifiedAt?: number;
  createdAt: number;
  updatedAt: number;
}

export interface PriceHistorySnapshot {
  date: string;
  prices: Record<string, number>;
}

export interface SpendLogEntry {
  id: string;
  date: string;
  monthKey: string;
  totalSpent: number;
  estimatedSaved: number;
  itemCount: number;
  shopSummary: string;
  note?: string;
}

export interface FamilyListRecord {
  code: string;
  name: string;
  updatedAt: number;
  budget: number;
  mode: ShopMode;
  needs: ListNeed[];
  order: Record<string, number>;
  customItems: CustomListItem[];
}

export type FeedbackCategory =
  | 'bug'
  | 'missing_item'
  | 'tile_issue'
  | 'meal_plan'
  | 'suggestion';

export interface FeedbackSubmission {
  id: string;
  category: FeedbackCategory;
  page: AppView;
  summary: string;
  details: string;
  contact?: string;
  createdAt: number;
  deliveredVia?: 'web3forms' | 'server' | 'github' | 'local';
}
