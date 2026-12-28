import {Plus, Share2, X} from 'lucide-react';
import {useEffect, useMemo} from 'react';
import {useJhbTodayIso} from '../../hooks/useJhbTodayIso';
import {filterCurrentSpecials, formatZar, getShopInfo} from '../../lib/format';
import {compareShopsForNeeds, matchShoppingList} from '../../lib/matcher';
import {
  sharedSimpleItemsToText,
  type SharedSimpleListItem,
} from '../../lib/sharedListLink';
import type {CatalogueMeta, IndexedProduct, LoyaltyCardKey} from '../../types/grocery';

interface SharedListBannerProps {
  items: SharedSimpleListItem[];
  catalogue: IndexedProduct[];
  catalogueMeta?: CatalogueMeta | null;
  ownedCards: LoyaltyCardKey[];
  catalogueStatus: 'loading' | 'ready' | 'error';
  fullCatalogueLoaded?: boolean;
  isLoadingFullCatalogue?: boolean;
  fullCatalogueError?: string | null;
  onEnsureFullCatalogue?: () => Promise<boolean>;
  onRetryFullCatalogue?: () => void;
  onAddToMyList: (rawText: string) => void;
  onDismiss: () => void;
}

export function SharedListBanner({
  items,
  catalogue,
  catalogueMeta,
  ownedCards,
  catalogueStatus,
  fullCatalogueLoaded = true,
  isLoadingFullCatalogue = false,
  fullCatalogueError = null,
  onEnsureFullCatalogue,
  onRetryFullCatalogue,
  onAddToMyList,
  onDismiss,
}: SharedListBannerProps) {
  const todayIso = useJhbTodayIso();

  useEffect(() => {
    if (items.length > 0 && !fullCatalogueLoaded) {
      void onEnsureFullCatalogue?.();
    }
  }, [items.length, fullCatalogueLoaded, onEnsureFullCatalogue]);

  const pricing = useMemo(() => {
    if (!fullCatalogueLoaded) return null;
    const activeCatalogue = filterCurrentSpecials(
      catalogue,
      catalogueMeta?.shops,
      todayIso
    );
    if (activeCatalogue.length === 0 || items.length === 0) return null;
    const rawText = sharedSimpleItemsToText(items);
    const {needs} = matchShoppingList(rawText, activeCatalogue, ownedCards);
    if (needs.length === 0) return null;
    const byId = new Map<string, IndexedProduct>();
    for (const p of activeCatalogue) byId.set(p.id, p);
    const comparison = compareShopsForNeeds(needs, byId, activeCatalogue, ownedCards);
    const bestShop =
      comparison.rows.find((r) => r.missing.length === 0) ||
      comparison.rows[0] ||
      null;
    return {
      matchedCount: needs.length,
      mixTotal: comparison.mixTotal,
      bestShop,
    };
  }, [fullCatalogueLoaded, catalogue, catalogueMeta, todayIso, items, ownedCards]);

  if (items.length === 0) return null;

  return (
    <section
      data-testid="shared-list-banner"
      aria-label="Shared grocery list"
      className="mx-auto mb-4 w-full max-w-4xl rounded-2xl border border-[var(--gb-brand)]/30 bg-[var(--gb-brand-soft)] p-4 text-[var(--gb-text)] shadow-sm"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 space-y-1">
          <p className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-[var(--gb-brand-on-soft)]">
            <Share2 className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Shared list ({items.length} item{items.length === 1 ? '' : 's'})</span>
          </p>
          <p className="text-sm font-semibold text-[var(--gb-text)]">
            {!fullCatalogueLoaded && fullCatalogueError && !isLoadingFullCatalogue
              ? fullCatalogueError
              : !fullCatalogueLoaded || catalogueStatus === 'loading'
                ? 'Checking prices...'
                : pricing?.bestShop
                  ? `Best single shop: ${getShopInfo(pricing.bestShop.store).label} (${formatZar(pricing.bestShop.total)}) · Mix: ${formatZar(pricing.mixTotal)}`
                  : 'Ready to add to your shopping list — no sign-in needed.'}
          </p>
          {!fullCatalogueLoaded && fullCatalogueError && !isLoadingFullCatalogue && onRetryFullCatalogue && (
            <button
              type="button"
              onClick={onRetryFullCatalogue}
              className="mt-1 inline-flex min-h-[44px] items-center rounded-xl bg-[var(--gb-surface)] px-3.5 text-xs font-semibold text-[var(--gb-text)] border border-[var(--gb-border)]"
            >
              Retry
            </button>
          )}
        </div>
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Dismiss shared list banner"
          className="inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-xl text-[var(--gb-text-secondary)] hover:bg-[var(--gb-surface)]/70"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      <ul className="mt-3 flex flex-wrap gap-2">
        {items.slice(0, 12).map((item) => (
          <li
            key={item.name}
            className="rounded-lg bg-[var(--gb-surface)] px-2.5 py-1 text-xs font-medium text-[var(--gb-text)] border border-[var(--gb-border)]"
          >
            {item.qty > 1 ? `${item.qty}× ` : ''}
            {item.name}
          </li>
        ))}
        {items.length > 12 && (
          <li className="rounded-lg bg-[var(--gb-surface)] px-2.5 py-1 text-xs text-[var(--gb-text-muted)] border border-[var(--gb-border)]">
            +{items.length - 12} more
          </li>
        )}
      </ul>

      <div className="mt-3 flex flex-wrap items-center gap-2">
        <button
          type="button"
          data-testid="shared-list-add-btn"
          onClick={() => onAddToMyList(sharedSimpleItemsToText(items))}
          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[var(--gb-brand)] px-4 text-xs font-bold text-[var(--gb-surface)] hover:opacity-95"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          <span>Add to my list</span>
        </button>
      </div>
    </section>
  );
}
