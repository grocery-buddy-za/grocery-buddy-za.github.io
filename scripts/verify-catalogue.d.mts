export interface CatalogueShopStatusRow {
  shop: string;
  items: number;
  masterItems: number | null;
  indexItems: number | null;
  validFrom: string;
  validUntil: string;
  daysLeft: number | null;
  status: 'ok' | 'warning' | 'error';
}

export interface CatalogueFlaggedItem {
  index: number;
  name: string;
  rawPrice: unknown;
  priceDisplay: string;
  blocking: boolean;
  severity: number;
  flags: string[];
  details: string[];
}

export interface CatalogueShopQualityCounts {
  badPrice: number;
  badDate: number;
  multiBuyAsSingle: number;
  unlabelledMemberPrice: number;
  priceSwing: number;
  missingSize: number;
  duplicateWithDiffPrices: number;
}

export interface CatalogueShopQuality {
  shop: string;
  items: number;
  previousCount: number | null;
  countChangePct: number | null;
  dateSpanDays: number | null;
  emptyShop: boolean;
  countDropped: boolean;
  shopDateIssue: string | null;
  counts: CatalogueShopQualityCounts;
  worstItems: CatalogueFlaggedItem[];
}

export interface CatalogueVerifyReport {
  today: string;
  masterUpdated: string;
  indexUpdated: string;
  expiryWarningDays: number;
  maxSpecialSpanDays: number;
  rows: CatalogueShopStatusRow[];
  quality: Record<string, CatalogueShopQuality>;
  blockingErrors: string[];
  errors: string[];
  warnings: string[];
  ok: boolean;
  deployAllowed: boolean;
}

export interface CatalogueVerifyOptions {
  today?: string;
  expiryWarningDays?: number;
  maxSpecialSpanDays?: number;
  priceSwingThreshold?: number;
  countDropThreshold?: number;
  worstItemsLimit?: number;
  includeQuality?: boolean;
  previousMaster?: {updated?: string; shops?: Record<string, {items?: unknown[]}>};
  previousIndex?: {updated?: string; shops?: Record<string, {itemCount?: number}>};
  previousCounts?: Record<string, number>;
  previousPrices?: Record<string, Record<string, number | {price: number; date?: string}> | Map<string, {price: number; date?: string}>>;
  priceHistoryStates?: Record<string, {days: string[]; series: Record<string, number[]>}>;
}

export interface CatalogueVerifyFileOptions extends CatalogueVerifyOptions {
  masterPath?: string;
  indexPath?: string;
  previousMasterPath?: string;
  previousIndexPath?: string;
  previousCountsPath?: string;
  historyStateDir?: string;
}

export interface CatalogueVerifyExitOptions {
  strict?: boolean;
  warnOnly?: boolean;
  gate?: boolean;
}

export const EXPIRY_WARNING_DAYS: number;
export const MAX_SPECIAL_SPAN_DAYS: number;
export const INTENTIONAL_LONG_PROMO_DATES: Record<string, string[]>;
export const PRICE_SWING_THRESHOLD: number;
export const COUNT_DROP_THRESHOLD: number;
export const WORST_ITEMS_PER_SHOP: number;
export const DEFAULT_REPORT_PATH: string;
export const DEFAULT_HISTORY_STATE_DIR: string;
export const DEFAULT_COUNTS_BASELINE_PATH: string;

export function getJhbTodayIso(now?: Date): string;
export function computeDaysLeft(validUntil: string, todayIso?: string): number | null;
export function isIntentionalLongPromoDate(shop: string, validUntil: string): boolean;
export function normalizeHistoryName(name: string): string;
export function historyKey(name: string): string;
export function analyzeShopQuality(
  shop: string,
  shopData: {validFrom?: string; validUntil?: string; items?: unknown[]},
  options?: CatalogueVerifyOptions & {masterUpdated?: string}
): CatalogueShopQuality;
export function verifyCatalogueData(
  master: {updated?: string; shops?: Record<string, {validFrom?: string; validUntil?: string; items?: unknown[]}>},
  index: {updated?: string; shops?: Record<string, {validFrom?: string; validUntil?: string; itemCount?: number}>},
  options?: CatalogueVerifyOptions
): CatalogueVerifyReport;
export function getVerifyExitCode(
  report: CatalogueVerifyReport,
  options?: CatalogueVerifyExitOptions
): number;
export function formatCatalogueReport(report: CatalogueVerifyReport): string;
export function generateCatalogueMarkdownReport(report: CatalogueVerifyReport): string;
export function saveCountsBaseline(
  report: CatalogueVerifyReport,
  baselinePath?: string
): {updated: string; counts: Record<string, number>; previousCounts?: Record<string, number>};
export function verifyCatalogueFiles(options?: CatalogueVerifyFileOptions): CatalogueVerifyReport;
