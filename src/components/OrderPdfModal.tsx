import {Check, FileDown, Printer, Share2, X} from 'lucide-react';
import {useEffect, useMemo, useState} from 'react';
import {createPortal} from 'react-dom';
import {useJhbTodayIso} from '../hooks/useJhbTodayIso';
import {formatZar} from '../lib/format';
import {
  buildOrderPdfBlob,
  buildOrderPdfSummary,
  downloadOrderPdf,
} from '../lib/orderPdf';
import {buildShareFooterLine} from '../lib/shareLinks';
import type {
  CatalogueMeta,
  CustomListItem,
  IndexedProduct,
  LoyaltyCardKey,
  ShopKey,
} from '../types/grocery';

interface OrderPdfModalProps {
  open: boolean;
  onClose: () => void;
  order: Record<string, number>;
  byId: Map<string, IndexedProduct>;
  checkedIds: string[];
  customItems: CustomListItem[];
  budget: number;
  ownedCards: LoyaltyCardKey[];
  catalogueMeta?: CatalogueMeta | null;
  catalogueUpdated?: string;
  sortByAisle: boolean;
  showUnitPrices: boolean;
  onNotify: (msg: string) => void;
}

const STORE_BORDER_CLASS: Record<ShopKey, string> = {
  checkers: 'border-l-4 border-l-teal-600',
  pnp: 'border-l-4 border-l-blue-800',
  shoprite: 'border-l-4 border-l-red-600',
  spar: 'border-l-4 border-l-emerald-700',
  woolworths: 'border-l-4 border-l-zinc-900',
  makro: 'border-l-4 border-l-sky-700',
  dischem: 'border-l-4 border-l-emerald-700',
  clicks: 'border-l-4 border-l-indigo-700',
  takealot: 'border-l-4 border-l-[var(--gb-store-takealot)]',
};

export function OrderPdfModal({
  open,
  onClose,
  order,
  byId,
  checkedIds,
  customItems,
  budget,
  ownedCards,
  catalogueMeta,
  catalogueUpdated,
  sortByAisle,
  showUnitPrices,
  onNotify,
}: OrderPdfModalProps) {
  const [includeChecked, setIncludeChecked] = useState(true);
  const [includePrices, setIncludePrices] = useState(true);
  const [exporting, setExporting] = useState(false);
  const todayIso = useJhbTodayIso();

  const totalCheckedAvailable = useMemo(() => {
    const orderChecked = checkedIds.filter((id) => (order[id] || 0) > 0 && byId.has(id)).length;
    const customChecked = customItems.filter((c) => c.checked).length;
    return orderChecked + customChecked;
  }, [checkedIds, order, byId, customItems]);

  const summary = useMemo(
    () =>
      buildOrderPdfSummary({
        order,
        byId,
        checkedIds,
        customItems,
        budget,
        ownedCards,
        catalogueMeta,
        catalogueUpdated,
        todayOverride: todayIso,
        sortByAisle,
        showUnitPrices,
        includeChecked,
      }),
    [
      order,
      byId,
      checkedIds,
      customItems,
      budget,
      ownedCards,
      catalogueMeta,
      catalogueUpdated,
      todayIso,
      sortByAisle,
      showUnitPrices,
      includeChecked,
    ]
  );

  const canSharePdfFile = useMemo(() => {
    if (
      typeof navigator === 'undefined' ||
      typeof navigator.share !== 'function' ||
      typeof navigator.canShare !== 'function' ||
      typeof File === 'undefined'
    ) {
      return false;
    }
    try {
      const probe = new File(['%PDF-1.4'], 'test.pdf', {type: 'application/pdf'});
      return navigator.canShare({files: [probe]});
    } catch {
      return false;
    }
  }, []);

  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const hasItems = summary.totalItems > 0;

  const handleDownloadPdf = () => {
    if (!hasItems || exporting) return;
    setExporting(true);
    try {
      downloadOrderPdf(summary, {includePrices});
      onNotify(`Downloaded ${summary.fileName}`);
    } catch {
      onNotify('Could not generate PDF. Please try again.');
    } finally {
      setExporting(false);
    }
  };

  const handleSharePdf = async () => {
    if (!hasItems || exporting) return;
    setExporting(true);
    try {
      const blob = buildOrderPdfBlob(summary, {includePrices});
      const file = new File([blob], summary.fileName, {type: 'application/pdf'});
      if (navigator.canShare && navigator.canShare({files: [file]})) {
        await navigator.share({
          title: 'Grocery Buddy ZA Shopping List',
          text: `${summary.totalItems} items - Est. total ${formatZar(summary.totalCost)}\n${buildShareFooterLine('list')}`,
          files: [file],
        });
      } else {
        downloadOrderPdf(summary, {includePrices});
        onNotify(`Downloaded ${summary.fileName}`);
      }
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') return;
      onNotify('Could not share PDF. Use Download PDF instead.');
    } finally {
      setExporting(false);
    }
  };

  const handlePrint = () => {
    if (!hasItems) return;
    window.print();
  };

  const modalContent = (
    <div
      className="gb-pdf-modal-root fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-zinc-950/60 backdrop-blur-[2px] p-0 sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="order-pdf-modal-title"
        className="flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-t-2xl sm:rounded-2xl bg-white dark:bg-zinc-900 shadow-2xl"
      >
        {/* Modal Header */}
        <div className="gb-pdf-no-print flex items-center justify-between gap-3 border-b border-zinc-200 dark:border-zinc-800 px-5 py-4">
          <div>
            <h2
              id="order-pdf-modal-title"
              className="text-base font-bold text-zinc-900 dark:text-zinc-100"
            >
              Export Order as PDF
            </h2>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              Formatted A4 shopping summary ready for printing or sharing
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close PDF export dialog"
            className="flex h-11 w-11 items-center justify-center rounded-xl text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800 hover:text-zinc-900 dark:hover:text-zinc-100 transition-colors"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Options Bar */}
        <div className="gb-pdf-no-print flex flex-wrap items-center gap-x-5 gap-y-2 border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950/50 px-5 py-2.5 text-xs">
          <label className="inline-flex cursor-pointer items-center gap-2 font-medium text-zinc-700 dark:text-zinc-300 select-none">
            <input
              type="checkbox"
              checked={includeChecked}
              onChange={(e) => setIncludeChecked(e.target.checked)}
              className="h-4 w-4 rounded border-zinc-300 text-orange-700 focus:ring-orange-600"
            />
            <span>
              Include checked items
              {totalCheckedAvailable > 0 ? ` (${totalCheckedAvailable})` : ''}
            </span>
          </label>

          <label className="inline-flex cursor-pointer items-center gap-2 font-medium text-zinc-700 dark:text-zinc-300 select-none">
            <input
              type="checkbox"
              checked={includePrices}
              onChange={(e) => setIncludePrices(e.target.checked)}
              className="h-4 w-4 rounded border-zinc-300 text-orange-700 focus:ring-orange-600"
            />
            <span>Show prices &amp; savings</span>
          </label>
        </div>

        {/* Paper Preview Container */}
        <div className="flex-1 overflow-y-auto bg-zinc-100/90 dark:bg-zinc-950 p-4 sm:p-6">
          {!hasItems ? (
            <div className="rounded-xl bg-white dark:bg-zinc-900 p-8 text-center">
              <p className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                No unchecked items left to export
              </p>
              <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
                Turn &ldquo;Include checked items&rdquo; back on to export your full trolley.
              </p>
            </div>
          ) : (
            <article className="gb-pdf-print-sheet mx-auto max-w-[680px] overflow-hidden rounded-xl bg-white text-zinc-900 shadow-sm ring-1 ring-zinc-200/80">
              {/* Brand Header */}
              <div className="bg-[var(--gb-brand)] px-6 py-4 text-white">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="font-display text-lg font-bold tracking-tight">
                      Grocery Buddy ZA
                    </p>
                    <p className="text-xs text-white/85">
                      {includePrices
                        ? 'Shopping List & Order Summary'
                        : 'Printable Shopping Checklist'}
                    </p>
                  </div>
                  <div className="text-left sm:text-right text-xs text-white/90 tabular-nums">
                    <p>Date: {summary.generatedAtLabel}</p>
                    <p>Specials updated: {summary.catalogueUpdatedLabel}</p>
                  </div>
                </div>
              </div>
              <div className="h-1 w-full bg-[var(--gb-info)]" />

              <div className="space-y-5 p-5 sm:p-6">
                {/* Summary KPI Strip */}
                <div
                  className={`grid gap-3 rounded-xl bg-zinc-50 p-3.5 ring-1 ring-zinc-200/80 ${
                    includePrices ? 'grid-cols-2 sm:grid-cols-4' : 'grid-cols-2'
                  }`}
                >
                  <div>
                    <p className="text-xs font-bold uppercase tracking-wider text-zinc-500">
                      Items in list
                    </p>
                    <p className="mt-0.5 text-sm font-bold text-zinc-900 tabular-nums">
                      {summary.totalItems} item{summary.totalItems === 1 ? '' : 's'} ({summary.totalUnits} qty)
                    </p>
                  </div>
                  {includePrices ? (
                    <>
                      <div>
                        <p className="text-xs font-bold uppercase tracking-wider text-zinc-500">
                          Estimated total
                        </p>
                        <p className="mt-0.5 font-mono text-sm font-bold text-zinc-900 tabular-nums">
                          {formatZar(summary.totalCost)}
                        </p>
                      </div>
                      <div>
                        <p className="text-xs font-bold uppercase tracking-wider text-zinc-500">
                          Est. specials saved
                        </p>
                        <p className="mt-0.5 font-mono text-sm font-bold text-emerald-700 tabular-nums">
                          {formatZar(summary.estimatedSaved)}
                        </p>
                      </div>
                      <div>
                        <p className="text-xs font-bold uppercase tracking-wider text-zinc-500">
                          {summary.budget > 0 ? 'Budget target' : 'Stores'}
                        </p>
                        <p className="mt-0.5 font-mono text-sm font-bold text-zinc-900 tabular-nums">
                          {summary.budget > 0
                            ? formatZar(summary.budget)
                            : `${summary.stores.length} store${summary.stores.length === 1 ? '' : 's'}`}
                        </p>
                      </div>
                    </>
                  ) : (
                    <div>
                      <p className="text-xs font-bold uppercase tracking-wider text-zinc-500">
                        Stores
                      </p>
                      <p className="mt-0.5 text-sm font-bold text-zinc-900 tabular-nums">
                        {summary.stores.length} store{summary.stores.length === 1 ? '' : 's'}
                      </p>
                    </div>
                  )}
                </div>

                {/* Store Groups */}
                {summary.stores.map((section) => (
                  <section key={section.store} className="space-y-2">
                    <div
                      className={`flex items-center justify-between bg-zinc-100/90 px-3 py-2 ${STORE_BORDER_CLASS[section.store]}`}
                    >
                      <h3 className="text-xs font-bold text-zinc-900">
                        {section.label} ({section.items.length})
                        {section.onlineOnly ? ' · Online only' : ''}
                      </h3>
                      {includePrices && (
                        <span className="font-mono text-xs font-bold text-zinc-900 tabular-nums">
                          {formatZar(section.subtotal)}
                          {section.onlineOnly ? (
                            <span className="ml-1 font-sans font-normal text-zinc-600">
                              excludes delivery
                            </span>
                          ) : null}
                        </span>
                      )}
                    </div>

                    <div className="divide-y divide-zinc-100">
                      {section.items.map((item) => (
                        <div
                          key={item.id}
                          className="flex items-start justify-between gap-3 py-2 px-1"
                        >
                          <div className="flex min-w-0 flex-1 items-start gap-2.5">
                            <span
                              aria-hidden="true"
                              className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded border ${
                                item.checked
                                  ? 'border-emerald-700 bg-emerald-700 text-white'
                                  : 'border-zinc-300 bg-white'
                              }`}
                            >
                              {item.checked && <Check className="h-2.5 w-2.5" />}
                            </span>
                            <div className="min-w-0 flex-1">
                              <p
                                className={`text-xs font-semibold leading-snug ${
                                  item.checked ? 'line-through text-zinc-400' : 'text-zinc-900'
                                }`}
                              >
                                {item.name}
                              </p>
                              <p className="mt-0.5 text-xs text-zinc-500 tabular-nums">
                                {[
                                  item.aisle,
                                  includePrices ? `${formatZar(item.unitPriceEach)} ea` : '',
                                  item.unitDisplay,
                                  item.promoNote,
                                ]
                                  .filter(Boolean)
                                  .join(' · ')}
                              </p>
                            </div>
                          </div>

                          <div className="flex items-center gap-4 shrink-0 text-xs tabular-nums">
                            <span className="font-mono font-semibold text-zinc-600">
                              x{item.qty}
                            </span>
                            {includePrices && (
                              <span className="min-w-[4.5rem] text-right font-mono font-bold text-zinc-900">
                                {formatZar(item.lineTotal)}
                              </span>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  </section>
                ))}

                {/* Custom / Non-special items */}
                {summary.customItems.length > 0 && (
                  <section className="space-y-2">
                    <div className="flex items-center justify-between border-l-4 border-l-zinc-600 bg-zinc-100/90 px-3 py-2">
                      <h3 className="text-xs font-bold text-zinc-900">
                        Extra / Non-special Items ({summary.customItems.length})
                      </h3>
                      {includePrices && (
                        <span className="font-mono text-xs font-bold text-zinc-900 tabular-nums">
                          {formatZar(summary.customSubtotal)}
                        </span>
                      )}
                    </div>

                    <div className="divide-y divide-zinc-100">
                      {summary.customItems.map((item) => (
                        <div
                          key={item.id}
                          className="flex items-center justify-between gap-3 py-2 px-1"
                        >
                          <div className="flex min-w-0 flex-1 items-center gap-2.5">
                            <span
                              aria-hidden="true"
                              className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border ${
                                item.checked
                                  ? 'border-emerald-700 bg-emerald-700 text-white'
                                  : 'border-zinc-300 bg-white'
                              }`}
                            >
                              {item.checked && <Check className="h-2.5 w-2.5" />}
                            </span>
                            <span
                              className={`truncate text-xs font-semibold ${
                                item.checked ? 'line-through text-zinc-400' : 'text-zinc-900'
                              }`}
                            >
                              {item.name}
                            </span>
                          </div>
                          <div className="flex items-center gap-4 shrink-0 text-xs tabular-nums">
                            <span className="font-mono font-semibold text-zinc-600">
                              x{item.qty}
                            </span>
                            {includePrices && (
                              <span className="min-w-[4.5rem] text-right font-mono font-bold text-zinc-900">
                                {formatZar(item.lineTotal)}
                              </span>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  </section>
                )}

                {/* Grand Total Footer */}
                {includePrices && (
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-rose-200 bg-rose-50/70 px-4 py-3">
                    <div>
                      <p className="text-xs font-bold text-[var(--gb-brand-hover)]">
                        Estimated Basket Total
                      </p>
                      <p className="text-xs text-zinc-600 tabular-nums">
                        Est. specials saved: {formatZar(summary.estimatedSaved)} · Prices may differ in store
                      </p>
                    </div>
                    <p className="font-mono text-lg font-bold text-zinc-900 tabular-nums">
                      {formatZar(summary.totalCost)}
                    </p>
                  </div>
                )}
              </div>
            </article>
          )}
        </div>

        {/* Modal Footer */}
        <div className="gb-pdf-no-print flex flex-wrap items-center justify-end gap-2 border-t border-zinc-200 dark:border-zinc-800 px-5 py-3.5">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] rounded-xl px-4 text-xs font-semibold text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handlePrint}
            disabled={!hasItems}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-zinc-100 dark:bg-zinc-800 px-4 text-xs font-semibold text-zinc-800 dark:text-zinc-100 hover:bg-zinc-200/80 dark:hover:bg-zinc-700 disabled:opacity-50"
          >
            <Printer className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Print</span>
          </button>
          {canSharePdfFile && (
            <button
              type="button"
              onClick={handleSharePdf}
              disabled={!hasItems || exporting}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-zinc-100 dark:bg-zinc-800 px-4 text-xs font-semibold text-zinc-800 dark:text-zinc-100 hover:bg-zinc-200/80 dark:hover:bg-zinc-700 disabled:opacity-50"
            >
              <Share2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Share PDF</span>
            </button>
          )}
          <button
            type="button"
            onClick={handleDownloadPdf}
            disabled={!hasItems || exporting}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[var(--gb-brand)] px-4 text-xs font-semibold text-white hover:bg-[var(--gb-brand-hover)] disabled:opacity-50 transition-colors"
          >
            <FileDown className="h-4 w-4" aria-hidden="true" />
            <span>{exporting ? 'Generating...' : 'Download PDF'}</span>
          </button>
        </div>
      </div>
    </div>
  );

  return typeof document !== 'undefined'
    ? createPortal(modalContent, document.body)
    : modalContent;
}
