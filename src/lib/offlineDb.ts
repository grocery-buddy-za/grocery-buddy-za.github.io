import type {
  MealPlanResult,
  PantryItem,
  RawCataloguePayload,
  SavedList,
  ShopMode,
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
};

export const SEED_CATALOGUE: RawCataloguePayload = {
  updated: '2026-11-24',
  shops: {
    checkers: {
      validFrom: '2026-11-20',
      validUntil: '2026-11-30',
      items: [
        {name: 'Albany White Bread 700g', price: 18.99},
        {name: 'Parmalat Everfresh Long Life Milk 6 x 1L', price: 99.99},
        {name: 'Lancewood Cheddar Cheese 800g', price: 99.99},
        {name: 'Coca-Cola Original Taste 2L (Buy 2)', price: 44.0},
        {name: 'Twinsaver 2-Ply Toilet Rolls 24-Pack', price: 149.99},
      ],
    },
    pnp: {
      validFrom: '2026-11-20',
      validUntil: '2026-11-30',
      items: [
        {name: 'Sasko Brown Bread 700g', price: 16.99},
        {name: 'PnP Fresh Full Cream Milk 2L', price: 32.99},
        {name: 'PnP Large Eggs 18s', price: 54.99},
        {name: 'PnP Chicken Drumsticks & Thighs per kg', price: 59.99},
        {name: 'Rama Original Fat Spread 500g', price: 29.99},
      ],
    },
    shoprite: {
      validFrom: '2026-11-20',
      validUntil: '2026-11-30',
      items: [
        {name: 'Blue Ribbon White Bread 700g', price: 17.99},
        {name: 'Ace Super Maize Meal 5kg', price: 69.99},
        {name: 'Koo Baked Beans in Tomato Sauce 410g', price: 16.99},
        {name: 'Tastic Long Grain Parboiled Rice 2kg', price: 34.99},
        {name: 'Sunlight Dishwashing Liquid 750ml', price: 29.99},
      ],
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
      req.onsuccess = () => resolve((req.result as CachedCatalogueRecord) || null);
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

export async function readAppState(): Promise<PersistedAppState> {
  try {
    const raw = localStorage.getItem(lsKey());
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<PersistedAppState>;
      return {...DEFAULT_APP_STATE, ...parsed};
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
        resolve(res ? {...DEFAULT_APP_STATE, ...res} : DEFAULT_APP_STATE);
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
