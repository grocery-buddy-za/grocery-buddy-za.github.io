import {useCallback, useEffect, useMemo, useState} from 'react';
import {
  buildDraftPriceMapFromLabels,
  computeDraftBasketEstimate,
  type DraftItem,
  draftToSearchString,
} from '../lib/basketEstimate';
import {formatZar} from '../lib/format';
import {computeBasketSplit, findWatchlistMatches} from '../lib/insights';
import {
  searchSingleItemComparison,
  type SingleItemSortMode,
  sortSingleItemOffersByMode,
} from '../lib/matcher';
import {buildCompressedListShareUrl} from '../lib/offlineDb';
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
  onNotify,
}: {
  activeListName: string;
  budget: number;
  mode: ShopMode;
  needs: ListNeed[];
  order: Record<string, number>;
  customItems: CustomListItem[];
  draftItems: DraftItem[];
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
  onNotify: (msg: string) => void;
}) {
  const [shareUrl, setShareUrl] = useState('');
  const [copiedShareLink, setCopiedShareLink] = useState(false);

  const hasShareableItems =
    needs.length > 0 || customItems.length > 0 || draftItems.length > 0;

  useEffect(() => {
    let cancelled = false;
    if (!hasShareableItems) {
      setShareUrl('');
      return;
    }
    const rawDraft = needs.length === 0 ? draftToSearchString(draftItems) : undefined;
    void buildCompressedListShareUrl({
      listName: activeListName,
      budget,
      mode,
      needs,
      order,
      customItems,
      rawText: rawDraft,
    }).then((url) => {
      if (!cancelled) setShareUrl(url);
    });
    return () => {
      cancelled = true;
    };
  }, [activeListName, budget, customItems, draftItems, hasShareableItems, mode, needs, order]);

  const handleCopyShareableLink = useCallback(async () => {
    if (!hasShareableItems) {
      onNotify('Add at least one item to your grocery list first.');
      return;
    }
    try {
      const rawDraft = needs.length === 0 ? draftToSearchString(draftItems) : undefined;
      const url =
        shareUrl ||
        (await buildCompressedListShareUrl({
          listName: activeListName,
          budget,
          mode,
          needs,
          order,
          customItems,
          rawText: rawDraft,
        }));
      if (navigator.clipboard?.writeText) await navigator.clipboard.writeText(url);
      setShareUrl(url);
      setCopiedShareLink(true);
      onNotify('Shareable link copied — paste it into WhatsApp!');
      window.setTimeout(() => setCopiedShareLink(false), 2400);
    } catch {
      onNotify('Could not copy link automatically. Please try again.');
    }
  }, [activeListName, budget, customItems, draftItems, hasShareableItems, mode, needs, onNotify, order, shareUrl]);

  const whatsappShareHref = useMemo(() => {
    if (!shareUrl) return '#';
    const itemCount = needs.length + customItems.length;
    const summaryLabel =
      itemCount > 0
        ? `${activeListName} (${itemCount} item${itemCount === 1 ? '' : 's'}${spent > 0 ? ` · est. ${formatZar(spent)}` : ''})`
        : activeListName;
    return `https://wa.me/?text=${encodeURIComponent(`Check out my Grocery Buddy ZA list — ${summaryLabel}:\n${shareUrl}`)}`;
  }, [activeListName, customItems.length, needs.length, shareUrl, spent]);

  const singleResult = useMemo(
    () => searchSingleItemComparison(singleQuery, catalogue, ownedCards),
    [singleQuery, catalogue, ownedCards]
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

  const draftPriceMap = useMemo(() => {
    const labels = draftLabelSignature ? draftLabelSignature.split('\n') : [];
    return buildDraftPriceMapFromLabels(labels, catalogue, ownedCards);
  }, [draftLabelSignature, catalogue, ownedCards]);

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
    () => findWatchlistMatches(watchedItems, catalogue, ownedCards, catalogueMeta),
    [watchedItems, catalogue, ownedCards, catalogueMeta]
  );

  return {
    shareUrl,
    copiedShareLink,
    whatsappShareHref,
    handleCopyShareableLink,
    sortedSingleResult,
    draftPriceMap,
    draftEstimate,
    bestSingleShop,
    bestOneStopWithSubs,
    primaryOneStop,
    basketSplit,
    watchlistMatches,
  };
}
