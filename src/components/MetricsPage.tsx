import {ArrowLeft, BarChart3, RefreshCw} from 'lucide-react';
import {useCallback, useEffect, useState} from 'react';
import {getApiJson} from '../lib/api';
import {
  ANALYTICS_EVENTS,
  ANALYTICS_REFS,
  type AnalyticsMetricsSummary,
} from '../lib/analyticsCore';

interface CatalogueShopRow {
  shop: string;
  items: number;
  masterItems: number | null;
  indexItems: number | null;
  validFrom: string;
  validUntil: string;
  daysLeft: number | null;
  status: 'ok' | 'warning' | 'error';
}

interface CatalogueStatusReport {
  today: string;
  masterUpdated: string;
  indexUpdated: string;
  rows: CatalogueShopRow[];
  errors: string[];
  warnings: string[];
  ok: boolean;
}

interface AdminStatusResponse {
  isAdmin: boolean;
  catalogue?: CatalogueStatusReport | null;
}

const EVENT_LABELS: Record<string, string> = {
  app_open: 'App opens',
  daily_link_visit: 'Daily post link visits',
  search_run: 'Searches',
  basket_item_added: 'Items added to basket',
  item_shared: 'Item & post shares',
  list_created: 'Lists created',
  compare_run: 'Comparisons run',
  list_shared: 'Lists shared',
  pwa_installed: 'PWA installs',
  install_card_shown: 'Install card shown',
  install_clicked: 'Install clicked',
  install_accepted: 'Install accepted',
  install_dismissed: 'Install dismissed',
  specials_viewed: 'Specials views',
  budget_set: 'Budgets set',
  stokvel_created: 'Stokvels created',
  receipt_scanned: 'Receipts scanned',
  photo_list_used: 'List photos snapped',
};

const REF_LABELS: Record<string, string> = {
  direct: 'Direct',
  whatsapp: 'WhatsApp',
  tiktok: 'TikTok',
  facebook: 'Facebook',
  instagram: 'Instagram',
  play: 'Google Play',
  other: 'Other',
};

async function getFirebaseIdToken(): Promise<string | null> {
  try {
    const fb = await import('../lib/firebase');
    const current = fb.auth.currentUser;
    if (!current) return null;
    return await current.getIdToken();
  } catch {
    return null;
  }
}

export function MetricsPage() {
  const [metrics, setMetrics] = useState<AnalyticsMetricsSummary | null>(null);
  const [catalogue, setCatalogue] = useState<CatalogueStatusReport | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadMetrics = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const token = await getFirebaseIdToken();
      if (!token) {
        setError('Sign in with the admin Google account to view aggregate metrics.');
        setMetrics(null);
        setCatalogue(null);
        return;
      }
      const headers = {Authorization: `Bearer ${token}`};
      const [metricsResult, statusResult] = await Promise.allSettled([
        getApiJson<AnalyticsMetricsSummary>('/api/admin/metrics?days=30', headers),
        getApiJson<AdminStatusResponse>('/api/admin/status', headers),
      ]);
      if (statusResult.status === 'fulfilled' && statusResult.value.isAdmin) {
        setCatalogue(statusResult.value.catalogue ?? null);
      } else {
        setCatalogue(null);
      }
      if (metricsResult.status === 'fulfilled') {
        setMetrics(metricsResult.value);
      } else {
        throw metricsResult.reason;
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load metrics.');
      setMetrics(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadMetrics();
  }, [loadMetrics]);

  const maxDayEvents = metrics
    ? Math.max(1, ...metrics.days.map((d) => d.totalEvents))
    : 1;

  return (
    <div className="min-h-screen bg-[var(--gb-canvas)] text-[var(--gb-text)] px-4 py-6 sm:px-8">
      <div className="mx-auto max-w-4xl space-y-6">
        <header className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <a
              href="/"
              className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-[var(--gb-border)] bg-[var(--gb-surface)] text-[var(--gb-text)] hover:bg-[var(--gb-surface-alt)]"
              aria-label="Back to Grocery Buddy ZA"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            </a>
            <div>
              <h1 className="font-display text-xl font-bold flex items-center gap-2">
                <BarChart3 className="h-5 w-5 text-[var(--gb-brand)]" aria-hidden="true" />
                <span>Aggregate Usage Metrics</span>
              </h1>
              <p className="text-xs text-[var(--gb-text-muted)]">
                Cookieless daily counters only · no IPs, no cookies, no account IDs
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => void loadMetrics()}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-[var(--gb-border)] bg-[var(--gb-surface)] px-4 text-xs font-semibold text-[var(--gb-text)] hover:bg-[var(--gb-surface-alt)]"
          >
            <RefreshCw className="h-4 w-4" aria-hidden="true" />
            <span>Refresh</span>
          </button>
        </header>

        {loading && (
          <div className="rounded-2xl border border-[var(--gb-border)] bg-[var(--gb-surface)] p-8 text-center text-sm text-[var(--gb-text-muted)]">
            Loading last 30 days…
          </div>
        )}

        {!loading && error && (
          <div className="rounded-2xl border border-[var(--gb-border)] bg-[var(--gb-surface)] p-6 space-y-3">
            <p className="text-sm font-medium text-[var(--gb-text)]">{error}</p>
            <a
              href="/?view=signin"
              className="inline-flex min-h-[44px] items-center rounded-xl bg-[var(--gb-brand)] px-4 text-xs font-semibold text-[var(--gb-surface)]"
            >
              Go to Sign in
            </a>
          </div>
        )}

        {!loading && metrics && (
          <>
            <section className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="rounded-2xl border border-[var(--gb-border)] bg-[var(--gb-surface)] p-4">
                <p className="text-xs text-[var(--gb-text-muted)]">Events (30d)</p>
                <p className="mt-1 text-2xl font-extrabold tabular-nums">
                  {metrics.totalEvents}
                </p>
              </div>
              <div className="rounded-2xl border border-[var(--gb-border)] bg-[var(--gb-surface)] p-4">
                <p className="text-xs text-[var(--gb-text-muted)]">Unique user-days</p>
                <p className="mt-1 text-2xl font-extrabold tabular-nums">
                  {metrics.totalUniqueUserDays}
                </p>
              </div>
              <div className="rounded-2xl border border-[var(--gb-border)] bg-[var(--gb-surface)] p-4">
                <p className="text-xs text-[var(--gb-text-muted)]">D1 return rate</p>
                <p className="mt-1 text-2xl font-extrabold tabular-nums">
                  {metrics.d1ReturnRatePct !== null ? `${metrics.d1ReturnRatePct}%` : '—'}
                </p>
                <p className="text-xs text-[var(--gb-text-muted)]">
                  {metrics.d1Returned}/{metrics.d1Eligible} eligible
                </p>
              </div>
              <div className="rounded-2xl border border-[var(--gb-border)] bg-[var(--gb-surface)] p-4">
                <p className="text-xs text-[var(--gb-text-muted)]">D7 return rate</p>
                <p className="mt-1 text-2xl font-extrabold tabular-nums">
                  {metrics.d7ReturnRatePct !== null ? `${metrics.d7ReturnRatePct}%` : '—'}
                </p>
                <p className="text-xs text-[var(--gb-text-muted)]">
                  {metrics.d7Returned}/{metrics.d7Eligible} eligible
                </p>
              </div>
            </section>

            <section className="rounded-2xl border border-[var(--gb-border)] bg-[var(--gb-surface)] p-4 space-y-3">
              <h2 className="text-sm font-bold">
                Daily events ({metrics.startDay} to {metrics.endDay})
              </h2>
              <div className="flex items-end gap-1 h-28 overflow-x-auto pb-1">
                {metrics.days.map((d) => {
                  const pct = Math.max(2, Math.round((d.totalEvents / maxDayEvents) * 100));
                  return (
                    <div
                      key={d.day}
                      className="flex-1 min-w-[8px] flex flex-col items-center justify-end h-full"
                      title={`${d.day}: ${d.totalEvents} events, ${d.uniqueUsers} unique`}
                    >
                      <div
                        className="w-full rounded-t bg-[var(--gb-brand)] opacity-85"
                        style={{height: d.totalEvents > 0 ? `${pct}%` : '2px'}}
                      />
                    </div>
                  );
                })}
              </div>
            </section>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <section className="rounded-2xl border border-[var(--gb-border)] bg-[var(--gb-surface)] p-4 space-y-2">
                <h2 className="text-sm font-bold">By event</h2>
                <ul className="divide-y divide-[var(--gb-border)] text-sm">
                  {ANALYTICS_EVENTS.map((ev) => (
                    <li key={ev} className="flex items-center justify-between py-2">
                      <span>{EVENT_LABELS[ev] || ev}</span>
                      <span className="font-bold tabular-nums">
                        {metrics.eventTotals[ev] || 0}
                      </span>
                    </li>
                  ))}
                </ul>
              </section>

              <section className="rounded-2xl border border-[var(--gb-border)] bg-[var(--gb-surface)] p-4 space-y-2">
                <h2 className="text-sm font-bold">By source (?ref=)</h2>
                <ul className="divide-y divide-[var(--gb-border)] text-sm">
                  {ANALYTICS_REFS.map((rf) => (
                    <li key={rf} className="flex items-center justify-between py-2">
                      <span>{REF_LABELS[rf] || rf}</span>
                      <span className="font-bold tabular-nums">
                        {metrics.refTotals[rf] || 0}
                      </span>
                    </li>
                  ))}
                </ul>
              </section>
            </div>

            {metrics.campaignVisitTotals && Object.keys(metrics.campaignVisitTotals).length > 0 && (
              <section className="rounded-2xl border border-[var(--gb-border)] bg-[var(--gb-surface)] p-4 space-y-3">
                <h2 className="text-sm font-bold">Tracked daily post link visits</h2>
                <ul className="divide-y divide-[var(--gb-border)] text-sm">
                  {Object.entries(metrics.campaignVisitTotals)
                    .sort((a, b) => b[1] - a[1])
                    .map(([key, count]) => {
                      const [platform = 'other', postType = ''] = key.split(':');
                      return (
                        <li key={key} className="flex items-center justify-between py-2">
                          <span>
                            {REF_LABELS[platform] || platform}
                            {postType ? ` · ${postType.replace(/_/g, ' ')}` : ''}
                          </span>
                          <span className="font-bold tabular-nums">{count}</span>
                        </li>
                      );
                    })}
                </ul>
              </section>
            )}
          </>
        )}

        {!loading && catalogue && (
          <section className="rounded-2xl border border-[var(--gb-border)] bg-[var(--gb-surface)] p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-bold">Catalogue health &amp; expiry</h2>
                <p className="text-xs text-[var(--gb-text-muted)]">
                  Master updated {catalogue.masterUpdated || 'unknown'} · Index updated{' '}
                  {catalogue.indexUpdated || 'unknown'} · Today {catalogue.today}
                </p>
              </div>
              <div className="flex items-center gap-2 text-xs font-semibold">
                {catalogue.errors.length > 0 && (
                  <span className="rounded-lg bg-[var(--gb-danger-bg)] px-2.5 py-1 text-[var(--gb-danger)]">
                    {catalogue.errors.length} error{catalogue.errors.length === 1 ? '' : 's'}
                  </span>
                )}
                {catalogue.warnings.length > 0 && (
                  <span className="rounded-lg bg-[var(--gb-warning-bg)] px-2.5 py-1 text-[var(--gb-warning)]">
                    {catalogue.warnings.length} warning{catalogue.warnings.length === 1 ? '' : 's'}
                  </span>
                )}
                {catalogue.errors.length === 0 && catalogue.warnings.length === 0 && (
                  <span className="rounded-lg bg-[var(--gb-savings-bg)] px-2.5 py-1 text-[var(--gb-savings)]">
                    All in sync
                  </span>
                )}
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-[var(--gb-border)] text-[var(--gb-text-muted)]">
                    <th className="py-2 pr-3 font-semibold">Shop</th>
                    <th className="py-2 px-3 font-semibold text-right">Items</th>
                    <th className="py-2 px-3 font-semibold">validFrom</th>
                    <th className="py-2 px-3 font-semibold">validUntil</th>
                    <th className="py-2 px-3 font-semibold text-right">Days left</th>
                    <th className="py-2 pl-3 font-semibold">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--gb-border)]">
                  {catalogue.rows.map((row) => (
                    <tr key={row.shop}>
                      <td className="py-2 pr-3 font-semibold">{row.shop}</td>
                      <td className="py-2 px-3 text-right tabular-nums">
                        {row.items}
                        {row.masterItems !== null &&
                          row.indexItems !== null &&
                          row.masterItems !== row.indexItems && (
                            <span className="ml-1 text-[var(--gb-danger)]">
                              (master {row.masterItems})
                            </span>
                          )}
                      </td>
                      <td className="py-2 px-3 tabular-nums">{row.validFrom || '—'}</td>
                      <td className="py-2 px-3 tabular-nums">{row.validUntil || '—'}</td>
                      <td className="py-2 px-3 text-right tabular-nums">
                        {row.daysLeft === null
                          ? '—'
                          : row.daysLeft < 0
                            ? `${row.daysLeft} (expired)`
                            : row.daysLeft}
                      </td>
                      <td className="py-2 pl-3 font-semibold">
                        {row.status === 'error' ? (
                          <span className="text-[var(--gb-danger)]">Error</span>
                        ) : row.status === 'warning' ? (
                          <span className="text-[var(--gb-warning)]">Expiring</span>
                        ) : (
                          <span className="text-[var(--gb-savings)]">OK</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {(catalogue.errors.length > 0 || catalogue.warnings.length > 0) && (
              <ul className="space-y-1 border-t border-[var(--gb-border)] pt-2 text-xs">
                {catalogue.errors.map((err) => (
                  <li key={err} className="text-[var(--gb-danger)]">
                    Error: {err}
                  </li>
                ))}
                {catalogue.warnings.map((warn) => (
                  <li key={warn} className="text-[var(--gb-warning)]">
                    Warning: {warn}
                  </li>
                ))}
              </ul>
            )}
          </section>
        )}
      </div>
    </div>
  );
}
