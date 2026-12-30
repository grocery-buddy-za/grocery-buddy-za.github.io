import {Check, Scale} from 'lucide-react';
import {formatZar, getShopInfo} from '../lib/format';
import {
  formatCheapestQualifier,
  getSingleStoreMessage,
} from '../lib/honestComparison';
import {t, tFormat} from '../lib/i18n';
import type {StoreComparisonResult} from '../lib/saShopper';
import {isItemOnSpecial} from '../lib/saShopper';
import type {
  CatalogueMeta,
  IndexedProduct,
  LanguageCode,
  ShopKey,
  ShopMeta,
} from '../types/grocery';
import {ShopLogo} from './ShopLogo';
import {TrustLine} from './TrustLine';

interface ProductComparisonTableProps {
  comparison: StoreComparisonResult;
  allShopMetas?: Partial<Record<ShopKey, ShopMeta>>;
  catalogueUpdated?: string;
  language?: LanguageCode;
  onJumpToProduct: (productId: string) => void;
  onReportIssue?: (product: IndexedProduct) => void;
}

export function ProductComparisonTable({
  comparison,
  allShopMetas,
  catalogueUpdated,
  language = 'en',
  onJumpToProduct,
  onReportIssue,
}: ProductComparisonTableProps) {
  if (comparison.rows.length === 0) return null;

  const syntheticMeta: CatalogueMeta | null = allShopMetas
    ? {
        updated: '',
        lastSyncedAt: 0,
        source: 'cache',
        shops: allShopMetas as Record<ShopKey, ShopMeta>,
      }
    : null;

  if (comparison.rows.length === 1) {
    const onlyRow = comparison.rows[0];
    return (
      <section
        aria-labelledby="store-compare-table-heading"
        className="mt-5 rounded-2xl border border-[var(--gb-border)] bg-[var(--gb-surface-alt)] px-4 py-3 text-sm text-[var(--gb-text)]"
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Scale className="h-4 w-4 text-[var(--gb-savings)] shrink-0" aria-hidden="true" />
            <h3 id="store-compare-table-heading" className="font-bold">
              {getSingleStoreMessage(onlyRow.store)}
            </h3>
          </div>
          {onReportIssue && (
            <button
              type="button"
              onClick={() => onReportIssue(onlyRow.product)}
              className="min-h-[44px] px-2 text-xs font-semibold text-[var(--gb-text-muted)] hover:text-[var(--gb-text)] underline underline-offset-2"
            >
              {t(language, 'compare_report_wrong_price')}
            </button>
          )}
        </div>
      </section>
    );
  }

  const cheapestRow = comparison.rows.find((r) => r.isCheapest);
  const cheapestQualifier = cheapestRow
    ? formatCheapestQualifier(cheapestRow.product, syntheticMeta)
    : null;

  return (
    <section
      aria-labelledby="store-compare-table-heading"
      className="mt-5 pt-1 space-y-2.5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Scale
            className="h-4 w-4 text-[var(--gb-savings)] shrink-0"
            aria-hidden="true"
          />
          <h3
            id="store-compare-table-heading"
            className="text-sm font-bold text-[var(--gb-text)]"
          >
            Compare across stores
          </h3>
        </div>
        {comparison.maxSavingRand > 0 ? (
          <span className="inline-flex items-center gap-1 rounded-lg bg-[var(--gb-savings-bg)] px-2.5 py-1 text-xs font-bold text-[var(--gb-savings-on-soft)] tabular-nums">
            <Check className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>
              {t(language, 'home_cheapest_label')}{' '}
              {t(language, 'compare_cheapest_qualifier')} ·{' '}
              {comparison.cheapestStoreLabel} ({formatZar(comparison.maxSavingRand)} less)
            </span>
          </span>
        ) : (
          <span className="inline-flex items-center rounded-lg bg-[var(--gb-surface-alt)] px-2.5 py-1 text-xs font-semibold text-[var(--gb-text-secondary)]">
            Same price at {comparison.rows.length} stores
          </span>
        )}
      </div>

      <TrustLine
        language={language}
        catalogueUpdated={catalogueUpdated}
        shopMetas={allShopMetas}
      />
      {cheapestQualifier?.validToLabel && (
        <p className="text-xs text-[var(--gb-text-muted)]">
          {cheapestQualifier.validToLabel}
        </p>
      )}

      <div className="overflow-x-auto rounded-xl border border-[var(--gb-border)]">
        <table className="w-full min-w-[440px] border-collapse text-left text-xs tabular-nums">
          <thead>
            <tr className="border-b border-[var(--gb-border)] bg-[var(--gb-surface-alt)] text-[var(--gb-text-secondary)]">
              <th scope="col" className="px-3 py-2.5 font-semibold">
                Store
              </th>
              <th scope="col" className="px-2.5 py-2.5 text-right font-semibold">
                {t(language, 'product_shelf_price')}
              </th>
              <th scope="col" className="px-2.5 py-2.5 text-right font-semibold">
                Card / Now
              </th>
              <th scope="col" className="px-2.5 py-2.5 text-right font-semibold">
                Unit
              </th>
              <th scope="col" className="px-3 py-2.5 text-right font-semibold">
                vs Best
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--gb-border)]">
            {comparison.rows.map((row) => (
              <tr
                key={row.product.id}
                className={
                  row.isCheapest
                    ? 'bg-[var(--gb-savings-bg)]'
                    : 'bg-[var(--gb-surface)]'
                }
              >
                <td className="px-3 py-2 align-middle">
                  {row.isCurrent ? (
                    <div className="min-h-[44px] flex flex-col justify-center">
                      <div className="flex items-center gap-1.5">
                        <ShopLogo store={row.store} size="sm" />
                        <span className="text-xs font-semibold text-[var(--gb-text-muted)]">
                          (viewing)
                        </span>
                      </div>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => onJumpToProduct(row.product.id)}
                      className="min-h-[44px] w-full flex flex-col items-start justify-center rounded-lg px-1 -mx-1 text-left hover:bg-[var(--gb-surface-alt)] transition-colors cursor-pointer"
                    >
                      <div className="flex items-center gap-1.5">
                        <ShopLogo store={row.store} size="sm" />
                        {row.exactBarcodeMatch && (
                          <span className="rounded bg-[var(--gb-surface-alt)] px-1.5 py-0.5 text-xs font-semibold text-[var(--gb-text-secondary)]">
                            EAN
                          </span>
                        )}
                      </div>
                      <span className="mt-0.5 max-w-[160px] truncate text-xs text-[var(--gb-text-secondary)]">
                        {row.product.name}
                      </span>
                      {getShopInfo(row.store).onlineOnly && (
                        <span className="text-xs text-[var(--gb-text-muted)]">
                          Online only · excludes delivery
                        </span>
                      )}
                    </button>
                  )}
                </td>
                <td className="px-2.5 py-2 text-right text-[var(--gb-text-secondary)] whitespace-nowrap">
                  {row.hasCardDiscount ? (
                    <span className="line-through opacity-75">
                      {formatZar(row.normalPrice)}
                    </span>
                  ) : (
                    formatZar(row.normalPrice)
                  )}
                </td>
                <td className="px-2.5 py-2 text-right whitespace-nowrap">
                  <span
                    className={`font-bold ${
                      row.isCheapest
                        ? 'text-[var(--gb-savings)]'
                        : 'text-[var(--gb-text)]'
                    }`}
                  >
                    {formatZar(row.effectivePrice)}
                  </span>
                  {row.hasCardDiscount && row.loyaltyName && (
                    <div className="text-xs font-medium text-[var(--gb-info)]">
                      {row.loyaltyName}
                    </div>
                  )}
                  {!row.hasCardDiscount && !isItemOnSpecial(row.product) && (
                    <div className="text-xs font-medium text-[var(--gb-text-muted)]">
                      Regular price
                    </div>
                  )}
                </td>
                <td className="px-2.5 py-2 text-right text-[var(--gb-text-secondary)] whitespace-nowrap">
                  {row.unitDisplay || '—'}
                </td>
                <td className="px-3 py-2 text-right whitespace-nowrap">
                  <div className="flex flex-col items-end gap-1">
                    {row.isCheapest ? (
                      <span className="inline-flex items-center gap-1 rounded-md bg-[var(--gb-savings)] px-2 py-0.5 text-xs font-bold text-white">
                        <Check className="h-3 w-3" aria-hidden="true" />
                        <span>{t(language, 'home_cheapest_label')}</span>
                      </span>
                    ) : (
                      <span className="font-semibold text-[var(--gb-text-secondary)]">
                        +{formatZar(row.diffRand)}
                        {row.diffPct > 0 ? ` (+${row.diffPct}%)` : ''}
                      </span>
                    )}
                    {onReportIssue && (
                      <button
                        type="button"
                        onClick={() => onReportIssue(row.product)}
                        className="text-xs font-medium text-[var(--gb-text-muted)] hover:text-[var(--gb-text)] underline underline-offset-2 cursor-pointer"
                      >
                        {tFormat(language, 'compare_report_wrong_price', {})}
                      </button>
                    )}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-xs text-[var(--gb-text-muted)]">
        Closest matching size per store. Tap another store to inspect that listing.
      </p>
    </section>
  );
}
