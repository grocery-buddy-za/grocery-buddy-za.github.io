export type ShopKey = 'checkers' | 'pnp' | 'shoprite' | 'woolworths' | 'boxer';
export type ComingSoonShopKey = 'spar';
export type ShopMode = 'mix' | ShopKey;
export type AppView = 'pantry' | 'buddy' | 'specials' | 'order' | 'tiles';
export type SortOption = 'p-asc' | 'p-desc' | 's-asc' | 's-desc' | 'v';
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
  | 'devices'
  | 'meat'
  | 'dairy'
  | 'bakery'
  | 'pantry'
  | 'hot'
  | 'drinks'
  | 'liquor'
  | 'snacks'
  | 'household'
  | 'other';

export interface ComboRaw {
  packQty: number;
  singleEst?: number;
  note?: string;
}

export interface RawCatalogueItem {
  name: string;
  price: number;
  combo?: ComboRaw;
  image?: string;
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
}

export interface IndexedProduct {
  id: string;
  name: string;
  lowerName: string;
  normalizedKey: string;
  price: number;
  store: ShopKey;
  category: CategoryKey;
  size: ParsedSize | null;
  combo: ComboInfo;
  unitDisplay: string;
  url: string;
  image?: string;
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

export interface ShopComparisonRow {
  store: ShopKey;
  label: string;
  loyaltyProgram: 'Xtra Savings' | 'Smart Shopper' | 'WRewards' | 'Boxer Specials';
  loyaltySaved: number;
  total: number;
  missing: string[];
  comboWins: string[];
  matchedCount: number;
  totalNeeds: number;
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
  deliveredVia?: 'server' | 'github' | 'local';
}
