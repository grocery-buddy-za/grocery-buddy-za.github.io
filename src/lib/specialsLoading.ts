import {getShopFreshness, getShopInfo} from './format';
import type {CategoryKey, IndexedProduct, ShopKey, ShopMeta} from '../types/grocery';

export interface ShopCatalogueStatus {
  itemCount: number;
  validUntil: string;
  ended: boolean;
  hasNoCurrent: boolean;
  expiringSoon: boolean;
  label: string;
  status: 'active' | 'ended' | 'empty' | 'unknown';
}

/**
 * Derive a shop's availability strictly from its metadata (`validUntil` and `itemCount`),
 * never from the number of items currently loaded in memory.
 */
export function getShopCatalogueStatus(
  meta: ShopMeta | undefined,
  todayOverride?: string
): ShopCatalogueStatus {
  if (!meta) {
    return {
      itemCount: 0,
      validUntil: '',
      ended: false,
      hasNoCurrent: false,
      expiringSoon: false,
      label: 'Current specials',
      status: 'unknown',
    };
  }
  const itemCount =
    typeof meta.itemCount === 'number' && Number.isFinite(meta.itemCount)
      ? Math.max(0, meta.itemCount)
      : 0;
  const fresh = getShopFreshness(meta, null, todayOverride);
  const ended = fresh.ended;
  const hasNoCurrent = ended || itemCount === 0;
  const status = ended ? 'ended' : itemCount === 0 ? 'empty' : 'active';
  return {
    itemCount,
    validUntil: fresh.validUntil,
    ended,
    hasNoCurrent,
    expiringSoon: fresh.expiringSoon,
    label: fresh.label,
    status,
  };
}

export interface SpecialsLoadViewInput {
  catalogueStatus: 'loading' | 'ready' | 'error';
  catalogueLength: number;
  fullCatalogueLoaded: boolean;
  isLoadingFullCatalogue: boolean;
  fullCatalogueError: string | null;
  selectedShop: 'all' | ShopKey;
  selectedShopLoaded: boolean;
  isLoadingSelectedShop: boolean;
  selectedShopError: string | null;
  selectedCategory?: CategoryKey;
  selectedCategoryLoaded?: boolean;
  isLoadingSelectedCategory?: boolean;
  selectedCategoryError?: string | null;
  filteredCount: number;
}

export type SpecialsDisplayState = 'skeleton' | 'error' | 'empty' | 'results';

/**
 * Decide what the Specials results area should render.
 * Guarantees that while the full catalogue (or selected shop) isn't loaded,
 * we show a loading skeleton (or a Retry error card on failure) — never a false empty state.
 */
export function resolveSpecialsDisplayState(
  input: SpecialsLoadViewInput
): SpecialsDisplayState {
  const {
    catalogueStatus,
    catalogueLength,
    fullCatalogueLoaded,
    isLoadingFullCatalogue,
    fullCatalogueError,
    selectedShop,
    selectedShopLoaded,
    isLoadingSelectedShop,
    selectedShopError,
    selectedCategory,
    selectedCategoryLoaded = false,
    isLoadingSelectedCategory = false,
    selectedCategoryError = null,
    filteredCount,
  } = input;

  // Whole-catalogue boot failure with nothing to show
  if (catalogueStatus === 'error' && catalogueLength === 0) {
    return 'error';
  }

  // Whole-catalogue boot still running (only tiny seed in memory)
  if (catalogueStatus === 'loading' && !fullCatalogueLoaded && !selectedShopLoaded) {
    return 'skeleton';
  }

  if (selectedShop !== 'all') {
    const isDeferred = Boolean(getShopInfo(selectedShop).deferred);
    const shopReady = isDeferred
      ? selectedShopLoaded
      : fullCatalogueLoaded || selectedShopLoaded;
    if (!shopReady) {
      if (selectedShopError || (!isDeferred && fullCatalogueError && !isLoadingSelectedShop)) {
        return 'error';
      }
      return 'skeleton';
    }
    if (filteredCount > 0) return 'results';
    return 'empty';
  }

  // Opening a specific aisle without the full index: wait for its catalogue-cat-*.json chunk
  if (selectedCategory && selectedCategory !== 'all' && !fullCatalogueLoaded) {
    if (!selectedCategoryLoaded) {
      if (selectedCategoryError && !isLoadingSelectedCategory) {
        return 'error';
      }
      return 'skeleton';
    }
    if (filteredCount > 0) return 'results';
    return 'empty';
  }

  // selectedShop === 'all'
  if (filteredCount > 0) {
    return 'results';
  }

  if (!fullCatalogueLoaded) {
    if (fullCatalogueError && !isLoadingFullCatalogue) {
      return 'error';
    }
    return 'skeleton';
  }

  return 'empty';
}

/**
 * True only when the full catalogue is loaded — avoids showing "New specials coming"
 * while only partial/top-specials data is in memory.
 */
export function canShowExpiredShopNotice(
  fullCatalogueLoaded: boolean,
  meta: ShopMeta | undefined,
  todayOverride?: string
): boolean {
  if (!fullCatalogueLoaded) return false;
  return getShopCatalogueStatus(meta, todayOverride).hasNoCurrent;
}

/**
 * Merge a freshly fetched per-shop index into the existing in-memory catalogue
 * without discarding items from other shops or losing embedded photos from catalogue-top.json.
 */
export function mergeShopCatalogueProducts(
  existing: IndexedProduct[],
  incoming: IndexedProduct[],
  shopKey: ShopKey
): IndexedProduct[] {
  const existingById = new Map<string, IndexedProduct>();
  const kept: IndexedProduct[] = [];
  for (const item of existing) {
    existingById.set(item.id, item);
    if (item.store !== shopKey) {
      kept.push(item);
    }
  }
  for (const item of incoming) {
    if (item.store !== shopKey) continue;
    const prev = existingById.get(item.id);
    if (prev && (!item.image_web && prev.image_web || !item.image_url && prev.image_url)) {
      kept.push({
        ...item,
        image_web: item.image_web || prev.image_web,
        image_url: item.image_url || prev.image_url,
      });
    } else {
      kept.push(item);
    }
  }
  return kept;
}
