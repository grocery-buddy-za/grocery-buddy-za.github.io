import {useCallback, useEffect, useMemo, useState} from 'react';
import {
  buildDraftMatchMapFromLabels,
  computeDraftBasketEstimate,
  type DraftItem,
  type DraftItemMatch,
} from '../lib/basketEstimate';
import {filterCurrentSpecials, formatZar} from '../lib/format';
import {useJhbTodayIso} from './useJhbTodayIso';
import {computeBasketSplit, findWatchlistMatches} from '../lib/insights';
import {
  searchSingleItemComparison,
  type SingleItemSortMode,
  sortSingleItemOffersByMode,
} from '../lib/matcher';
import {trackEvent} from '../lib/analytics';
import {encodeSharedListLink} from '../lib/sharedListLink';
import {buildShareFooterLine} from '../lib/shareLinks';
import type {
  CatalogueMeta,
  CustomListItem,
  IndexedProduct,
  ListNeed,
  LoyaltyCardKey,
  ShopComparisonRow,
  ShopMode,
  WatchedItem,
} from '../types/grocery';

export function useBuddyComparison({
  activeListName,
  budget,
  mode,
  needs,
  order,
  customItems,
  draftItems,
  pinnedOverrides,
  spent,
  singleQuery,
  singleSortMode,
  catalogue,
  catalogueMeta,
  byId,
  ownedCards,
  costPerExtraStore,
  watchedItems,
  comparison,
  fullCatalogueLoaded = true,
  onNotify,
}: {
  activeListName: string;
  budget: number;
  mode: ShopMode;
  needs: ListNeed[];
  order: Record<string, number>;
  customItems: CustomListItem[];
  draftItems: DraftItem[];
  pinnedOverrides?: Record<string, string>;
  spent: number;
  singleQuery: string;
  singleSortMode: SingleItemSortMode;
  catalogue: IndexedProduct[];
  catalogueMeta: CatalogueMeta | null;
  byId: Map<string, IndexedProduct>;
  ownedCards: LoyaltyCardKey[];
  costPerExtraStore: number;
  watchedItems: WatchedItem[];
  comparison: {mixTotal: number; rows: ShopComparisonRow[]};
  fullCatalogueLoaded?: boolean;
  onNotify: (msg: string) => void;
}) {
  const [shareUrl, setShareUrl] = useState('');
  const [copiedShareLink, setCopiedShareLink] = useState(false);
  const todayIso = useJhbTodayIso();
  const activeCatalogue = useMemo(
    () => filterCurrentSpecials(catalogue, catalogueMeta?.shops, todayIso),
    [catalogue, catalogueMeta, todayIso]
  );

  const hasShareableItems =
    needs.length > 0 || customItems.length > 0 || draftItems.length > 0;

  const simpleShareItems = useMemo(() => {
    if (needs.length > 0 || customItems.length > 0) {
      return [
        ...needs.map((n) => ({name: n.raw || n.need, qty: n.qty || 1})),
        ...customItems.map((c) => ({name: c.name, qty: c.qty || 1})),
      ];
    }
    return draftItems.map((d) => ({name: d.label, qty: d.qty || 1}));
  }, [customItems, draftItems, needs]);

  useEffect(() => {
    let cancelled = false;
    if (!hasShareableItems) {
      setShareUrl('');
      return;
    }
    void encodeSharedListLink(simpleShareItems).then((encoded) => {
      if (!cancelled) setShareUrl(encoded.url);
    });
    return () => {
      cancelled = true;
    };
  }, [hasShareableItems, simpleShareItems]);

  const handleCopyShareableLink = useCallback(async () => {
    if (!hasShareableItems) {
      onNotify('Add at least one item to your grocery list first.');
      return;
    }
    try {
      const encoded = await encodeSharedListLink(simpleShareItems);
      const url = encoded.url;
      if (!url) {
        onNotify('List is too large for a share link. Try sharing fewer items.');
        return;
      }
      if (navigator.clipboard?.writeText) await navigator.clipboard.writeText(url);
      setShareUrl(url);
      setCopiedShareLink(true);
      trackEvent('list_shared');
      onNotify(
        encoded.oversized
          ? `Share link copied (first ${encoded.includedCount} items fit in link limit).`
          : 'Share list link copied — paste it into WhatsApp!'
      );
      window.setTimeout(() => setCopiedShareLink(false), 2400);
    } catch {
      onNotify('Could not copy link automatically. Please try again.');
    }
  }, [hasShareableItems, onNotify, simpleShareItems]);

  const whatsappShareHref = useMemo(() => {
    if (!shareUrl) return '#';
    const itemCount = needs.length + customItems.length;
    const summaryLabel =
      itemCount > 0
        ? `${activeListName} (${itemCount} item${itemCount === 1 ? '' : 's'}${spent > 0 ? ` · est. ${formatZar(spent)}` : ''})`
        : activeListName;
    return `https://wa.me/?text=${encodeURIComponent(`Check out my Grocery Buddy ZA list — ${summaryLabel}:\n${shareUrl}\n${buildShareFooterLine('list')}`)}`;
  }, [activeListName, customItems.length, needs.length, shareUrl, spent]);

  const singleResult = useMemo(
    () => searchSingleItemComparison(singleQuery, activeCatalogue, ownedCards),
    [singleQuery, activeCatalogue, ownedCards]
  );
  const sortedSingleResult = useMemo(
    () =>
      singleResult
        ? sortSingleItemOffersByMode(singleResult, singleSortMode, ownedCards)
        : null,
    [singleResult, singleSortMode, ownedCards]
  );

  const draftLabelSignature = useMemo(() => {
    const seen = new Set<string>();
    for (const item of draftItems) {
      const k = item.label.trim().toLowerCase();
      if (k) seen.add(k);
    }
    return [...seen].sort().join('\n');
  }, [draftItems]);

  const pinnedSignature = useMemo(() => {
    if (!pinnedOverrides) return '';
    return Object.entries(pinnedOverrides)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([k, v]) => `${k}=${v}`)
      .join('\n');
  }, [pinnedOverrides]);

  const draftMatchMap = useMemo(() => {
    if (!fullCatalogueLoaded) return new Map<string, DraftItemMatch>();
    const labels = draftLabelSignature ? draftLabelSignature.split('\n') : [];
    return buildDraftMatchMapFromLabels(
      labels,
      activeCatalogue,
      ownedCards,
      true,
      pinnedOverrides
    );
  }, [
    draftLabelSignature,
    activeCatalogue,
    ownedCards,
    fullCatalogueLoaded,
    pinnedSignature,
    pinnedOverrides,
  ]);

  const draftPriceMap = useMemo(() => {
    const prices = new Map<string, number>();
    for (const [k, match] of draftMatchMap.entries()) {
      prices.set(k, match.unitPrice);
    }
    return prices;
  }, [draftMatchMap]);

  const draftEstimate = useMemo(
    () => computeDraftBasketEstimate(draftItems, draftPriceMap),
    [draftItems, draftPriceMap]
  );

  const bestSingleShop = useMemo(
    () => comparison.rows.find((r) => r.missing.length === 0) || null,
    [comparison.rows]
  );
  const bestOneStopWithSubs = useMemo(() => {
    const candidates = comparison.rows.filter(
      (r) => r.totalNeeds > 0 && r.substitutes.length >= r.missing.length
    );
    if (!candidates.length) return null;
    return [...candidates].sort((a, b) => a.totalWithSubstitutes - b.totalWithSubstitutes)[0];
  }, [comparison.rows]);
  const primaryOneStop = bestSingleShop || bestOneStopWithSubs;

  const basketSplit = useMemo(
    () => computeBasketSplit(needs, byId, ownedCards, costPerExtraStore),
    [needs, byId, ownedCards, costPerExtraStore]
  );
  const watchlistMatches = useMemo(
    () => findWatchlistMatches(watchedItems, activeCatalogue, ownedCards, catalogueMeta, todayIso),
    [watchedItems, activeCatalogue, ownedCards, catalogueMeta, todayIso]
  );

  return {
    shareUrl,
    copiedShareLink,
    whatsappShareHref,
    handleCopyShareableLink,
    sortedSingleResult,
    draftMatchMap,
    draftPriceMap,
    draftEstimate,
    bestSingleShop,
    bestOneStopWithSubs,
    primaryOneStop,
    basketSplit,
    watchlistMatches,
  };
}
