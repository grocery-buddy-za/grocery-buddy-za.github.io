import type {ShopKey} from '../types/grocery';

export type ShoppingTripMode = 'in_person' | 'delivery';

export interface StoreDeliveryRule {
  store: ShopKey;
  serviceName: string;
  /** Standard delivery fee in ZAR (user-editable estimate, never hardcoded as fact). */
  fee: number;
  /** Basket spend in ZAR required to waive the delivery fee, or null if no free-delivery threshold applies. */
  freeThreshold: number | null;
  /** Minimum order value in ZAR, or 0 if no minimum order applies. */
  minOrder: number;
  /** ISO calendar date (YYYY-MM-DD) when the user or app last checked this rule. */
  lastVerified: string;
}

export interface FuelPreferences {
  consumptionLPer100km: number;
  pricePerLitre: number;
}

export interface TrueCostSettings {
  mode: ShoppingTripMode;
  fuel: FuelPreferences;
  deliveryRules: Record<ShopKey, StoreDeliveryRule>;
}

export const DELIVERY_RULE_STALE_DAYS = 60;
export const DELIVERY_RULES_STORAGE_KEY = 'gb_za_delivery_rules_v1';
export const FUEL_SETTINGS_STORAGE_KEY = 'gb_za_fuel_settings_v1';
export const SHOPPING_TRIP_MODE_STORAGE_KEY = 'gb_za_shopping_trip_mode_v1';
const TRUE_COST_SETTINGS_EVENT = 'gb-true-cost-settings-changed';

export const DEFAULT_FUEL_PREFERENCES: FuelPreferences = {
  consumptionLPer100km: 8.5,
  pricePerLitre: 22.5,
};

/**
 * Editable baseline delivery rules for South African grocers.
 * Every entry carries a `lastVerified` date so users know when estimates were last checked
 * and can adjust them directly in Profile & Settings.
 */
export const DEFAULT_DELIVERY_RULES: Record<ShopKey, StoreDeliveryRule> = {
  checkers: {
    store: 'checkers',
    serviceName: 'Checkers Sixty60',
    fee: 35,
    freeThreshold: 500,
    minOrder: 0,
    lastVerified: '2026-12-01',
  },
  pnp: {
    store: 'pnp',
    serviceName: 'Pick n Pay asap!',
    fee: 35,
    freeThreshold: 400,
    minOrder: 0,
    lastVerified: '2026-12-01',
  },
  shoprite: {
    store: 'shoprite',
    serviceName: 'Shoprite Sixty60',
    fee: 35,
    freeThreshold: 500,
    minOrder: 0,
    lastVerified: '2026-12-01',
  },
  spar: {
    store: 'spar',
    serviceName: 'SPAR2U',
    fee: 35,
    freeThreshold: 450,
    minOrder: 0,
    lastVerified: '2026-12-01',
  },
  woolworths: {
    store: 'woolworths',
    serviceName: 'Woolies Dash',
    fee: 45,
    freeThreshold: 550,
    minOrder: 0,
    lastVerified: '2026-12-01',
  },
  makro: {
    store: 'makro',
    serviceName: 'Makro Delivery',
    fee: 70,
    freeThreshold: 500,
    minOrder: 200,
    lastVerified: '2026-12-01',
  },
  dischem: {
    store: 'dischem',
    serviceName: 'Dis-Chem DeliverD',
    fee: 45,
    freeThreshold: 600,
    minOrder: 0,
    lastVerified: '2026-12-01',
  },
  clicks: {
    store: 'clicks',
    serviceName: 'Clicks Delivery',
    fee: 45,
    freeThreshold: 500,
    minOrder: 0,
    lastVerified: '2026-12-01',
  },
  takealot: {
    store: 'takealot',
    serviceName: 'Takealot Delivery (excludes delivery)',
    fee: 0,
    freeThreshold: null,
    minOrder: 0,
    lastVerified: '2026-12-30',
  },
};

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

export function isValidIsoDate(value: unknown): value is string {
  if (typeof value !== 'string') return false;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value.trim())) return false;
  const parsed = Date.parse(`${value.trim()}T00:00:00Z`);
  return Number.isFinite(parsed);
}

export function getTodayIsoDate(referenceDate: Date = new Date()): string {
  return referenceDate.toISOString().slice(0, 10);
}

export function daysSinceVerified(
  lastVerified: string | undefined,
  referenceDate: Date = new Date()
): number {
  if (!isValidIsoDate(lastVerified)) return Infinity;
  const verifiedMs = Date.parse(`${lastVerified.trim()}T00:00:00Z`);
  const refIso = getTodayIsoDate(referenceDate);
  const refMs = Date.parse(`${refIso}T00:00:00Z`);
  if (!Number.isFinite(verifiedMs) || !Number.isFinite(refMs)) return Infinity;
  return Math.floor((refMs - verifiedMs) / (1000 * 60 * 60 * 24));
}

export function isDeliveryRuleStale(
  rule: Pick<StoreDeliveryRule, 'lastVerified'>,
  referenceDate: Date = new Date(),
  maxAgeDays: number = DELIVERY_RULE_STALE_DAYS
): boolean {
  return daysSinceVerified(rule.lastVerified, referenceDate) > maxAgeDays;
}

export function sanitizeStoreDeliveryRule(
  store: ShopKey,
  raw: Partial<StoreDeliveryRule> | null | undefined
): StoreDeliveryRule {
  const base = DEFAULT_DELIVERY_RULES[store];
  const parsedFee = Number(raw?.fee);
  const fee =
    Number.isFinite(parsedFee) && parsedFee >= 0 && parsedFee <= 1000
      ? round2(parsedFee)
      : base.fee;

  let freeThreshold: number | null = base.freeThreshold;
  if (raw && 'freeThreshold' in raw) {
    if (raw.freeThreshold === null || raw.freeThreshold === undefined) {
      freeThreshold = null;
    } else {
      const parsedThreshold = Number(raw.freeThreshold);
      if (Number.isFinite(parsedThreshold) && parsedThreshold > 0 && parsedThreshold <= 10000) {
        freeThreshold = round2(parsedThreshold);
      } else if (parsedThreshold === 0) {
        freeThreshold = null;
      }
    }
  }

  const parsedMinOrder = Number(raw?.minOrder);
  const minOrder =
    Number.isFinite(parsedMinOrder) && parsedMinOrder >= 0 && parsedMinOrder <= 5000
      ? round2(parsedMinOrder)
      : base.minOrder;

  const serviceName =
    typeof raw?.serviceName === 'string' && raw.serviceName.trim()
      ? raw.serviceName.trim().slice(0, 60)
      : base.serviceName;

  const lastVerified = isValidIsoDate(raw?.lastVerified)
    ? raw.lastVerified.trim()
    : base.lastVerified;

  return {
    store,
    serviceName,
    fee,
    freeThreshold,
    minOrder,
    lastVerified,
  };
}

export function sanitizeDeliveryRulesMap(
  raw: Partial<Record<ShopKey, Partial<StoreDeliveryRule>>> | null | undefined
): Record<ShopKey, StoreDeliveryRule> {
  const stores = Object.keys(DEFAULT_DELIVERY_RULES) as ShopKey[];
  const out = {} as Record<ShopKey, StoreDeliveryRule>;
  for (const store of stores) {
    out[store] = sanitizeStoreDeliveryRule(store, raw?.[store]);
  }
  return out;
}

export function sanitizeFuelPreferences(
  raw: Partial<FuelPreferences> | null | undefined
): FuelPreferences {
  const lPer100 = Number(raw?.consumptionLPer100km);
  const pricePerL = Number(raw?.pricePerLitre);
  return {
    consumptionLPer100km:
      Number.isFinite(lPer100) && lPer100 >= 0 && lPer100 <= 40
        ? round2(lPer100)
        : DEFAULT_FUEL_PREFERENCES.consumptionLPer100km,
    pricePerLitre:
      Number.isFinite(pricePerL) && pricePerL >= 0 && pricePerL <= 100
        ? round2(pricePerL)
        : DEFAULT_FUEL_PREFERENCES.pricePerLitre,
  };
}

function emitTrueCostSettingsChanged(): void {
  if (typeof window === 'undefined') return;
  try {
    window.dispatchEvent(new CustomEvent(TRUE_COST_SETTINGS_EVENT));
  } catch {
    // ignore event failures in restricted environments
  }
}

export function readDeliveryRules(): Record<ShopKey, StoreDeliveryRule> {
  if (typeof window === 'undefined') return sanitizeDeliveryRulesMap(DEFAULT_DELIVERY_RULES);
  try {
    const raw = window.localStorage.getItem(DELIVERY_RULES_STORAGE_KEY);
    if (!raw) return sanitizeDeliveryRulesMap(DEFAULT_DELIVERY_RULES);
    return sanitizeDeliveryRulesMap(
      JSON.parse(raw) as Partial<Record<ShopKey, Partial<StoreDeliveryRule>>>
    );
  } catch {
    return sanitizeDeliveryRulesMap(DEFAULT_DELIVERY_RULES);
  }
}

export function writeDeliveryRules(
  rules: Record<ShopKey, StoreDeliveryRule>
): Record<ShopKey, StoreDeliveryRule> {
  const clean = sanitizeDeliveryRulesMap(rules);
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(DELIVERY_RULES_STORAGE_KEY, JSON.stringify(clean));
    } catch {
      // ignore quota errors
    }
    emitTrueCostSettingsChanged();
  }
  return clean;
}

export function resetDeliveryRules(): Record<ShopKey, StoreDeliveryRule> {
  const fresh = sanitizeDeliveryRulesMap(DEFAULT_DELIVERY_RULES);
  return writeDeliveryRules(fresh);
}

export function readFuelPreferences(): FuelPreferences {
  if (typeof window === 'undefined') return DEFAULT_FUEL_PREFERENCES;
  try {
    const raw = window.localStorage.getItem(FUEL_SETTINGS_STORAGE_KEY);
    if (!raw) return DEFAULT_FUEL_PREFERENCES;
    return sanitizeFuelPreferences(JSON.parse(raw) as Partial<FuelPreferences>);
  } catch {
    return DEFAULT_FUEL_PREFERENCES;
  }
}

export function writeFuelPreferences(prefs: FuelPreferences): FuelPreferences {
  const clean = sanitizeFuelPreferences(prefs);
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(FUEL_SETTINGS_STORAGE_KEY, JSON.stringify(clean));
    } catch {
      // ignore quota errors
    }
    emitTrueCostSettingsChanged();
  }
  return clean;
}

export function readShoppingTripMode(): ShoppingTripMode {
  if (typeof window === 'undefined') return 'in_person';
  try {
    const raw = window.localStorage.getItem(SHOPPING_TRIP_MODE_STORAGE_KEY);
    return raw === 'delivery' ? 'delivery' : 'in_person';
  } catch {
    return 'in_person';
  }
}

export function writeShoppingTripMode(mode: ShoppingTripMode): ShoppingTripMode {
  const clean: ShoppingTripMode = mode === 'delivery' ? 'delivery' : 'in_person';
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(SHOPPING_TRIP_MODE_STORAGE_KEY, clean);
    } catch {
      // ignore quota errors
    }
    emitTrueCostSettingsChanged();
  }
  return clean;
}

export function subscribeTrueCostSettings(callback: () => void): () => void {
  if (typeof window === 'undefined') return () => {};
  const handleStorage = (e: StorageEvent) => {
    if (
      e.key === DELIVERY_RULES_STORAGE_KEY ||
      e.key === FUEL_SETTINGS_STORAGE_KEY ||
      e.key === SHOPPING_TRIP_MODE_STORAGE_KEY
    ) {
      callback();
    }
  };
  window.addEventListener(TRUE_COST_SETTINGS_EVENT, callback);
  window.addEventListener('storage', handleStorage);
  return () => {
    window.removeEventListener(TRUE_COST_SETTINGS_EVENT, callback);
    window.removeEventListener('storage', handleStorage);
  };
}
