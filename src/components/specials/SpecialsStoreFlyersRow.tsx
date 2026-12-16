import {RefreshCw, Store} from 'lucide-react';
import {formatFlyerSyncAge} from '../../lib/flyerRefresh';
import type {StoreFlyerSlide} from '../../lib/storeFlyers';
import type {StoreCatalogueCard} from '../../data/storeCatalogues';
import {StoreFlyerCard} from '../StoreFlyerCard';

export interface MergedStoreCatalogue extends StoreCatalogueCard {
  slides: StoreFlyerSlide[];
  shopEndedLabel?: string;
}

export interface SpecialsStoreFlyersRowProps {
  mergedCatalogues: MergedStoreCatalogue[];
  flyerRefreshedAt: string | null;
  nowMs: number;
  hasAnyActiveCatalogueImage: boolean;
  isRefreshingFlyers: boolean;
  failedCoverUrls: Record<string, true>;
  onRefreshFlyers: () => void;
  onMarkUrlFailed: (rawUrl: string) => void;
}

export function SpecialsStoreFlyersRow({
  mergedCatalogues,
  flyerRefreshedAt,
  nowMs,
  hasAnyActiveCatalogueImage,
  isRefreshingFlyers,
  failedCoverUrls,
  onRefreshFlyers,
  onMarkUrlFailed,
}: SpecialsStoreFlyersRowProps) {
  return (
    <section aria-labelledby="store-specials-heading" className="space-y-2.5 min-w-0 max-w-full">
      <div className="flex items-center justify-between px-0.5">
        <h2
          id="store-specials-heading"
          className="font-display gb-fluid-section md:text-lg font-bold text-[var(--gb-text)] flex items-center gap-2 whitespace-nowrap shrink-0"
        >
          <Store className="h-4 w-4 text-[var(--gb-brand)]" aria-hidden="true" />
          <span>Store flyers</span>
        </h2>
        <div className="flex items-center gap-2">
          <span className="text-xs font-medium text-[var(--gb-text-muted)]">
            {formatFlyerSyncAge(flyerRefreshedAt, nowMs) ||
              (hasAnyActiveCatalogueImage ? 'Official flyers' : 'Current specials')}
          </span>
          <button
            type="button"
            onClick={onRefreshFlyers}
            disabled={isRefreshingFlyers}
            aria-label="Refresh current retailer flyers"
            data-testid="refresh-flyers-btn"
            className="inline-flex min-h-[44px] items-center gap-1 rounded-xl bg-[var(--gb-surface-alt)] px-3 text-xs font-semibold text-[var(--gb-text)] hover:opacity-85 disabled:opacity-60 whitespace-nowrap"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${isRefreshingFlyers ? 'animate-spin' : ''}`}
              aria-hidden="true"
            />
            <span>{isRefreshingFlyers ? 'Syncing…' : 'Refresh'}</span>
          </button>
        </div>
      </div>
      <div className="flex overflow-x-auto snap-x snap-mandatory gap-3 scrollbar-none pb-1">
        {mergedCatalogues.map((cat, idx) => (
          <StoreFlyerCard
            key={cat.store}
            store={cat.store}
            color={cat.color}
            url={cat.url}
            fallbackTitle={cat.title}
            fallbackValidLabel={cat.validLabel}
            slides={cat.slides}
            limitedBadge={cat.limitedBadge}
            shopEndedLabel={cat.shopEndedLabel}
            cardIndex={idx}
            failedCoverUrls={failedCoverUrls}
            onMarkUrlFailed={onMarkUrlFailed}
          />
        ))}
      </div>
    </section>
  );
}
