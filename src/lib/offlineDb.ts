import {isSupportedLanguage} from './i18n';
import type {
  BudgetItemTier,
  BudgetModeConfig,
  CatalogueCategoryChunkPayload,
  CatalogueSplitIndexPayload,
  CategoryKey,
  CustomListItem,
  LanguageCode,
  ListNeed,
  LoyaltyCardKey,
  MealPlanResult,
  PantryItem,
  PriceHistorySnapshot,
  RawCataloguePayload,
  ReceiptConsentState,
  SavedList,
  ShopKey,
  ShopMode,
  SpendLogEntry,
  Stokvel,
  StoredReceiptSlip,
  WatchedItem,
} from '../types/grocery';

const DB_NAME = 'grocery_buddy_za_db';
const DB_VERSION = 1;
const STORE_CATALOGUE = 'catalogue_cache';
const STORE_APP_STATE = 'app_state';
const LS_KEY = 'gb_za_v3_state';

let currentUserSub: string | null = null;

export function setStorageUser(sub: string | null): void {
  currentUserSub = sub;
}

const lsKey = () => (currentUserSub ? `${LS_KEY}:g:${currentUserSub}` : LS_KEY);
const dbKey = () => (currentUserSub ? `primary:g:${currentUserSub}` : 'primary');

export interface PersistedAppState {
  updatedAt: number;
  activeListId: string;
  budget: number;
  mode: ShopMode;
  needs: SavedList['needs'];
  order: SavedList['order'];
  checkedIds: string[];
  customItems: SavedList['customItems'];
  savedLists: SavedList[];
  pantryItems: PantryItem[];
  lastMealPlan: MealPlanResult | null;
  theme: 'light' | 'dark';
  language: LanguageCode;
  watchedItems: WatchedItem[];
  priceSnapshots: PriceHistorySnapshot[];
  spendingHistory: SpendLogEntry[];
  monthlyBudgetGoal: number;
  familyCode: string | null;
  ownedCards?: LoyaltyCardKey[];
  promptedCards?: LoyaltyCardKey[];
  costPerExtraStore?: number;
  budgetConfig?: BudgetModeConfig;
  budgetItemTiers?: Record<string, BudgetItemTier>;
  rejectedBudgetSwapIds?: string[];
  acceptedBudgetSwapSavings?: number;
  receiptSlips?: StoredReceiptSlip[];
  receiptConsent?: ReceiptConsentState;
  stokvels?: Stokvel[];
}

export const STARTER_PANTRY_ITEMS: PantryItem[] = [
  {
    id: 'pantry-seed-1',
    name: 'Albany White Bread 700g',
    quantity: '1 loaf',
    storage: 'pantry',
    category: 'bakery',
    addedAt: Date.now() - 86400000,
  },
  {
    id: 'pantry-seed-2',
    name: 'Clover Full Cream Milk 2L',
    quantity: '1.5 L',
    storage: 'fridge',
    category: 'dairy',
    addedAt: Date.now() - 80000000,
  },
  {
    id: 'pantry-seed-3',
    name: 'Large Eggs 18s',
    quantity: '10 left',
    storage: 'fridge',
    category: 'dairy',
    addedAt: Date.now() - 72000000,
  },
  {
    id: 'pantry-seed-4',
    name: 'Chicken Drumsticks & Thighs',
    quantity: '1 kg',
    storage: 'freezer',
    category: 'meat',
    addedAt: Date.now() - 60000000,
  },
  {
    id: 'pantry-seed-5',
    name: 'Tastic Long Grain Rice 2kg',
    quantity: '1.2 kg',
    storage: 'pantry',
    category: 'pantry',
    addedAt: Date.now() - 50000000,
  },
  {
    id: 'pantry-seed-6',
    name: 'Koo Baked Beans 410g',
    quantity: '2 tins',
    storage: 'pantry',
    category: 'pantry',
    addedAt: Date.now() - 40000000,
  },
  {
    id: 'pantry-seed-7',
    name: 'Onions 1kg',
    quantity: '4 onions',
    storage: 'pantry',
    category: 'pantry',
    addedAt: Date.now() - 30000000,
  },
  {
    id: 'pantry-seed-8',
    name: 'Tomatoes 1kg',
    quantity: '5 tomatoes',
    storage: 'fridge',
    category: 'pantry',
    addedAt: Date.now() - 25000000,
  },
  {
    id: 'pantry-seed-9',
    name: 'Lancewood Cheddar Cheese 400g',
    quantity: 'Half block',
    storage: 'fridge',
    category: 'dairy',
    addedAt: Date.now() - 20000000,
  },
  {
    id: 'pantry-seed-10',
    name: 'Ace Maize Meal 5kg',
    quantity: '2 kg left',
    storage: 'pantry',
    category: 'pantry',
    addedAt: Date.now() - 10000000,
  },
];

export const DEFAULT_APP_STATE: PersistedAppState = {
  updatedAt: 0,
  activeListId: 'default-weekly',
  budget: 1000,
  mode: 'mix',
  needs: [],
  order: {},
  checkedIds: [],
  customItems: [],
  savedLists: [
    {
      id: 'default-weekly',
      name: 'Weekly Essentials',
      updatedAt: Date.now(),
      budget: 1000,
      mode: 'mix',
      needs: [],
      order: {},
      checkedIds: [],
      customItems: [],
    },
  ],
  pantryItems: STARTER_PANTRY_ITEMS,
  lastMealPlan: null,
  theme: 'light',
  language: 'en',
  watchedItems: [
    {
      id: 'watch-seed-1',
      query: 'cooking oil',
      targetPrice: 80,
      createdAt: Date.now() - 86400000,
    },
  ],
  priceSnapshots: [],
  spendingHistory: [],
  monthlyBudgetGoal: 3500,
  familyCode: null,
  ownedCards: [],
  promptedCards: [],
  costPerExtraStore: 40,
  budgetConfig: {
    enabled: false,
    amount: 1000,
    period: 'week',
    householdSize: 2,
    paydayDay: 25,
    allowedStores: [
      'checkers',
      'pnp',
      'shoprite',
      'spar',
      'woolworths',
      'makro',
      'dischem',
      'clicks',
      'takealot',
    ],
    hasStorage: false,
  },
  budgetItemTiers: {},
  rejectedBudgetSwapIds: [],
  acceptedBudgetSwapSavings: 0,
  receiptSlips: [],
  receiptConsent: {
    scanConsented: false,
    cloudSyncConsented: false,
  },
  stokvels: [],
};

export const SEED_CATALOGUE: RawCataloguePayload = {
  v: 2,
  updated: '2026-12-05',
  shops: {
    checkers: {
      validFrom: '2026-11-30',
      validUntil: '2026-12-13',
      items: [
        ['Albany White Bread 700g', 18.99],
        ['Parmalat Everfresh Long Life Milk 6 x 1L', 99.99],
        ['Lancewood Cheddar Cheese 800g', 99.99],
        ['Coca-Cola Original Taste 2L (Buy 2)', 44.0],
        ['Twinsaver 2-Ply Toilet Rolls 24-Pack', 149.99],
      ],
    },
    pnp: {
      validFrom: '2026-11-30',
      validUntil: '2026-12-13',
      items: [
        ['PnP Hotdog Rolls 6 Pack', 17.99, 1, 18.99],
        ['PnP UHT Full Cream Milk 6 x 1L', 97.99, 1, 99.99],
        ['Rama 70% Fat Spread Original 500g', 27.99, 1, 36.99],
        ['All Gold Tomato Sauce 700ml', 34.99, 1, 41.99],
        ['PnP All Purpose Potatoes 2kg', 150, 5, 224.95],
      ],
    },
    shoprite: {
      validFrom: '2026-11-23',
      validUntil: '2026-12-06',
      items: [
        ['Blue Ribbon White Bread 700g', 17.99],
        ['Ace Super Maize Meal 5kg', 69.99],
        ['Koo Baked Beans in Tomato Sauce 410g', 16.99],
        ['Tastic Long Grain Parboiled Rice 2kg', 34.99],
        ['Sunlight Dishwashing Liquid 750ml', 29.99],
      ],
    },
    spar: {
      validFrom: '2026-12-18',
      validUntil: '2026-12-25',
      items: [
        ['Dewfresh Pasteurised Fresh Low Fat Milk (2L)', 32.99],
        ['Tastic Long Grain Parboiled White Rice (2kg)', 32.99, 1, 39.99],
        ['SPAR Sunflower Oil (2L)', 84.99],
        ['Coca-Cola Original Taste Soft Drink, Less Sugar (2L)', 29.49],
        ['Albany Low GI White Bread (700g)', 26.99],
      ],
    },
    woolworths: {
      validFrom: '2026-12-08',
      validUntil: '2026-12-20',
      items: [
        ['Woolworths Full Cream Milk 2L', 35.99],
        ['Woolworths Free Range Large Eggs 18-Pack', 69.99],
        ['Woolworths Vintage Cheddar 400g', 79.99],
        ['Woolworths Sourdough Loaf 600g', 34.99],
        ['Woolworths Olive Oil Blend 750ml', 99.99],
      ],
    },
    makro: {
      validFrom: '2026-12-01',
      validUntil: '2026-12-15',
      items: [
        ['All Gold Smooth Apricot 900 g', 37.95, 1, 47.95],
        ['M Dish Washing Liquid Lemon, 1.5 L', 45.95, 1, 60.95],
        ['Clover Tropika Orange Flavoured Diary Fruit Mix 6 x 200 ml', 33.33, 1, 35.95],
        ['Rhodes Baked Beans In Tomato Sauce 400 g', 14.95],
        ['Bokomo Corn Flakes Box 1 kg', 54.95],
      ],
    },
    dischem: {
      validFrom: '2026-12-06',
      validUntil: '2027-01-15',
      items: [
        ['Nivea Sun Protect & Moisture SPF50+ 200ml', 199.99],
        ['Bio-Oil Skincare Oil 200ml', 249.99],
        ['Colgate Total Toothpaste 75ml', 44.99],
        ['USN Whey Protein 2kg', 749.99],
        ['Vichy Ideal Soleil Spf50+ Hydrating Milk For Adults And Chil', 592.99],
      ],
    },
    clicks: {
      validFrom: '2026-12-06',
      validUntil: '2027-01-15',
      items: [
        ['Essentiale Extreme 100 Capsules', 260, 1, 326],
        ['Colgate Sensitive Pro-Relief Fluoride Toothpaste 75ml', 83, 1, 99.99],
        ['Colgate Optic White Instant Toothpaste 75ml', 83, 1, 99.99],
        ['Portia M Petroleum Jelly For Baby Unscented 250ml', 36.99],
        ['Clicks High Shine Pantihose Black M', 72.99],
      ],
    },
    takealot: {
      validFrom: '2026-12-30',
      validUntil: '2027-01-03',
      items: [],
    },
  },
};

let dbPromise: Promise<IDBDatabase | null> | null = null;

function openDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve) => {
    try {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_CATALOGUE)) {
          db.createObjectStore(STORE_CATALOGUE);
        }
        if (!db.objectStoreNames.contains(STORE_APP_STATE)) {
          db.createObjectStore(STORE_APP_STATE);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
  return dbPromise;
}

export interface CachedCatalogueRecord {
  payload: RawCataloguePayload;
  cachedAt: number;
}

export async function readCachedCatalogue(): Promise<CachedCatalogueRecord | null> {
  const db = await openDb();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_CATALOGUE, 'readonly');
      const store = tx.objectStore(STORE_CATALOGUE);
      const req = store.get('latest');
      req.onsuccess = () =>
        resolve((req.result as CachedCatalogueRecord) || null);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function writeCachedCatalogue(
  payload: RawCataloguePayload
): Promise<void> {
  const db = await openDb();
  if (!db) return;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_CATALOGUE, 'readwrite');
      const store = tx.objectStore(STORE_CATALOGUE);
      store.put({payload, cachedAt: Date.now()}, 'latest');
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export async function readCachedSplitIndex(): Promise<{
  payload: CatalogueSplitIndexPayload;
  cachedAt: number;
} | null> {
  const db = await openDb();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_CATALOGUE, 'readonly');
      const store = tx.objectStore(STORE_CATALOGUE);
      const req = store.get('latest-index');
      req.onsuccess = () =>
        resolve(
          (req.result as {
            payload: CatalogueSplitIndexPayload;
            cachedAt: number;
          }) || null
        );
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function writeCachedSplitIndex(
  payload: CatalogueSplitIndexPayload
): Promise<void> {
  const db = await openDb();
  if (!db) return;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_CATALOGUE, 'readwrite');
      const store = tx.objectStore(STORE_CATALOGUE);
      store.put({payload, cachedAt: Date.now()}, 'latest-index');
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export async function readCachedCategoryChunk(
  category: CategoryKey
): Promise<CatalogueCategoryChunkPayload | null> {
  const db = await openDb();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_CATALOGUE, 'readonly');
      const store = tx.objectStore(STORE_CATALOGUE);
      const req = store.get(`cat:${category}`);
      req.onsuccess = () =>
        resolve((req.result as CatalogueCategoryChunkPayload) || null);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function writeCachedCategoryChunk(
  category: CategoryKey,
  payload: CatalogueCategoryChunkPayload
): Promise<void> {
  const db = await openDb();
  if (!db) return;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_CATALOGUE, 'readwrite');
      const store = tx.objectStore(STORE_CATALOGUE);
      store.put(payload, `cat:${category}`);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

const VALID_CARDS = new Set<LoyaltyCardKey>([
  'xtra',
  'smart_shopper',
  'wrewards',
  'mcard',
  'better_rewards',
  'clubcard',
  'vitality',
]);

const VALID_SHOP_MODES = new Set<ShopMode>([
  'mix',
  'checkers',
  'pnp',
  'shoprite',
  'spar',
  'woolworths',
  'makro',
  'dischem',
  'clicks',
  'takealot',
]);

function sanitizeShopMode(mode: unknown): ShopMode {
  return typeof mode === 'string' && VALID_SHOP_MODES.has(mode as ShopMode)
    ? (mode as ShopMode)
    : 'mix';
}

export function normalizeAppState(
  raw: Partial<PersistedAppState> | null | undefined
): PersistedAppState {
  if (!raw || typeof raw !== 'object') return DEFAULT_APP_STATE;
  const normalizedLists: SavedList[] =
    Array.isArray(raw.savedLists) && raw.savedLists.length > 0
      ? raw.savedLists.map((l, idx) => ({
          id: typeof l.id === 'string' && l.id ? l.id : `list-${idx + 1}`,
          name: typeof l.name === 'string' && l.name.trim() ? l.name : 'Saved List',
          updatedAt: typeof l.updatedAt === 'number' ? l.updatedAt : Date.now(),
          budget: typeof l.budget === 'number' ? l.budget : 1000,
          mode: sanitizeShopMode(l.mode),
          needs: Array.isArray(l.needs) ? l.needs : [],
          order: l.order && typeof l.order === 'object' ? l.order : {},
          checkedIds: Array.isArray(l.checkedIds) ? l.checkedIds : [],
          customItems: Array.isArray(l.customItems) ? l.customItems : [],
        }))
      : DEFAULT_APP_STATE.savedLists;

  const ownedCards: LoyaltyCardKey[] = Array.isArray(raw.ownedCards)
    ? Array.from(new Set(raw.ownedCards.filter((c) => VALID_CARDS.has(c))))
    : [];

  const promptedCards: LoyaltyCardKey[] = Array.isArray(raw.promptedCards)
    ? Array.from(new Set(raw.promptedCards.filter((c) => VALID_CARDS.has(c))))
    : [];

  const costPerExtraStore =
    typeof raw.costPerExtraStore === 'number' && Number.isFinite(raw.costPerExtraStore)
      ? Math.max(0, Math.min(500, Math.round(raw.costPerExtraStore)))
      : 40;

  const validStores = new Set<ShopKey>([
    'checkers',
    'pnp',
    'shoprite',
    'spar',
    'woolworths',
    'makro',
    'dischem',
    'clicks',
    'takealot',
  ]);
  const rawBc = raw.budgetConfig;
  const defaultBc = DEFAULT_APP_STATE.budgetConfig!;
  const allowedStores =
    rawBc && Array.isArray(rawBc.allowedStores)
      ? Array.from(new Set(rawBc.allowedStores.filter((s) => validStores.has(s))))
      : defaultBc.allowedStores;
  const budgetConfig: BudgetModeConfig = {
    enabled: Boolean(rawBc?.enabled),
    amount:
      typeof rawBc?.amount === 'number' && Number.isFinite(rawBc.amount) && rawBc.amount >= 0
        ? Math.min(250000, Math.round(rawBc.amount * 100) / 100)
        : defaultBc.amount,
    period:
      rawBc?.period === 'week' || rawBc?.period === 'fortnight' || rawBc?.period === 'month'
        ? rawBc.period
        : defaultBc.period,
    householdSize:
      typeof rawBc?.householdSize === 'number' && Number.isFinite(rawBc.householdSize)
        ? Math.max(1, Math.min(20, Math.round(rawBc.householdSize)))
        : defaultBc.householdSize,
    paydayDay:
      typeof rawBc?.paydayDay === 'number' && Number.isFinite(rawBc.paydayDay)
        ? Math.max(1, Math.min(31, Math.round(rawBc.paydayDay)))
        : defaultBc.paydayDay,
    allowedStores: allowedStores.length > 0 ? allowedStores : defaultBc.allowedStores,
    hasStorage: Boolean(rawBc?.hasStorage),
  };

  const budgetItemTiers: Record<string, BudgetItemTier> = {};
  if (raw.budgetItemTiers && typeof raw.budgetItemTiers === 'object') {
    for (const [k, v] of Object.entries(raw.budgetItemTiers)) {
      if (v === 'essential' || v === 'normal' || v === 'nice_to_have') {
        budgetItemTiers[k] = v;
      }
    }
  }

  const rejectedBudgetSwapIds = Array.isArray(raw.rejectedBudgetSwapIds)
    ? Array.from(
        new Set(
          raw.rejectedBudgetSwapIds
            .filter((id): id is string => typeof id === 'string' && id.trim().length > 0)
            .slice(0, 120)
        )
      )
    : [];

  const acceptedBudgetSwapSavings =
    typeof raw.acceptedBudgetSwapSavings === 'number' &&
    Number.isFinite(raw.acceptedBudgetSwapSavings) &&
    raw.acceptedBudgetSwapSavings >= 0
      ? Math.round(raw.acceptedBudgetSwapSavings * 100) / 100
      : 0;

  const receiptSlips: StoredReceiptSlip[] = Array.isArray(raw.receiptSlips)
    ? raw.receiptSlips
        .filter((s) => s && typeof s === 'object' && typeof s.id === 'string' && Array.isArray(s.lines))
        .slice(0, 200)
        .map((s) => ({
          id: String(s.id).slice(0, 80),
          store: String(s.store || 'Unknown Store').slice(0, 60),
          date: /^\d{4}-\d{2}-\d{2}$/.test(String(s.date || ''))
            ? String(s.date)
            : new Date().toISOString().slice(0, 10),
          monthKey: /^\d{4}-\d{2}$/.test(String(s.monthKey || ''))
            ? String(s.monthKey)
            : String(s.date || new Date().toISOString().slice(0, 10)).slice(0, 7),
          lines: s.lines
            .filter((l) => l && typeof l === 'object' && typeof l.name === 'string')
            .slice(0, 150)
            .map((l, idx) => ({
              id: String(l.id || `line-${idx + 1}`).slice(0, 64),
              name: String(l.name).slice(0, 140),
              normalisedName: String(l.normalisedName || l.name).toLowerCase().slice(0, 140),
              qty: typeof l.qty === 'number' && Number.isFinite(l.qty) && l.qty > 0 ? l.qty : 1,
              unitPrice:
                typeof l.unitPrice === 'number' && Number.isFinite(l.unitPrice) && l.unitPrice >= 0
                  ? Math.round(l.unitPrice * 100) / 100
                  : 0,
              lineTotal:
                typeof l.lineTotal === 'number' && Number.isFinite(l.lineTotal) && l.lineTotal >= 0
                  ? Math.round(l.lineTotal * 100) / 100
                  : 0,
              ...(typeof l.confidenceFlag === 'boolean' ? {confidenceFlag: l.confidenceFlag} : {}),
              ...(typeof l.productId === 'string' && l.productId ? {productId: l.productId.slice(0, 128)} : {}),
              ...(typeof l.matchedProductName === 'string' && l.matchedProductName
                ? {matchedProductName: l.matchedProductName.slice(0, 140)}
                : {}),
              ...(l.unitMetric === '100g' || l.unitMetric === '100ml' || l.unitMetric === 'item'
                ? {unitMetric: l.unitMetric}
                : {}),
              ...(typeof l.unitAmount === 'number' && Number.isFinite(l.unitAmount)
                ? {unitAmount: l.unitAmount}
                : {}),
            })),
          total:
            typeof s.total === 'number' && Number.isFinite(s.total) && s.total >= 0
              ? Math.round(s.total * 100) / 100
              : 0,
          createdAt:
            typeof s.createdAt === 'number' && Number.isFinite(s.createdAt)
              ? s.createdAt
              : Date.now(),
        }))
    : [];

  const rawRc = raw.receiptConsent;
  const receiptConsent: ReceiptConsentState = {
    scanConsented: Boolean(rawRc?.scanConsented),
    ...(typeof rawRc?.scanConsentedAt === 'number' && Number.isFinite(rawRc.scanConsentedAt)
      ? {scanConsentedAt: rawRc.scanConsentedAt}
      : {}),
    cloudSyncConsented: Boolean(rawRc?.cloudSyncConsented),
    ...(typeof rawRc?.cloudSyncConsentedAt === 'number' &&
    Number.isFinite(rawRc.cloudSyncConsentedAt)
      ? {cloudSyncConsentedAt: rawRc.cloudSyncConsentedAt}
      : {}),
  };

  const sanitizeMemberFirstName = (name: unknown, idx: number): string => {
    const cleaned = String(name || '')
      .replace(/[0-9+@#()]/g, ' ')
      .trim()
      .split(/\s+/)[0] || `Member ${idx + 1}`;
    return cleaned.slice(0, 32);
  };

  const stokvels: Stokvel[] = Array.isArray(raw.stokvels)
    ? raw.stokvels
        .filter((sv) => sv && typeof sv === 'object' && typeof sv.id === 'string')
        .slice(0, 20)
        .map((sv) => ({
          id: String(sv.id).slice(0, 64),
          name: String(sv.name || 'Our Stokvel').trim().slice(0, 80) || 'Our Stokvel',
          type: sv.type === 'monthly' ? 'monthly' : 'hamper',
          members: Array.isArray(sv.members)
            ? sv.members
                .filter((m) => m && typeof m === 'object')
                .slice(0, 60)
                .map((m, idx) => ({
                  id: String(m.id || `m-${idx + 1}`).slice(0, 64),
                  firstName: sanitizeMemberFirstName(m.firstName, idx),
                  ...(typeof m.contributionOverride === 'number' &&
                  Number.isFinite(m.contributionOverride) &&
                  m.contributionOverride >= 0
                    ? {contributionOverride: Math.round(m.contributionOverride * 100) / 100}
                    : {}),
                }))
            : [],
          monthlyContribution:
            typeof sv.monthlyContribution === 'number' &&
            Number.isFinite(sv.monthlyContribution) &&
            sv.monthlyContribution >= 0
              ? Math.round(sv.monthlyContribution * 100) / 100
              : 0,
          ...(typeof sv.targetDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(sv.targetDate)
            ? {targetDate: sv.targetDate}
            : {}),
          ...(sv.hamperTemplate === 'festive' ||
          sv.hamperTemplate === 'monthly_staples' ||
          sv.hamperTemplate === 'braai' ||
          sv.hamperTemplate === 'custom'
            ? {hamperTemplate: sv.hamperTemplate}
            : {}),
          sharedBulkBuy: Boolean(sv.sharedBulkBuy),
          hamperLines: Array.isArray(sv.hamperLines)
            ? sv.hamperLines
                .filter((hl) => hl && typeof hl === 'object' && typeof hl.query === 'string')
                .slice(0, 80)
                .map((hl, idx) => ({
                  id: String(hl.id || `hl-${idx + 1}`).slice(0, 64),
                  query: String(hl.query).trim().slice(0, 120),
                  qtyPerHamper:
                    typeof hl.qtyPerHamper === 'number' && Number.isFinite(hl.qtyPerHamper) && hl.qtyPerHamper > 0
                      ? Math.min(50, Math.round(hl.qtyPerHamper))
                      : 1,
                  ...(typeof hl.productId === 'string' && hl.productId
                    ? {productId: hl.productId.slice(0, 128)}
                    : {}),
                }))
            : [],
          ledger: Array.isArray(sv.ledger)
            ? sv.ledger
                .filter(
                  (le) =>
                    le &&
                    typeof le === 'object' &&
                    typeof le.memberId === 'string' &&
                    typeof le.monthKey === 'string'
                )
                .slice(0, 1000)
                .map((le, idx) => ({
                  id: String(le.id || `le-${idx + 1}`).slice(0, 80),
                  memberId: String(le.memberId).slice(0, 64),
                  monthKey: String(le.monthKey).slice(0, 7),
                  amount:
                    typeof le.amount === 'number' && Number.isFinite(le.amount) && le.amount >= 0
                      ? Math.round(le.amount * 100) / 100
                      : 0,
                  ...(typeof le.paidOn === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(le.paidOn)
                    ? {paidOn: le.paidOn}
                    : {}),
                }))
            : [],
          createdAt:
            typeof sv.createdAt === 'number' && Number.isFinite(sv.createdAt)
              ? sv.createdAt
              : Date.now(),
        }))
    : [];

  return {
    ...DEFAULT_APP_STATE,
    ...raw,
    mode: sanitizeShopMode(raw.mode),
    needs: Array.isArray(raw.needs) ? raw.needs : DEFAULT_APP_STATE.needs,
    order: raw.order && typeof raw.order === 'object' ? raw.order : {},
    checkedIds: Array.isArray(raw.checkedIds) ? raw.checkedIds : [],
    customItems: Array.isArray(raw.customItems) ? raw.customItems : [],
    savedLists: normalizedLists,
    activeListId:
      typeof raw.activeListId === 'string' &&
      normalizedLists.some((l) => l.id === raw.activeListId)
        ? raw.activeListId
        : normalizedLists[0].id,
    pantryItems: Array.isArray(raw.pantryItems)
      ? raw.pantryItems
      : DEFAULT_APP_STATE.pantryItems,
    watchedItems: Array.isArray(raw.watchedItems)
      ? raw.watchedItems
      : DEFAULT_APP_STATE.watchedItems,
    priceSnapshots: Array.isArray(raw.priceSnapshots)
      ? raw.priceSnapshots
      : [],
    spendingHistory: Array.isArray(raw.spendingHistory)
      ? raw.spendingHistory
      : [],
    language: isSupportedLanguage(raw.language) ? raw.language : 'en',
    ownedCards,
    promptedCards,
    costPerExtraStore,
    budgetConfig,
    budgetItemTiers,
    rejectedBudgetSwapIds,
    acceptedBudgetSwapSavings,
    receiptSlips,
    receiptConsent,
    stokvels,
  };
}

export function readAppStateSync(userSub: string | null = currentUserSub): PersistedAppState {
  if (typeof window === 'undefined') return DEFAULT_APP_STATE;
  try {
    const key = userSub ? `${LS_KEY}:g:${userSub}` : LS_KEY;
    const raw = window.localStorage.getItem(key);
    if (raw) {
      return normalizeAppState(JSON.parse(raw) as Partial<PersistedAppState>);
    }
  } catch {
    // ignore storage errors
  }
  return DEFAULT_APP_STATE;
}

export async function readAppState(): Promise<PersistedAppState> {
  try {
    const raw = localStorage.getItem(lsKey());
    if (raw) {
      return normalizeAppState(JSON.parse(raw) as Partial<PersistedAppState>);
    }
  } catch {
    // ignore storage errors
  }

  const db = await openDb();
  if (!db) return DEFAULT_APP_STATE;

  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_APP_STATE, 'readonly');
      const store = tx.objectStore(STORE_APP_STATE);
      const req = store.get(dbKey());
      req.onsuccess = () => {
        const res = req.result as Partial<PersistedAppState> | undefined;
        resolve(normalizeAppState(res));
      };
      req.onerror = () => resolve(DEFAULT_APP_STATE);
    } catch {
      resolve(DEFAULT_APP_STATE);
    }
  });
}

export async function writeAppState(state: PersistedAppState): Promise<void> {
  try {
    localStorage.setItem(lsKey(), JSON.stringify(state));
  } catch {
    // ignore quota errors
  }
  const db = await openDb();
  if (!db) return;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_APP_STATE, 'readwrite');
      const store = tx.objectStore(STORE_APP_STATE);
      store.put(state, dbKey());
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export async function clearDeviceAccountData(
  userSub?: string | null
): Promise<void> {
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.removeItem(LS_KEY);
      if (userSub) {
        window.localStorage.removeItem(`${LS_KEY}:g:${userSub}`);
      }
      window.localStorage.removeItem('gb_za_feedback_history_v1');
      window.localStorage.removeItem('gbza_hotlink_cache_v3');
      window.localStorage.removeItem('gbza_hotlink_cache_v5');
      window.localStorage.removeItem('gbza_hotlink_cache_v6');
      window.localStorage.removeItem('gbza_hotlink_cache_v7');
      window.localStorage.removeItem('gbza_hotlink_cache_v8');
      window.localStorage.removeItem('gb_za_large_text_v1');
      window.localStorage.removeItem('gb_za_barcode_notes_v1');
      window.sessionStorage.removeItem('gb_za_buddy_draft_v2');
      window.sessionStorage.removeItem('gb_za_buddy_input');
      window.sessionStorage.removeItem('gb_za_quick_query');
    } catch {
      // ignore storage errors
    }
  }
  const db = await openDb();
  if (!db) return;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_APP_STATE, 'readwrite');
      const store = tx.objectStore(STORE_APP_STATE);
      store.delete('primary');
      if (userSub) {
        store.delete(`primary:g:${userSub}`);
      }
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

function toBase64Url(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let binary = '';
  for (const b of bytes) binary += String.fromCharCode(b);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(encoded: string): string {
  const padded = encoded.replace(/-/g, '+').replace(/_/g, '/');
  const bin = atob(padded);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new TextDecoder().decode(bytes);
}

/** Compact portable sync code for transferring lists & pantry between phones on static hosts */
export function encodePortableSyncState(state: PersistedAppState): string {
  const minimal = {
    v: 1,
    t: Date.now(),
    b: state.budget,
    m: state.mode,
    n: state.needs,
    o: state.order,
    c: state.customItems,
    p: state.pantryItems,
    w: state.watchedItems,
    s: state.spendingHistory.slice(-24),
    f: state.familyCode,
  };
  return `GBZA1:${toBase64Url(JSON.stringify(minimal))}`;
}

export function decodePortableSyncState(
  input: string
): Partial<PersistedAppState> | null {
  try {
    let clean = input.trim();
    const syncIdx = clean.indexOf('GBZA1:');
    if (syncIdx !== -1) {
      clean = clean.slice(syncIdx);
    }
    if (!clean.startsWith('GBZA1:')) return null;
    const raw = JSON.parse(fromBase64Url(clean.slice(6))) as {
      t?: number;
      b?: number;
      m?: ShopMode;
      n?: SavedList['needs'];
      o?: SavedList['order'];
      c?: SavedList['customItems'];
      p?: PantryItem[];
      w?: WatchedItem[];
      s?: SpendLogEntry[];
      f?: string | null;
    };
    return {
      updatedAt: Number(raw.t) || Date.now(),
      budget: typeof raw.b === 'number' ? raw.b : 1000,
      mode: raw.m || 'mix',
      needs: Array.isArray(raw.n) ? raw.n : [],
      order: raw.o && typeof raw.o === 'object' ? raw.o : {},
      customItems: Array.isArray(raw.c) ? raw.c : [],
      pantryItems: Array.isArray(raw.p) ? raw.p : [],
      watchedItems: Array.isArray(raw.w) ? raw.w : [],
      spendingHistory: Array.isArray(raw.s) ? raw.s : [],
      familyCode: typeof raw.f === 'string' ? raw.f : null,
    };
  } catch {
    return null;
  }
}

export interface SharedListPayload {
  listName?: string;
  budget: number;
  mode: ShopMode;
  needs: ListNeed[];
  order: Record<string, number>;
  customItems: CustomListItem[];
  rawText?: string;
}

function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const chunk = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...chunk);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function base64UrlToBytes(encoded: string): Uint8Array {
  const padded =
    encoded.replace(/-/g, '+').replace(/_/g, '/') +
    '==='.slice((encoded.length + 3) % 4);
  const bin = atob(padded);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    bytes[i] = bin.charCodeAt(i);
  }
  return bytes;
}

async function compressTextToken(plainText: string): Promise<string> {
  const inputBytes = new TextEncoder().encode(plainText);
  if (typeof CompressionStream !== 'undefined') {
    try {
      const cs = new CompressionStream('deflate-raw');
      const writer = cs.writable.getWriter();
      await writer.write(inputBytes);
      await writer.close();
      const compressedBuffer = await new Response(cs.readable).arrayBuffer();
      return `z2_${bytesToBase64Url(new Uint8Array(compressedBuffer))}`;
    } catch {
      // Fallback to uncompressed token below
    }
  }
  return `z1_${bytesToBase64Url(inputBytes)}`;
}

async function decompressTextToken(token: string): Promise<string | null> {
  try {
    if (token.startsWith('z2_')) {
      if (typeof DecompressionStream === 'undefined') return null;
      const compressedBytes = base64UrlToBytes(token.slice(3));
      const ds = new DecompressionStream('deflate-raw');
      const writer = ds.writable.getWriter();
      const copy = new Uint8Array(compressedBytes.byteLength);
      copy.set(compressedBytes);
      await writer.write(copy);
      await writer.close();
      return await new Response(ds.readable).text();
    }
    if (token.startsWith('z1_')) {
      const bytes = base64UrlToBytes(token.slice(3));
      return new TextDecoder().decode(bytes);
    }
    return null;
  } catch {
    return null;
  }
}

export async function encodeCompressedListShareToken(
  payload: SharedListPayload
): Promise<string> {
  const compact = {
    v: 2,
    ...(payload.listName ? {ln: payload.listName.slice(0, 48)} : {}),
    b: Number.isFinite(payload.budget) ? Math.round(payload.budget) : 1000,
    m: sanitizeShopMode(payload.mode),
    n: payload.needs.map((item) => ({
      i: item.id,
      n: item.need,
      ...(item.raw && item.raw !== item.need ? {r: item.raw} : {}),
      q: item.qty,
      p: item.picks,
    })),
    o: payload.order,
    ...(payload.customItems.length > 0
      ? {
          c: payload.customItems.map((ci) => ({
            i: ci.id,
            n: ci.name,
            q: ci.qty,
            p: ci.estimatedPrice,
          })),
        }
      : {}),
    ...(payload.rawText ? {t: payload.rawText.slice(0, 1200)} : {}),
  };
  return compressTextToken(JSON.stringify(compact));
}

export async function buildCompressedListShareUrl(
  payload: SharedListPayload,
  baseOriginPath?: string
): Promise<string> {
  const token = await encodeCompressedListShareToken(payload);
  const base =
    baseOriginPath ||
    (typeof window !== 'undefined'
      ? `${window.location.origin}${window.location.pathname}`
      : 'https://www.grocerybuddyza.co.za/');
  return `${base}?view=buddy#list=${token}`;
}

export async function decodeCompressedListShareUrl(
  input: string
): Promise<SharedListPayload | null> {
  try {
    const trimmed = input.trim();
    if (!trimmed) return null;

    let token = trimmed;
    const hashMatch = trimmed.match(/[#&?]list=([A-Za-z0-9_-]+)/);
    if (hashMatch?.[1]) {
      token = hashMatch[1];
    } else if (trimmed.startsWith('#list=') || trimmed.startsWith('?list=')) {
      token = trimmed.slice(6).split('&')[0];
    }

    if (!token.startsWith('z2_') && !token.startsWith('z1_')) {
      return null;
    }

    const jsonText = await decompressTextToken(token);
    if (!jsonText) return null;

    const parsed = JSON.parse(jsonText) as {
      v?: number;
      ln?: string;
      b?: number;
      m?: ShopMode;
      n?: Array<{
        i?: string;
        n?: string;
        r?: string;
        q?: number;
        p?: ListNeed['picks'];
      }>;
      o?: Record<string, number>;
      c?: Array<{
        i?: string;
        n?: string;
        q?: number;
        p?: number;
      }>;
      t?: string;
    };

    const needs: ListNeed[] = Array.isArray(parsed.n)
      ? parsed.n
          .filter(
            (item) => item && typeof item.n === 'string' && item.n.trim().length > 0
          )
          .map((item, idx) => ({
            id: typeof item.i === 'string' && item.i ? item.i : `shared-need-${idx + 1}`,
            need: String(item.n).trim(),
            raw:
              typeof item.r === 'string' && item.r.trim()
                ? item.r.trim()
                : String(item.n).trim(),
            qty:
              typeof item.q === 'number' && Number.isFinite(item.q) && item.q > 0
                ? Math.round(item.q)
                : 1,
            picks: item.p && typeof item.p === 'object' ? item.p : {},
          }))
      : [];

    const order: Record<string, number> = {};
    if (parsed.o && typeof parsed.o === 'object') {
      for (const [k, v] of Object.entries(parsed.o)) {
        if (typeof v === 'number' && Number.isFinite(v) && v > 0) {
          order[k] = Math.round(v);
        }
      }
    }

    const customItems: CustomListItem[] = Array.isArray(parsed.c)
      ? parsed.c
          .filter((ci) => ci && typeof ci.n === 'string' && ci.n.trim().length > 0)
          .map((ci, idx) => ({
            id:
              typeof ci.i === 'string' && ci.i
                ? ci.i
                : `shared-custom-${Date.now()}-${idx}`,
            name: String(ci.n).trim(),
            qty:
              typeof ci.q === 'number' && Number.isFinite(ci.q) && ci.q > 0
                ? Math.round(ci.q)
                : 1,
            estimatedPrice:
              typeof ci.p === 'number' && Number.isFinite(ci.p) && ci.p >= 0
                ? ci.p
                : 0,
            checked: false,
          }))
      : [];

    return {
      listName:
        typeof parsed.ln === 'string' && parsed.ln.trim()
          ? parsed.ln.trim()
          : undefined,
      budget:
        typeof parsed.b === 'number' && Number.isFinite(parsed.b) && parsed.b > 0
          ? parsed.b
          : 1000,
      mode: sanitizeShopMode(parsed.m),
      needs,
      order,
      customItems,
      rawText:
        typeof parsed.t === 'string' && parsed.t.trim() ? parsed.t.trim() : undefined,
    };
  } catch {
    return null;
  }
}
