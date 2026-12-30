export type ShopKey =
  | 'checkers'
  | 'pnp'
  | 'shoprite'
  | 'spar'
  | 'woolworths'
  | 'makro'
  | 'dischem'
  | 'clicks'
  | 'takealot';
export type ComingSoonShopKey = 'boxer';
export type ShopMode = 'mix' | ShopKey;
export type AppView = 'pantry' | 'buddy' | 'specials' | 'order' | 'stokvel' | 'tech' | 'signin';
export type SortOption = 'best' | 'p-asc' | 'p-desc' | 'u-asc' | 's-asc' | 's-desc' | 'v';
export type LoyaltyCardKey =
  | 'xtra'
  | 'smart_shopper'
  | 'wrewards'
  | 'mcard'
  | 'better_rewards'
  | 'clubcard'
  | 'vitality';
export type LoyaltyProgramName =
  | 'Xtra Savings'
  | 'Smart Shopper'
  | 'SPAR Rewards'
  | 'WRewards'
  | 'Makro mCard'
  | 'Better Rewards'
  | 'ClubCard'
  | 'No loyalty card';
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
  eans?: string[];
  combo?: ComboRaw;
  multiBuy?: MultiBuyRule;
  image?: string;
  image_web?: string;
  image_url?: string;
  fallbackImage?: string | null;
  url?: string;
  validUntil?: string;
  promoName?: string;
  sourceCategory?: string;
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
  store: ShopKey;
  category: CategoryKey;
  aisleKey?: string;
  aisle?: string;
  eans?: string[];
  multiBuy?: MultiBuyRule | null;
  regularPrice?: number;
  comboNote?: string;
  image?: string;
  image_web?: string;
  image_url?: string;
  fallbackImage?: string | null;
  url?: string;
  validUntil?: string;
  sourceCategory?: string;
}

export interface CompactIndexRowMeta {
  cp?: number;
  c?: LoyaltyCardKey | null;
  b?: string;
  e?: string[];
  rp?: number;
  cn?: string;
  vu?: string;
  mb?: {q: number; bp: number; sp: number};
  iw?: string;
  iu?: string;
  fi?: string;
  sc?: string;
  /** Index into payload.aisles ([aisleKey, aisleLabel]) */
  a?: number;
}

/** Compact tuple row: [storeIdx, localIdx, categoryIdx, name, price, meta?] */
export type CompactIndexRow =
  | [number, number, number, string, number]
  | [number, number, number, string, number, CompactIndexRowMeta];

export interface CatalogueSplitIndexPayload {
  v: number;
  updated: string;
  totalItems: number;
  /** Present on partial payloads (top specials or single-shop index) */
  isPartial?: boolean;
  /** Present on per-shop index payloads */
  shop?: ShopKey;
  shops: Record<ShopKey, ShopMeta>;
  categoryCounts: Record<CategoryKey, number>;
  /** v10 object array format (kept optional for backwards compatibility) */
  items?: CompactIndexEntry[];
  /** v11 compact row format (smaller startup download) */
  stores?: ShopKey[];
  categories?: CategoryKey[];
  /** Precomputed [aisleKey, aisleLabel] table referenced by meta.a */
  aisles?: Array<[string, string]>;
  rows?: CompactIndexRow[];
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
  regularPrice?: number;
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
  /** Optional previous/regular price if explicitly provided by source data */
  wasPrice?: number;
  /** Loyalty card promotional price (equals price when no card promo) */
  cardPrice: number;
  /** Required loyalty card to unlock cardPrice/multiBuy, or null if open to all shoppers */
  card: LoyaltyCardKey | null;
  store: ShopKey;
  category: CategoryKey;
  aisleKey: string;
  aisle: string;
  sourceCategory?: string;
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
  fallbackImage?: string | null;
  /** Optional per-item promo start date (YYYY-MM-DD) overriding store-level validFrom */
  validFrom?: string;
  /** Optional per-item promo expiry (YYYY-MM-DD) overriding store-level validUntil */
  validUntil?: string;
}

export interface ShopMeta {
  validFrom: string;
  validUntil: string;
  itemCount: number;
  lastUpdated?: string;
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
  loyaltyProgram: LoyaltyProgramName;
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
  needsChoice?: string[];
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
  preferredPackSize?: string;
  barcodeNote?: string;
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
  ownerUid?: string;
  memberUids?: string[];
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
  deliveredVia?: 'web3forms' | 'server' | 'mailto' | 'local';
}

export type BudgetPeriod = 'week' | 'fortnight' | 'month';
export type BudgetItemTier = 'essential' | 'normal' | 'nice_to_have';

export interface BudgetModeConfig {
  enabled: boolean;
  amount: number;
  period: BudgetPeriod;
  householdSize: number;
  paydayDay: number;
  allowedStores: ShopKey[];
  hasStorage: boolean;
}

export type BudgetSwapStepKind =
  | 'store_switch'
  | 'cheaper_brand'
  | 'bulk_pack'
  | 'reduce_qty'
  | 'remove_nice_to_have';

export interface BudgetSwapSuggestion {
  id: string;
  step: BudgetSwapStepKind;
  needId: string;
  itemName: string;
  description: string;
  fromProductId?: string;
  fromProductName?: string;
  fromStore?: ShopKey;
  toProductId?: string;
  toProductName?: string;
  toStore?: ShopKey;
  fromQty: number;
  toQty: number;
  savingAmount: number;
}

export interface BudgetBasketLine {
  needId: string;
  needName: string;
  tier: BudgetItemTier;
  qty: number;
  product: IndexedProduct | null;
  lineCost: number;
}

export interface BudgetPacingInfo {
  daysUntilPayday: number;
  weeksUntilPayday: number;
  perWeekBudget: number;
  spentSoFarThisCycle: number;
  remainingCycleBudget: number;
  remainingPerWeek: number;
  onTrack: boolean;
  hasHistoryData: boolean;
}

export interface BudgetSolverResult {
  budget: number;
  period: BudgetPeriod;
  initialTotal: number;
  initialSingleStoreBest: {store: ShopKey; total: number} | null;
  initialSplitTotal: number;
  headroom: number;
  overBy: number;
  finalTotal: number;
  remainingAfterSwaps: number;
  fitsBudget: boolean;
  essentialsTotal: number;
  essentialsExceedBudget: boolean;
  essentialsShortfall: number;
  acceptedSavingsTotal: number;
  swaps: BudgetSwapSuggestion[];
  acceptedSwapIds: string[];
  lines: BudgetBasketLine[];
  initialLines: BudgetBasketLine[];
  order: Record<string, number>;
  pacing: BudgetPacingInfo;
}

export interface ReceiptLineItem {
  id: string;
  name: string;
  normalisedName: string;
  qty: number;
  unitPrice: number;
  lineTotal: number;
  confidenceFlag?: boolean;
  productId?: string;
  matchedProductName?: string;
  unitMetric?: '100g' | '100ml' | 'item';
  unitAmount?: number;
}

export interface ParsedReceiptSlip {
  store: string;
  branch?: string;
  date: string;
  lines: ReceiptLineItem[];
  total: number;
}

export interface StoredReceiptSlip {
  id: string;
  store: string;
  date: string;
  monthKey: string;
  lines: ReceiptLineItem[];
  total: number;
  createdAt: number;
}

export interface ReceiptConsentState {
  scanConsented: boolean;
  scanConsentedAt?: number;
  cloudSyncConsented: boolean;
  cloudSyncConsentedAt?: number;
}

export interface PersonalInflationItem {
  key: string;
  displayName: string;
  firstMonth: string;
  latestMonth: string;
  firstUnitPrice: number;
  latestUnitPrice: number;
  latestQty: number;
  changePct: number;
  monthCount: number;
}

export interface PersonalInflationResult {
  status: 'insufficient_data' | 'ready';
  repeatProductCount: number;
  minimumRequired: number;
  slipCount: number;
  monthCount: number;
  weightedInflationPct: number | null;
  items: PersonalInflationItem[];
}

export type StokvelType = 'hamper' | 'monthly';
export type StokvelHamperTemplateKey = 'festive' | 'monthly_staples' | 'braai' | 'custom';

export interface StokvelMember {
  id: string;
  /** First name only — never phone numbers or ID numbers. */
  firstName: string;
  contributionOverride?: number;
}

export interface StokvelLedgerEntry {
  id: string;
  memberId: string;
  /** YYYY-MM */
  monthKey: string;
  amount: number;
  /** ISO YYYY-MM-DD when marked paid, or omitted/undefined if unpaid. */
  paidOn?: string;
}

export interface StokvelHamperLine {
  id: string;
  query: string;
  qtyPerHamper: number;
  productId?: string;
}

export interface Stokvel {
  id: string;
  name: string;
  type: StokvelType;
  members: StokvelMember[];
  /** Default monthly contribution in Rand per member. */
  monthlyContribution: number;
  /** Optional target payout/buying date (ISO YYYY-MM-DD, e.g. 2026-12-15). */
  targetDate?: string;
  hamperTemplate?: StokvelHamperTemplateKey;
  /** False = hamperCount equals member count; true = one shared bulk buy. */
  sharedBulkBuy?: boolean;
  hamperLines?: StokvelHamperLine[];
  ledger?: StokvelLedgerEntry[];
  createdAt: number;
}
