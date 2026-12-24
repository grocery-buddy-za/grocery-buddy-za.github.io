import {
  ArrowLeft,
  Download,
  FileSpreadsheet,
  Info,
  Share2,
  ShieldAlert,
  TrendingUp,
} from 'lucide-react';
import {useEffect, useMemo, useState} from 'react';
import {useJhbTodayIso} from '../../hooks/useJhbTodayIso';
import {
  BASKET_INDEX_SHOPS,
  type BasketIndexArchive,
  type BasketIndexTier,
  filterExpiredBasketIndexSnapshot,
} from '../../lib/basketIndex';
import {
  downloadBasketChartPng,
  downloadBasketIndexCsv,
  shareBasketIndexCard,
} from '../../lib/basketIndexShare';
import {ENDED_ITEM_NOTICE, EXPIRED_SHOP_NOTICE} from '../../lib/format';
import {t, tFormat} from '../../lib/i18n';
import type {LanguageCode} from '../../types/grocery';
import {BasketIndexBarChart, BasketIndexTrendChart} from './BasketIndexChart';

interface BasketIndexPageProps {
  language: LanguageCode;
}

export function BasketIndexPage({language}: BasketIndexPageProps) {
  const [archive, setArchive] = useState<BasketIndexArchive | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [tier, setTier] = useState<BasketIndexTier>('branded');
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    fetch('/index/basket-index.json', {cache: 'no-cache'})
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.json() as Promise<BasketIndexArchive>;
      })
      .then((data) => {
        if (!active) return;
        setArchive(data);
        setLoading(false);
      })
      .catch(() => {
        if (!active) return;
        setError(t(language, 'bi_load_error'));
        setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [language]);

  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(null), 3500);
    return () => window.clearTimeout(timer);
  }, [notice]);

  const todayIso = useJhbTodayIso();
  const rawLatest = archive?.snapshots?.[archive.snapshots.length - 1] ?? null;
  const latest = useMemo(
    () =>
      rawLatest
        ? filterExpiredBasketIndexSnapshot(rawLatest, todayIso)
        : null,
    [rawLatest, todayIso]
  );
  const tierData = latest?.tiers[tier] ?? null;

  const handleShare = async () => {
    if (!latest) return;
    const result = await shareBasketIndexCard(latest, tier);
    if (result.message) setNotice(result.message);
  };

  const handleCsv = () => {
    if (!latest) return;
    downloadBasketIndexCsv(latest, tier);
    setNotice('CSV downloaded');
  };

  const handlePng = async () => {
    if (!latest) return;
    const ok = await downloadBasketChartPng(latest, tier);
    setNotice(ok ? 'Chart PNG downloaded' : 'Could not export chart PNG');
  };

  return (
    <div className="min-h-screen bg-[var(--gb-canvas)] text-[var(--gb-text)]">
      <header className="sticky top-0 z-20 border-b border-[var(--gb-border)] bg-[var(--gb-surface)]/95 backdrop-blur">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-3 px-4 py-3">
          <a
            href="/"
            data-testid="bi-back-home"
            className="inline-flex min-h-[44px] shrink-0 whitespace-nowrap items-center gap-2 rounded-xl border border-[var(--gb-border)] bg-[var(--gb-surface)] px-3.5 text-sm font-semibold text-[var(--gb-text)] hover:bg-[var(--gb-surface-alt)] transition-colors"
          >
            <ArrowLeft className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{t(language, 'bi_back_home')}</span>
          </a>
          <span className="inline-flex min-w-0 items-center gap-1.5 rounded-lg border border-[var(--gb-warning)]/40 bg-[var(--gb-warning-bg)] px-2.5 py-1.5 text-xs font-semibold text-[var(--gb-warning)]">
            <ShieldAlert className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span className="truncate">{t(language, 'bi_disclaimer_badge')}</span>
          </span>
        </div>
      </header>

      <main className="mx-auto max-w-5xl space-y-6 px-4 py-6 pb-16">
        {/* Title & honest framing */}
        <section className="rounded-2xl border border-[var(--gb-border)] bg-[var(--gb-surface)] p-5 sm:p-6 space-y-4">
          <div className="space-y-1.5">
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[var(--gb-text)]">
              {t(language, 'bi_page_title')}
            </h1>
            <p className="text-sm text-[var(--gb-text-secondary)] max-w-3xl">
              {t(language, 'bi_disclaimer_body')}
            </p>
            {archive && (
              <p className="text-xs font-medium text-[var(--gb-text-muted)]">
                {tFormat(language, 'bi_meth_updated', {date: archive.lastUpdated})}
              </p>
            )}
          </div>

          {/* Tier toggle */}
          <div
            role="tablist"
            aria-label="Basket tier"
            className="inline-flex rounded-xl border border-[var(--gb-border)] bg-[var(--gb-surface-alt)] p-1"
          >
            <button
              type="button"
              role="tab"
              aria-selected={tier === 'branded'}
              data-testid="bi-tier-branded"
              onClick={() => setTier('branded')}
              className={`min-h-[44px] rounded-lg px-4 text-sm font-semibold transition-colors cursor-pointer ${
                tier === 'branded'
                  ? 'bg-[var(--gb-brand)] text-[var(--gb-on-brand)] shadow-sm'
                  : 'text-[var(--gb-text-secondary)] hover:text-[var(--gb-text)]'
              }`}
            >
              {t(language, 'bi_tier_branded')}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tier === 'storeBrand'}
              data-testid="bi-tier-store-brand"
              onClick={() => setTier('storeBrand')}
              className={`min-h-[44px] rounded-lg px-4 text-sm font-semibold transition-colors cursor-pointer ${
                tier === 'storeBrand'
                  ? 'bg-[var(--gb-brand)] text-[var(--gb-on-brand)] shadow-sm'
                  : 'text-[var(--gb-text-secondary)] hover:text-[var(--gb-text)]'
              }`}
            >
              {t(language, 'bi_tier_store_brand')}
            </button>
          </div>

          {/* Export / Share actions */}
          <div className="flex flex-wrap gap-2.5">
            <button
              type="button"
              onClick={() => void handleShare()}
              disabled={!latest}
              data-testid="bi-share-btn"
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[var(--gb-brand)] px-4 text-sm font-semibold text-[var(--gb-on-brand)] hover:bg-[var(--gb-brand-hover)] disabled:opacity-50 cursor-pointer transition-colors"
            >
              <Share2 className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{t(language, 'bi_share_card')}</span>
            </button>
            <button
              type="button"
              onClick={handleCsv}
              disabled={!latest}
              data-testid="bi-csv-btn"
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-[var(--gb-border)] bg-[var(--gb-surface)] px-4 text-sm font-semibold text-[var(--gb-text)] hover:bg-[var(--gb-surface-alt)] disabled:opacity-50 cursor-pointer transition-colors"
            >
              <FileSpreadsheet className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{t(language, 'bi_download_csv')}</span>
            </button>
            <button
              type="button"
              onClick={() => void handlePng()}
              disabled={!latest}
              data-testid="bi-png-btn"
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-[var(--gb-border)] bg-[var(--gb-surface)] px-4 text-sm font-semibold text-[var(--gb-text)] hover:bg-[var(--gb-surface-alt)] disabled:opacity-50 cursor-pointer transition-colors"
            >
              <Download className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{t(language, 'bi_download_png')}</span>
            </button>
          </div>

          {notice && (
            <p
              role="status"
              className="text-xs font-semibold text-[var(--gb-brand-on-soft)] bg-[var(--gb-brand-soft)] rounded-lg px-3 py-2 inline-block"
            >
              {notice}
            </p>
          )}
        </section>

        {loading && (
          <div className="rounded-2xl border border-[var(--gb-border)] bg-[var(--gb-surface)] p-8 text-center text-sm text-[var(--gb-text-muted)]">
            {t(language, 'bi_loading')}
          </div>
        )}

        {error && (
          <div className="rounded-2xl border border-[var(--gb-warning)]/40 bg-[var(--gb-warning-bg)] p-6 text-sm font-medium text-[var(--gb-warning)]">
            {error}
          </div>
        )}

        {!loading && !error && archive && latest && tierData && (
          <>
            {/* Summary banner */}
            {tierData.cheapestCompleteShop ? (
              <section className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="rounded-2xl border border-[var(--gb-savings)]/30 bg-[var(--gb-savings-bg)] p-5">
                  <p className="text-xs font-semibold uppercase tracking-wide text-[var(--gb-savings)]">
                    {t(language, 'bi_cheapest_label')}
                  </p>
                  <p className="mt-1 text-2xl font-extrabold text-[var(--gb-text)] tabular-nums">
                    {tierData.cheapestCompleteShop.label} — R
                    {tierData.cheapestCompleteShop.total.toFixed(2)}
                  </p>
                </div>
                {tierData.dearestCompleteShop && tierData.gapRand !== null && (
                  <div className="rounded-2xl border border-[var(--gb-border)] bg-[var(--gb-surface)] p-5">
                    <p className="text-xs font-semibold uppercase tracking-wide text-[var(--gb-text-muted)]">
                      {t(language, 'bi_gap_label')}
                    </p>
                    <p className="mt-1 text-2xl font-extrabold text-[var(--gb-text)] tabular-nums">
                      R{tierData.gapRand.toFixed(2)}
                    </p>
                    <p className="mt-0.5 text-xs text-[var(--gb-text-secondary)]">
                      vs {tierData.dearestCompleteShop.label} (R
                      {tierData.dearestCompleteShop.total.toFixed(2)})
                    </p>
                  </div>
                )}
              </section>
            ) : (
              <section
                data-testid="bi-incomplete-banner"
                className="rounded-2xl border border-[var(--gb-warning)]/40 bg-[var(--gb-warning-bg)] p-4 text-sm text-[var(--gb-text)]"
              >
                <p className="font-semibold text-[var(--gb-warning)]">
                  {t(language, 'bi_incomplete_banner')}
                </p>
              </section>
            )}

            {/* Bar chart */}
            <section className="rounded-2xl border border-[var(--gb-border)] bg-[var(--gb-surface)] p-5 sm:p-6 space-y-4">
              <h2 className="text-lg font-bold text-[var(--gb-text)]">
                {t(language, 'bi_chart_title')}
              </h2>
              <BasketIndexBarChart language={language} snapshot={latest} tier={tier} />
            </section>

            {/* Weekly trend (gated >= 4 real weeks) */}
            <section className="rounded-2xl border border-[var(--gb-border)] bg-[var(--gb-surface)] p-5 sm:p-6 space-y-3">
              <div className="flex items-center gap-2">
                <TrendingUp className="h-5 w-5 text-[var(--gb-brand)]" aria-hidden="true" />
                <h2 className="text-lg font-bold text-[var(--gb-text)]">
                  {t(language, 'bi_trends_title')}
                </h2>
              </div>
              <BasketIndexTrendChart language={language} archive={archive} tier={tier} />
            </section>

            {/* Full item-by-item table */}
            <section className="rounded-2xl border border-[var(--gb-border)] bg-[var(--gb-surface)] p-5 sm:p-6 space-y-4">
              <h2 className="text-lg font-bold text-[var(--gb-text)]">
                {t(language, 'bi_table_title')}
              </h2>
              <div className="w-full overflow-x-auto rounded-xl border border-[var(--gb-border)]">
                <table className="w-full min-w-[760px] border-collapse text-left text-xs sm:text-sm">
                  <thead className="bg-[var(--gb-surface-alt)] text-[var(--gb-text-secondary)]">
                    <tr>
                      <th className="sticky left-0 z-10 bg-[var(--gb-surface-alt)] px-3 py-2.5 font-semibold border-b border-[var(--gb-border)]">
                        {t(language, 'bi_col_item')}
                      </th>
                      <th className="px-3 py-2.5 font-semibold border-b border-[var(--gb-border)] whitespace-nowrap">
                        {t(language, 'bi_col_spec')}
                      </th>
                      {BASKET_INDEX_SHOPS.map((store) => (
                        <th
                          key={store}
                          className="px-3 py-2.5 font-semibold border-b border-[var(--gb-border)] whitespace-nowrap"
                        >
                          {tierData.shops[store]?.label || store}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {archive.items.map((item, idx) => (
                      <tr
                        key={item.id}
                        className={
                          idx % 2 === 0
                            ? 'bg-[var(--gb-surface)]'
                            : 'bg-[var(--gb-surface-alt)]/40'
                        }
                      >
                        <td className="sticky left-0 z-10 bg-inherit px-3 py-2 font-medium text-[var(--gb-text)] border-b border-[var(--gb-border)]/60 whitespace-nowrap">
                          {item.label}
                        </td>
                        <td className="px-3 py-2 text-[var(--gb-text-secondary)] border-b border-[var(--gb-border)]/60 whitespace-nowrap">
                          {item.specText}
                        </td>
                        {BASKET_INDEX_SHOPS.map((store) => {
                          const entry = tierData.shops[store]?.items[idx];
                          if (!entry || entry.missing || entry.effectivePrice === null) {
                            return (
                              <td
                                key={store}
                                className={`px-3 py-2 border-b border-[var(--gb-border)]/60 whitespace-nowrap ${
                                  entry?.expired
                                    ? 'text-[var(--gb-warning)] font-medium text-xs'
                                    : 'text-[var(--gb-text-muted)]'
                                }`}
                                title={entry?.expired ? ENDED_ITEM_NOTICE : t(language, 'bi_missing')}
                              >
                                {entry?.expired ? ENDED_ITEM_NOTICE : '—'}
                              </td>
                            );
                          }
                          return (
                            <td
                              key={store}
                              className="px-3 py-2 font-medium text-[var(--gb-text)] tabular-nums border-b border-[var(--gb-border)]/60 whitespace-nowrap"
                              title={entry.productName || undefined}
                            >
                              R{entry.effectivePrice.toFixed(2)}
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </tbody>
                  <tfoot className="bg-[var(--gb-surface-alt)] font-bold">
                    <tr>
                      <td
                        colSpan={2}
                        className="sticky left-0 z-10 bg-[var(--gb-surface-alt)] px-3 py-3 text-[var(--gb-text)]"
                      >
                        {t(language, 'bi_total_row')}
                      </td>
                      {BASKET_INDEX_SHOPS.map((store) => {
                        const s = tierData.shops[store];
                        return (
                          <td
                            key={store}
                            className={`px-3 py-3 tabular-nums whitespace-nowrap ${
                              s?.complete
                                ? 'text-[var(--gb-text)]'
                                : 'text-[var(--gb-text-muted)] font-medium text-xs'
                            }`}
                          >
                            {s?.complete && s.basketTotal !== null
                              ? `R${s.basketTotal.toFixed(2)}`
                              : (s?.coveredCount ?? 0) === 0
                                ? EXPIRED_SHOP_NOTICE
                                : tFormat(language, 'bi_incomplete_status', {
                                    covered: s?.coveredCount ?? 0,
                                    total: s?.totalItems ?? archive.itemCount,
                                  })}
                          </td>
                        );
                      })}
                    </tr>
                  </tfoot>
                </table>
              </div>
            </section>

            {/* Methodology & honest disclosures */}
            <section
              data-testid="bi-methodology"
              className="rounded-2xl border border-[var(--gb-border)] bg-[var(--gb-surface)] p-5 sm:p-6 space-y-3"
            >
              <div className="flex items-center gap-2">
                <Info className="h-5 w-5 text-[var(--gb-brand)]" aria-hidden="true" />
                <h2 className="text-lg font-bold text-[var(--gb-text)]">
                  {t(language, 'bi_methodology_title')}
                </h2>
              </div>
              <ul className="space-y-2 text-sm text-[var(--gb-text-secondary)] list-disc pl-5">
                <li>{t(language, 'bi_meth_basket')}</li>
                <li>{t(language, 'bi_meth_matching')}</li>
                <li>{t(language, 'bi_meth_source')}</li>
                <li>{tFormat(language, 'bi_meth_updated', {date: archive.lastUpdated})}</li>
                <li className="font-medium text-[var(--gb-text)]">
                  {t(language, 'bi_meth_spar')}
                </li>
                <li className="font-medium text-[var(--gb-text)]">
                  {t(language, 'bi_meth_not_official')}
                </li>
                <li>
                  {tFormat(language, 'bi_meth_contact', {email: archive.contactEmail}).replace(
                    archive.contactEmail,
                    ''
                  )}
                  <a
                    href={`mailto:${archive.contactEmail}`}
                    className="font-semibold text-[var(--gb-brand-on-soft)] underline hover:opacity-80"
                  >
                    {archive.contactEmail}
                  </a>
                </li>
              </ul>
            </section>
          </>
        )}
      </main>
    </div>
  );
}
