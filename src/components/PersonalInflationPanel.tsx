import {Camera, Receipt, Share2, Trash2, TrendingUp} from 'lucide-react';
import {useMemo, useState} from 'react';
import {formatZar} from '../lib/format';
import {t, tFormat} from '../lib/i18n';
import {computePersonalInflation} from '../lib/personalInflation';
import {sharePersonalInflationCard} from '../lib/tillSlipShare';
import type {LanguageCode, StoredReceiptSlip} from '../types/grocery';

interface PersonalInflationPanelProps {
  language: LanguageCode;
  slips: StoredReceiptSlip[];
  onOpenScanner: () => void;
  onDeleteAllSlips: () => Promise<void> | void;
  onNotify: (msg: string) => void;
}

export function PersonalInflationPanel({
  language,
  slips,
  onOpenScanner,
  onDeleteAllSlips,
  onNotify,
}: PersonalInflationPanelProps) {
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const inflation = useMemo(() => computePersonalInflation(slips), [slips]);
  const progressPct = Math.min(
    100,
    Math.round(
      (inflation.repeatProductCount / Math.max(1, inflation.minimumRequired)) * 100
    )
  );

  const handleShare = async () => {
    const res = await sharePersonalInflationCard(inflation);
    if (res.message) onNotify(res.message);
  };

  const handleConfirmDeleteAll = async () => {
    setDeleting(true);
    try {
      await onDeleteAllSlips();
      setConfirmDeleteOpen(false);
      onNotify('All saved slip data deleted');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <section
      aria-labelledby="personal-inflation-heading"
      data-testid="personal-inflation-panel"
      className="rounded-2xl border border-[var(--gb-border)] bg-[var(--gb-surface)] p-5 space-y-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2 text-sm font-bold text-[var(--gb-text)]">
            <TrendingUp className="h-4 w-4 text-[var(--gb-brand-on-soft)]" aria-hidden="true" />
            <h2 id="personal-inflation-heading">{t(language, 'inflation_title')}</h2>
          </div>
          <p className="mt-0.5 text-xs text-[var(--gb-text-muted)] tabular-nums">
            {slips.length} {slips.length === 1 ? 'slip' : 'slips'} saved · text totals only
          </p>
        </div>

        <button
          type="button"
          data-testid="scan-till-slip-btn"
          onClick={onOpenScanner}
          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[var(--gb-brand)] px-4 text-xs font-semibold text-white hover:bg-[var(--gb-brand-hover)] whitespace-nowrap"
        >
          <Camera className="h-4 w-4" aria-hidden="true" />
          <span>{t(language, 'slip_scan_btn')}</span>
        </button>
      </div>

      {inflation.status === 'insufficient_data' ? (
        <div
          data-testid="inflation-insufficient-state"
          className="rounded-xl border border-[var(--gb-border)] bg-[var(--gb-surface-alt)] p-4 space-y-2.5"
        >
          <p className="text-xs font-bold uppercase tracking-wider text-[var(--gb-text-muted)]">
            {t(language, 'inflation_no_data')}
          </p>
          <p className="text-sm font-semibold text-[var(--gb-text)]">
            {t(language, 'inflation_insufficient_msg')}
          </p>
          <p className="text-xs text-[var(--gb-text-muted)] tabular-nums">
            {tFormat(language, 'inflation_progress', {
              count: String(inflation.repeatProductCount),
              required: String(inflation.minimumRequired),
            })}
          </p>
          <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--gb-border)]">
            <div
              className="h-full rounded-full bg-[var(--gb-brand)] transition-all"
              style={{width: `${progressPct}%`}}
            />
          </div>
        </div>
      ) : (
        <div data-testid="inflation-ready-state" className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--gb-border)] bg-[var(--gb-surface-alt)] p-4">
            <div className="tabular-nums">
              <p className="text-xs font-semibold text-[var(--gb-text-muted)]">
                Weighted repeat basket ({inflation.repeatProductCount} items · {inflation.monthCount} months)
              </p>
              <p
                className={`mt-0.5 gb-price text-2xl font-extrabold ${
                  (inflation.weightedInflationPct ?? 0) > 0
                    ? 'text-[var(--gb-warning)]'
                    : 'text-[var(--gb-savings)]'
                }`}
              >
                {(inflation.weightedInflationPct ?? 0) > 0 ? '+' : ''}
                {(inflation.weightedInflationPct ?? 0).toFixed(1)}%
              </p>
            </div>
            <button
              type="button"
              data-testid="inflation-share-btn"
              onClick={() => void handleShare()}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[var(--gb-surface)] border border-[var(--gb-border)] px-3.5 text-xs font-semibold text-[var(--gb-text)] hover:opacity-90"
            >
              <Share2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{t(language, 'inflation_share_btn')}</span>
            </button>
          </div>

          <div className="space-y-1.5">
            {inflation.items.slice(0, 6).map((item) => (
              <div
                key={item.key}
                className="flex items-center justify-between gap-2 rounded-xl bg-[var(--gb-surface-alt)]/60 px-3 py-2 text-xs tabular-nums"
              >
                <div className="min-w-0">
                  <p className="font-semibold text-[var(--gb-text)] truncate">{item.displayName}</p>
                  <p className="text-xs text-[var(--gb-text-muted)]">
                    {formatZar(item.firstUnitPrice)} ({item.firstMonth}) → {formatZar(item.latestUnitPrice)} ({item.latestMonth})
                  </p>
                </div>
                <span
                  className={`font-mono font-bold shrink-0 ${
                    item.changePct > 0
                      ? 'text-[var(--gb-warning)]'
                      : item.changePct < 0
                        ? 'text-[var(--gb-savings)]'
                        : 'text-[var(--gb-text-muted)]'
                  }`}
                >
                  {item.changePct > 0 ? '+' : ''}
                  {item.changePct.toFixed(1)}%
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {slips.length > 0 && (
        <div className="space-y-2 border-t border-[var(--gb-border)] pt-3">
          <div className="space-y-1.5">
            {slips.slice(0, 4).map((slip) => (
              <div
                key={slip.id}
                className="flex items-center justify-between gap-2 text-xs text-[var(--gb-text-secondary)] tabular-nums"
              >
                <span className="inline-flex items-center gap-1.5 truncate">
                  <Receipt className="h-3.5 w-3.5 shrink-0 text-[var(--gb-text-muted)]" aria-hidden="true" />
                  <span className="font-semibold text-[var(--gb-text)]">{slip.store}</span>
                  <span>· {slip.date}</span>
                  <span>· {slip.lines.length} items</span>
                </span>
                <span className="font-mono font-bold text-[var(--gb-text)] shrink-0">
                  {formatZar(slip.total)}
                </span>
              </div>
            ))}
          </div>

          {!confirmDeleteOpen ? (
            <button
              type="button"
              data-testid="slip-delete-all-btn"
              onClick={() => setConfirmDeleteOpen(true)}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl px-3 text-xs font-semibold text-[var(--gb-danger)] hover:bg-[var(--gb-danger-bg)]"
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{t(language, 'slip_delete_all')}</span>
            </button>
          ) : (
            <div className="rounded-xl border border-[var(--gb-danger)]/40 bg-[var(--gb-danger-bg)] p-3 space-y-2">
              <p className="text-xs font-semibold text-[var(--gb-danger)]">
                {t(language, 'slip_delete_confirm')}
              </p>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={deleting}
                  data-testid="slip-delete-confirm-btn"
                  onClick={() => void handleConfirmDeleteAll()}
                  className="min-h-[40px] rounded-lg bg-[var(--gb-danger)] px-3.5 text-xs font-semibold text-white disabled:opacity-60"
                >
                  {deleting ? 'Deleting…' : 'Confirm delete'}
                </button>
                <button
                  type="button"
                  disabled={deleting}
                  onClick={() => setConfirmDeleteOpen(false)}
                  className="min-h-[40px] rounded-lg bg-[var(--gb-surface)] px-3 text-xs font-semibold text-[var(--gb-text)]"
                >
                  Cancel
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
