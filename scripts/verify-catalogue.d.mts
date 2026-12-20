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

export interface CatalogueVerifyReport {
  today: string;
  masterUpdated: string;
  indexUpdated: string;
  expiryWarningDays: number;
  rows: CatalogueShopStatusRow[];
  errors: string[];
  warnings: string[];
  ok: boolean;
}

export interface CatalogueVerifyOptions {
  today?: string;
  expiryWarningDays?: number;
}

export interface CatalogueVerifyFileOptions extends CatalogueVerifyOptions {
  masterPath?: string;
  indexPath?: string;
}

export interface CatalogueVerifyExitOptions {
  strict?: boolean;
  warnOnly?: boolean;
}

export const EXPIRY_WARNING_DAYS: number;

export function getJhbTodayIso(now?: Date): string;
export function computeDaysLeft(validUntil: string, todayIso?: string): number | null;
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
export function verifyCatalogueFiles(options?: CatalogueVerifyFileOptions): CatalogueVerifyReport;
