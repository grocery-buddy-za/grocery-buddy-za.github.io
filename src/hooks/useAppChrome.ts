import {useCallback, useEffect, useState} from 'react';
import type {FeedbackPrefill} from '../components/FeedbackSection';
import {getApiJson, subscribeColdStartStatus, warmUpBackend} from '../lib/api';
import {formatZar, getShopInfo} from '../lib/format';
import {getSingleUnitPrice, indexCatalogue} from '../lib/matcher';
import type {PersistedAppState} from '../lib/offlineDb';
import {applyNotFoundSeoMetadata, applySeoMetadata} from '../lib/seo';
import type {TillSlipSelection} from '../lib/tillSlipPicker';
import type {
  AppView,
  CatalogueMeta,
  IndexedProduct,
  LoyaltyCardKey,
  RawCataloguePayload,
} from '../types/grocery';

export const VIEW_STORAGE_KEY = 'gb_za_active_view';
const QUICK_QUERY_STORAGE_KEY = 'gb_za_quick_query';
const UNIT_PRICES_STORAGE_KEY = 'gb_za_show_unit_prices';
const LARGE_TEXT_STORAGE_KEY = 'gb_za_large_text_v1';

function readLargeText(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.localStorage.getItem(LARGE_TEXT_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

export function buildSlipPreviewProducts(selection: TillSlipSelection) {
  const fullName = selection.sizeLabel
    ? `${selection.productName} ${selection.sizeLabel}`
    : selection.productName;
  const shopsPayload = {} as RawCataloguePayload['shops'];
  for (const row of selection.stores) {
    shopsPayload[row.store] = {
      validFrom: '',
      validUntil: selection.validUntil || '',
      items: [
        {
          name: fullName,
          price: row.price,
          validUntil: selection.validUntil || undefined,
          image: selection.image,
          image_web: selection.imageWeb,
          image_url: selection.imageUrl,
          fallbackImage: selection.fallbackImage,
        },
      ],
    };
  }
  const indexed = indexCatalogue(
    {v: 2, updated: selection.updatedDate || '', shops: shopsPayload},
    selection.isExample ? 'seed' : 'cache',
    Date.now()
  );
  const firstStore = selection.stores[0]?.store;
  const primary = indexed.products.find((p) => p.store === firstStore) || indexed.products[0];
  return primary ? {productId: primary.id, products: indexed.products} : null;
}

export function buildWrongPricePrefill(
  prod: IndexedProduct,
  page: AppView,
  ownedCards: LoyaltyCardKey[],
  catalogueMeta: CatalogueMeta | null
): FeedbackPrefill {
  const shopLabel = getShopInfo(prod.store).label;
  const priceLabel = formatZar(getSingleUnitPrice(prod, ownedCards));
  const effectiveValid = prod.validUntil || catalogueMeta?.shops[prod.store]?.validUntil || '';
  return {
    key: Date.now(),
    category: 'tile_issue',
    page,
    summary: `Wrong price: ${shopLabel} — ${prod.name} (${priceLabel})`,
    details: [
      `Store: ${shopLabel}`,
      `Product: ${prod.name}`,
      `Displayed price: ${priceLabel}`,
      effectiveValid ? `Listed valid until: ${effectiveValid}` : null,
      'What is the actual shelf price or issue?',
    ]
      .filter(Boolean)
      .join('\n'),
  };
}

export function useAppChrome({
  view,
  notFoundRoute,
  appState,
  anyModalOpen,
}: {
  view: AppView;
  notFoundRoute: boolean;
  appState: PersistedAppState;
  anyModalOpen: boolean;
}) {
  const [backendWaking, setBackendWaking] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [mapsQuotaExceeded, setMapsQuotaExceeded] = useState(false);
  const [mapsApiKey, setMapsApiKey] = useState(() =>
    String(import.meta.env.VITE_GOOGLE_MAPS_API_KEY || '').trim()
  );
  const [quickItemQuery, setQuickItemQuery] = useState(() => {
    try {
      return window.sessionStorage.getItem(QUICK_QUERY_STORAGE_KEY) || '';
    } catch {
      return '';
    }
  });
  const [showUnitPrices, setShowUnitPrices] = useState(() => {
    try {
      const saved = window.localStorage.getItem(UNIT_PRICES_STORAGE_KEY);
      return saved === null ? true : saved === '1';
    } catch {
      return true;
    }
  });
  const [largeText, setLargeText] = useState(() => readLargeText());

  const notify = useCallback((msg: string) => setToastMessage(msg), []);

  const toggleUnitPrices = useCallback(() => {
    setShowUnitPrices((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(UNIT_PRICES_STORAGE_KEY, next ? '1' : '0');
      } catch {
        // ignore storage errors
      }
      return next;
    });
  }, []);

  useEffect(() => {
    if (view === 'signin') return;
    try {
      window.sessionStorage.setItem(VIEW_STORAGE_KEY, view);
      window.localStorage.setItem(VIEW_STORAGE_KEY, view);
    } catch {
      // ignore
    }
  }, [view]);

  useEffect(() => {
    try {
      window.sessionStorage.setItem(QUICK_QUERY_STORAGE_KEY, quickItemQuery);
    } catch {
      // ignore
    }
  }, [quickItemQuery]);

  useEffect(() => {
    if (notFoundRoute) applyNotFoundSeoMetadata();
    else applySeoMetadata(view);
  }, [view, notFoundRoute]);

  useEffect(() => {
    const unsubscribe = subscribeColdStartStatus(setBackendWaking);
    const timer = window.setTimeout(() => warmUpBackend(), 600);
    return () => {
      unsubscribe();
      window.clearTimeout(timer);
    };
  }, []);

  useEffect(() => {
    if (!toastMessage) return;
    const timer = setTimeout(() => setToastMessage(null), 2800);
    return () => clearTimeout(timer);
  }, [toastMessage]);

  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle('dark', appState.theme === 'dark');
    root.classList.toggle('gb-large-text', largeText);
    try {
      if (largeText) window.localStorage.setItem(LARGE_TEXT_STORAGE_KEY, '1');
      else window.localStorage.removeItem(LARGE_TEXT_STORAGE_KEY);
    } catch {
      // ignore
    }
    root.lang = `${appState.language || 'en'}-ZA`;
  }, [appState.theme, appState.language, largeText]);

  useEffect(() => {
    const onQuotaExceeded = () => setMapsQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', onQuotaExceeded);
    return () => window.removeEventListener('gmp-quota-exceeded', onQuotaExceeded);
  }, []);

  useEffect(() => {
    if (mapsApiKey) return;
    let active = true;
    getApiJson<{apiKey?: string}>('/api/maps-config')
      .then((res) => {
        if (active && res?.apiKey) setMapsApiKey(res.apiKey.trim());
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [mapsApiKey]);

  useEffect(() => {
    if (!anyModalOpen) return;
    const html = document.documentElement;
    const body = document.body;
    const prevHtmlOverflow = html.style.overflow;
    const prevBodyOverflow = body.style.overflow;
    html.style.overflow = 'hidden';
    body.style.overflow = 'hidden';
    return () => {
      html.style.overflow = prevHtmlOverflow;
      body.style.overflow = prevBodyOverflow;
    };
  }, [anyModalOpen]);

  return {
    backendWaking,
    toastMessage,
    notify,
    mapsQuotaExceeded,
    mapsApiKey,
    quickItemQuery,
    setQuickItemQuery,
    showUnitPrices,
    toggleUnitPrices,
    largeText,
    setLargeText,
  };
}
