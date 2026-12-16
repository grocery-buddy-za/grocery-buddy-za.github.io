import type {MutableRefObject, RefObject} from 'react';
import {
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Clock,
  Pause,
  Play,
  RefreshCw,
  Search,
  ShieldCheck,
} from 'lucide-react';
import {formatZar} from '../../lib/format';
import {
  getEffectiveMultiBuyBundlePrice,
  getSingleUnitPrice,
} from '../../lib/matcher';
import {
  resolveRowStartSlideIndex,
  resolveStoreOfferIndex,
  stepCarouselIndex,
  type SeasonalCarouselSlide as SeasonalSlide,
  type SeasonalSectionBoundary,
} from '../../lib/seasonalCarousel';
import type {IndexedProduct, LoyaltyCardKey} from '../../types/grocery';
import {ItemTile} from '../ItemTile';
import {ShopLogo} from '../ShopLogo';

export interface SpecialsSeasonalCarouselProps {
  seasonalSlides: SeasonalSlide[];
  seasonalSections: SeasonalSectionBoundary[];
  clampedSeasonalIdx: number;
  activeSeasonalSlide: SeasonalSlide | null;
  seasonalOffersMap: Map<string, IndexedProduct[]>;
  seasonalCycleTick: number;
  manualStoreOffsets: Record<string, number>;
  seasonalManualPaused: boolean;
  catalogueStatus: 'loading' | 'ready' | 'error';
  ownedCards: LoyaltyCardKey[];
  seasonalTrackRef: RefObject<HTMLDivElement | null>;
  seasonalCardRefs: MutableRefObject<Array<HTMLDivElement | null>>;
  onSlideIndexChange: (updater: (prev: number) => number) => void;
  onSelectSlideIndex: (idx: number) => void;
  onToggleManualPaused: () => void;
  onHoverPausedChange: (paused: boolean) => void;
  onTrackScroll: () => void;
  onConfirm18Plus: () => void;
  onCycleManualStore: (slideKey: string, totalOffers: number) => void;
  onOpenProduct: (id: string) => void;
  onQuickItemShortcut: (query: string) => void;
}

export function SpecialsSeasonalCarousel({
  seasonalSlides,
  seasonalSections,
  clampedSeasonalIdx,
  activeSeasonalSlide,
  seasonalOffersMap,
  seasonalCycleTick,
  manualStoreOffsets,
  seasonalManualPaused,
  catalogueStatus,
  ownedCards,
  seasonalTrackRef,
  seasonalCardRefs,
  onSlideIndexChange,
  onSelectSlideIndex,
  onToggleManualPaused,
  onHoverPausedChange,
  onTrackScroll,
  onConfirm18Plus,
  onCycleManualStore,
  onOpenProduct,
  onQuickItemShortcut,
}: SpecialsSeasonalCarouselProps) {
  return (
    <section
      aria-labelledby="right-now-heading"
      aria-roledescription="carousel"
      className="space-y-3 min-w-0 max-w-full"
    >
      <div className="space-y-1 px-0.5">
        <div className="flex items-center justify-between gap-2">
          <h2
            id="right-now-heading"
            data-testid="seasonal-carousel-heading"
            aria-live="polite"
            className="font-display min-w-0 gb-fluid-section md:text-xl font-bold tracking-tight text-[var(--gb-text)] flex items-center gap-2 whitespace-nowrap"
          >
            <Clock className="h-4 w-4 shrink-0 text-[var(--gb-brand)]" aria-hidden="true" />
            <span className="truncate">
              {activeSeasonalSlide?.rowHeading || 'Featured specials'}
            </span>
          </h2>

          <div className="flex items-center gap-1 shrink-0">
            {seasonalSlides.length > 0 && (
              <span
                data-testid="seasonal-carousel-counter"
                className="text-xs font-medium text-[var(--gb-text-muted)] tabular-nums mr-0.5 md:mr-1"
              >
                {clampedSeasonalIdx + 1}/{seasonalSlides.length}
              </span>
            )}
            <button
              type="button"
              onClick={() =>
                onSlideIndexChange((idx) =>
                  stepCarouselIndex(idx, -1, seasonalSlides.length)
                )
              }
              disabled={seasonalSlides.length <= 1}
              aria-label="Previous seasonal deal"
              data-testid="seasonal-prev-btn"
              className="hidden md:flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[var(--gb-surface-alt)] text-[var(--gb-text)] hover:opacity-80 disabled:opacity-40 transition-colors"
            >
              <ChevronLeft className="h-4 w-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() =>
                onSlideIndexChange((idx) =>
                  stepCarouselIndex(idx, 1, seasonalSlides.length)
                )
              }
              disabled={seasonalSlides.length <= 1}
              aria-label="Next seasonal deal"
              data-testid="seasonal-next-btn"
              className="hidden md:flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[var(--gb-surface-alt)] text-[var(--gb-text)] hover:opacity-80 disabled:opacity-40 transition-colors"
            >
              <ChevronRight className="h-4 w-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={onToggleManualPaused}
              aria-pressed={seasonalManualPaused}
              aria-label={
                seasonalManualPaused
                  ? 'Resume rotating seasonal deals'
                  : 'Pause rotating seasonal deals'
              }
              data-testid="seasonal-pause-btn"
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full md:bg-[var(--gb-surface-alt)] text-[var(--gb-text-secondary)] hover:opacity-80 transition-colors"
            >
              <span className="flex h-8 w-8 md:h-auto md:w-auto items-center justify-center rounded-full bg-[var(--gb-surface-alt)] md:bg-transparent">
                {seasonalManualPaused ? (
                  <Play className="h-3.5 w-3.5 md:h-4 md:w-4" aria-hidden="true" />
                ) : (
                  <Pause className="h-3.5 w-3.5 md:h-4 md:w-4" aria-hidden="true" />
                )}
              </span>
            </button>
          </div>
        </div>

        {seasonalSections.length > 1 && (
          <nav
            aria-label="Seasonal themes"
            className="flex flex-wrap items-center gap-x-2 gap-y-0.5"
          >
            {seasonalSections.map((sec, secIdx) => {
              const isActiveSection = activeSeasonalSlide?.rowId === sec.rowId;
              return (
                <span key={sec.rowId} className="inline-flex items-center gap-2">
                  {secIdx > 0 && (
                    <span aria-hidden="true" className="text-xs text-[var(--gb-text-muted)]">
                      ·
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={() =>
                      onSelectSlideIndex(
                        resolveRowStartSlideIndex(seasonalSlides, sec.rowId)
                      )
                    }
                    aria-current={isActiveSection ? 'true' : undefined}
                    className={`inline-flex min-h-[44px] -my-2 items-center text-xs transition-colors whitespace-nowrap ${
                      isActiveSection
                        ? 'font-bold text-[var(--gb-brand)] underline decoration-2 underline-offset-4'
                        : 'font-medium text-[var(--gb-text-muted)] hover:text-[var(--gb-text)]'
                    }`}
                  >
                    {sec.rowHeading}
                  </button>
                </span>
              );
            })}
          </nav>
        )}
      </div>

      <div
        ref={seasonalTrackRef}
        data-testid="seasonal-carousel-track"
        onScroll={onTrackScroll}
        className="relative flex overflow-x-auto snap-x snap-mandatory gap-2.5 md:gap-3 scrollbar-none pb-1"
        onMouseEnter={() => onHoverPausedChange(true)}
        onMouseLeave={() => onHoverPausedChange(false)}
        onFocus={() => onHoverPausedChange(true)}
        onBlur={() => onHoverPausedChange(false)}
        onTouchStart={() => onHoverPausedChange(true)}
        onTouchEnd={() => onHoverPausedChange(false)}
      >
        {seasonalSlides.map((slide, slideIdx) => {
          const isActiveSlide = slideIdx === clampedSeasonalIdx;

          if (slide.slideType === 'age-gate') {
            return (
              <div
                key={slide.key}
                ref={(el) => {
                  seasonalCardRefs.current[slideIdx] = el;
                }}
                data-testid={`seasonal-slide-${slideIdx}`}
                className="snap-start shrink-0 w-[44%] md:w-[260px]"
              >
                <button
                  type="button"
                  onClick={onConfirm18Plus}
                  className={`w-full h-full min-h-[260px] rounded-2xl bg-[var(--gb-brand-soft)] p-4 text-left shadow-[var(--gb-shadow-card)] transition-colors flex flex-col justify-between ${
                    isActiveSlide ? 'ring-1 ring-[var(--gb-brand)]/40' : ''
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-[var(--gb-brand-on-soft)]">
                        {slide.rowHeading}
                      </span>
                      <ShieldCheck
                        className="h-4 w-4 text-[var(--gb-brand-on-soft)]"
                        aria-hidden="true"
                      />
                    </div>
                    <p className="mt-2 text-base font-bold text-[var(--gb-text)]">
                      Show weekend drinks
                    </p>
                    <p className="mt-1 text-xs text-[var(--gb-text-muted)]">
                      18+ only. Please drink responsibly.
                    </p>
                  </div>
                  <span className="mt-4 inline-flex min-h-[44px] items-center gap-1.5 text-xs font-semibold text-[var(--gb-brand-on-soft)]">
                    <span>Tap to confirm I&apos;m 18+</span>
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </span>
                </button>
              </div>
            );
          }

          const card = slide.card!;
          const offers = seasonalOffersMap.get(`${slide.rowId}:${card.title}`) ?? [];
          const manualOffset = manualStoreOffsets[slide.key] ?? 0;
          const activeIdx = resolveStoreOfferIndex(
            offers.length,
            seasonalCycleTick + manualOffset,
            slideIdx
          );
          const activeOffer = offers[activeIdx] ?? null;
          const isCheapestOffer = activeIdx === 0 && offers.length > 1;

          return (
            <div
              key={slide.key}
              ref={(el) => {
                seasonalCardRefs.current[slideIdx] = el;
              }}
              data-testid={`seasonal-slide-${slideIdx}`}
              data-seasonal-row={slide.rowId}
              className={`snap-start shrink-0 w-[44%] md:w-[248px] rounded-2xl bg-[var(--gb-surface)] p-2.5 md:p-3 text-left shadow-[var(--gb-shadow-card)] flex flex-col justify-between gap-1.5 md:gap-2 transition-shadow ${
                isActiveSlide ? 'md:ring-1 md:ring-[var(--gb-brand)]/45' : ''
              }`}
            >
              <div>
                <div className="mb-1.5 md:mb-2 flex items-center justify-between gap-1.5">
                  <span className="text-xs font-bold tracking-tight text-[var(--gb-brand)] truncate">
                    {card.title}
                  </span>
                  {offers.length > 1 && (
                    <span className="hidden md:inline text-xs font-medium text-[var(--gb-text-muted)] shrink-0 tabular-nums">
                      {offers.length} stores
                    </span>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() =>
                    activeOffer
                      ? onOpenProduct(activeOffer.id)
                      : onQuickItemShortcut(card.query)
                  }
                  className="group w-full text-left focus-visible:outline-2 focus-visible:outline-[var(--gb-brand)] rounded-xl"
                >
                  {activeOffer ? (
                    <ItemTile
                      key={activeOffer.id}
                      id={activeOffer.id}
                      eans={activeOffer.eans}
                      name={activeOffer.name}
                      category={activeOffer.category}
                      store={activeOffer.store}
                      image={activeOffer.image}
                      imageWeb={activeOffer.image_web}
                      imageUrl={activeOffer.image_url}
                      size="card"
                      priority={slideIdx < 3}
                      className="max-h-[140px] md:max-h-none mx-auto group-hover:scale-[1.02]"
                    />
                  ) : catalogueStatus === 'loading' ? (
                    <div
                      aria-hidden="true"
                      className="h-[124px] max-h-[140px] md:h-36 md:max-h-none w-full rounded-xl bg-[var(--gb-surface-alt)]"
                    />
                  ) : null}
                </button>

                <div className="mt-1.5 flex items-center justify-between gap-1.5 min-h-[44px]">
                  <div className="flex items-center gap-1.5 min-w-0">
                    {activeOffer ? (
                      <ShopLogo store={activeOffer.store} size="sm" />
                    ) : (
                      <span className="text-xs font-medium text-[var(--gb-text-muted)] truncate">
                        {catalogueStatus === 'loading'
                          ? 'Loading store prices…'
                          : '7-store comparison'}
                      </span>
                    )}
                  </div>
                  {activeOffer && offers.length > 1 && (
                    <button
                      type="button"
                      onClick={() => onCycleManualStore(slide.key, offers.length)}
                      aria-label={`Switch store for ${card.title}, showing store ${activeIdx + 1} of ${offers.length}`}
                      className="inline-flex min-h-[44px] items-center gap-1 rounded-lg px-2 text-xs font-semibold text-[var(--gb-text-secondary)] hover:bg-[var(--gb-surface-alt)] hover:text-[var(--gb-brand)] tabular-nums shrink-0"
                    >
                      <span>
                        {activeIdx + 1}/{offers.length}
                      </span>
                      <RefreshCw className="h-3 w-3" aria-hidden="true" />
                    </button>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() =>
                    activeOffer
                      ? onOpenProduct(activeOffer.id)
                      : onQuickItemShortcut(card.query)
                  }
                  className="block w-full text-left focus-visible:outline-2 focus-visible:outline-[var(--gb-brand)] rounded-xl"
                >
                  {activeOffer ? (
                    <>
                      <div className="flex flex-wrap items-baseline gap-x-1.5">
                        <span className="gb-price gb-fluid-price md:text-lg font-extrabold text-[var(--gb-text)]">
                          {formatZar(getSingleUnitPrice(activeOffer, ownedCards))}
                        </span>
                        {isCheapestOffer && (
                          <span className="text-xs font-bold text-[var(--gb-savings)]">
                            Cheapest
                          </span>
                        )}
                      </div>
                      {activeOffer.multiBuy &&
                        (() => {
                          const bundleTotal = getEffectiveMultiBuyBundlePrice(
                            activeOffer,
                            ownedCards
                          );
                          const eachPrice = bundleTotal / activeOffer.multiBuy.qty;
                          const needsCard =
                            Boolean(activeOffer.card) &&
                            !ownedCards.includes(activeOffer.card!);
                          return (
                            <div className="mt-1 inline-flex max-w-full items-center gap-0.5 rounded-md bg-[var(--gb-info-bg)] px-1.5 md:px-2 py-0.5 text-xs font-semibold italic text-[var(--gb-info-on-soft)] tabular-nums">
                              <span className="truncate">
                                {needsCard ? 'Card: ' : ''}
                                {activeOffer.multiBuy.qty} For{' '}
                                {formatZar(bundleTotal)} · {formatZar(eachPrice)}{' '}
                                ea
                              </span>
                              <ChevronRight className="h-3 w-3 shrink-0" aria-hidden="true" />
                            </div>
                          );
                        })()}
                      <p className="mt-1 text-xs font-semibold text-[var(--gb-text)] line-clamp-2 min-h-[2rem] leading-snug">
                        {activeOffer.name}
                      </p>
                    </>
                  ) : (
                    <>
                      <p className="mt-1 text-sm font-bold text-[var(--gb-text)] truncate">
                        {card.title}
                      </p>
                      {card.sublabel && (
                        <p className="mt-0.5 text-xs text-[var(--gb-text-muted)]">
                          {card.sublabel}
                        </p>
                      )}
                    </>
                  )}
                </button>
              </div>

              <div className="flex items-center justify-between gap-1.5 md:gap-2 pt-0.5">
                <button
                  type="button"
                  onClick={() =>
                    activeOffer
                      ? onOpenProduct(activeOffer.id)
                      : onQuickItemShortcut(card.query)
                  }
                  className="inline-flex min-h-[44px] items-center gap-1 text-xs font-semibold text-[var(--gb-brand)] hover:underline whitespace-nowrap"
                >
                  <span>{activeOffer ? 'View deal' : 'Cheapest price'}</span>
                  <ArrowRight className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => onQuickItemShortcut(card.query)}
                  className="hidden md:inline-flex min-h-[44px] items-center gap-1 px-1 text-xs font-medium text-[var(--gb-text-muted)] hover:text-[var(--gb-text)] whitespace-nowrap"
                >
                  <Search className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Compare</span>
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {seasonalSlides.length > 1 && (
        <div aria-hidden="true" className="flex items-center gap-1 px-0.5">
          {seasonalSlides.map((slide, idx) => {
            const isCurrent = idx === clampedSeasonalIdx;
            const isSameSection = activeSeasonalSlide?.rowId === slide.rowId;
            return (
              <span
                key={slide.key}
                className={`h-1.5 flex-1 rounded-full transition-colors ${
                  isCurrent
                    ? 'bg-[var(--gb-brand)]'
                    : isSameSection
                      ? 'bg-[var(--gb-brand-soft)]'
                      : 'bg-[var(--gb-surface-alt)]'
                }`}
              />
            );
          })}
        </div>
      )}
    </section>
  );
}
