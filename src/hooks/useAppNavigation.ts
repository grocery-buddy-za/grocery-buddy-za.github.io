import {useCallback, useEffect, useRef, useState} from 'react';
import type {LegalTab} from '../components/LegalModal';
import {parseValidAppView} from '../lib/authHelpers';
import type {AppView, CategoryKey, IndexedProduct} from '../types/grocery';

export interface AppHistoryState {
  view: AppView;
  productId?: string | null;
  familySync?: boolean;
  legalTab?: LegalTab | null;
}

export function useAppNavigation({
  view,
  setView,
  isContentRoute,
  isImageFinderRoute,
  byId,
  loadCategoryChunk,
  ensureFullCatalogue,
}: {
  view: AppView;
  setView: (next: AppView) => void;
  isContentRoute: boolean;
  isImageFinderRoute: boolean;
  byId: Map<string, IndexedProduct>;
  loadCategoryChunk: (cat: CategoryKey) => Promise<void>;
  ensureFullCatalogue?: () => Promise<boolean>;
}) {
  const [openProductId, setOpenProductId] = useState<string | null>(null);
  const [familySyncOpen, setFamilySyncOpen] = useState(false);
  const [legalTab, setLegalTab] = useState<LegalTab | null>(() => {
    const param = new URLSearchParams(window.location.search).get('legal');
    if (param === 'about' || param === 'terms' || param === 'privacy' || param === 'disclaimers') {
      return param;
    }
    const hash = window.location.hash.replace(/^#/, '').toLowerCase();
    if (hash === 'about' || hash === 'terms' || hash === 'privacy' || hash === 'disclaimers') {
      return hash;
    }
    return null;
  });

  const viewRef = useRef(view);
  viewRef.current = view;
  const openProductIdRef = useRef(openProductId);
  openProductIdRef.current = openProductId;
  const familySyncOpenRef = useRef(familySyncOpen);
  familySyncOpenRef.current = familySyncOpen;

  useEffect(() => {
    if (isContentRoute || isImageFinderRoute) return;
    const url = new URL(window.location.href);
    url.searchParams.set('view', view);
    const initialState: AppHistoryState = {view, ...(legalTab ? {legalTab} : {})};
    window.history.replaceState(initialState, '', url.pathname + url.search + url.hash);

    const onPopState = (e: PopStateEvent) => {
      const st = (e.state as AppHistoryState | null) ?? null;
      const stateView = parseValidAppView(st?.view ?? null);
      const urlParams = new URLSearchParams(window.location.search);
      const paramView = parseValidAppView(urlParams.get('view'));
      setView(stateView || paramView || 'buddy');
      setOpenProductId(st?.productId ?? null);
      setFamilySyncOpen(Boolean(st?.familySync));
      const nextLegal = st?.legalTab ?? urlParams.get('legal');
      if (
        nextLegal === 'about' ||
        nextLegal === 'terms' ||
        nextLegal === 'privacy' ||
        nextLegal === 'disclaimers'
      ) {
        setLegalTab(nextLegal);
      } else {
        setLegalTab(null);
      }
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const pushViewHistory = useCallback((nextView: AppView) => {
    const url = new URL(window.location.href);
    url.searchParams.set('view', nextView);
    window.history.pushState(
      {view: nextView} satisfies AppHistoryState,
      '',
      url.pathname + url.search + url.hash
    );
  }, []);

  const handleOpenProduct = useCallback(
    (id: string) => {
      const prod = byId.get(id);
      if (prod?.category) void loadCategoryChunk(prod.category);
      else void ensureFullCatalogue?.();
      const nextState: AppHistoryState = {view: viewRef.current, productId: id};
      if (openProductIdRef.current) {
        window.history.replaceState(nextState, '', window.location.href);
      } else {
        window.history.pushState(nextState, '', window.location.href);
      }
      setOpenProductId(id);
    },
    [byId, loadCategoryChunk, ensureFullCatalogue]
  );

  const handleCloseProduct = useCallback(() => {
    const st = (window.history.state as AppHistoryState | null) ?? null;
    if (st?.productId) {
      window.history.back();
      return;
    }
    setOpenProductId(null);
  }, []);

  const clearOpenProductDirect = useCallback(() => {
    const st = (window.history.state as AppHistoryState | null) ?? null;
    if (st?.productId) {
      window.history.replaceState(
        {view: viewRef.current} satisfies AppHistoryState,
        '',
        window.location.href
      );
    }
    setOpenProductId(null);
  }, []);

  const handleOpenFamilySync = useCallback(() => {
    const st = (window.history.state as AppHistoryState | null) ?? null;
    if (!st?.familySync) {
      window.history.pushState(
        {view: viewRef.current, familySync: true} satisfies AppHistoryState,
        '',
        window.location.href
      );
    }
    setFamilySyncOpen(true);
  }, []);

  const handleCloseFamilySync = useCallback(() => {
    const st = (window.history.state as AppHistoryState | null) ?? null;
    if (st?.familySync) {
      window.history.back();
      return;
    }
    setFamilySyncOpen(false);
  }, []);

  const handleOpenLegal = useCallback((tab: LegalTab) => {
    const st = (window.history.state as AppHistoryState | null) ?? null;
    const nextState: AppHistoryState = {
      view: viewRef.current,
      familySync: familySyncOpenRef.current,
      legalTab: tab,
    };
    if (st?.legalTab) window.history.replaceState(nextState, '', window.location.href);
    else window.history.pushState(nextState, '', window.location.href);
    setLegalTab(tab);
  }, []);

  const handleCloseLegal = useCallback(() => {
    const st = (window.history.state as AppHistoryState | null) ?? null;
    if (st?.legalTab) {
      window.history.back();
      return;
    }
    setLegalTab(null);
    const url = new URL(window.location.href);
    if (
      url.searchParams.has('legal') ||
      ['#about', '#terms', '#privacy', '#disclaimers'].includes(url.hash.toLowerCase())
    ) {
      url.searchParams.delete('legal');
      url.hash = '';
      window.history.replaceState(
        {view: viewRef.current} satisfies AppHistoryState,
        '',
        url.pathname + url.search
      );
    }
  }, []);

  return {
    viewRef,
    openProductId,
    setOpenProductId,
    familySyncOpen,
    setFamilySyncOpen,
    legalTab,
    setLegalTab,
    pushViewHistory,
    handleOpenProduct,
    handleCloseProduct,
    clearOpenProductDirect,
    handleOpenFamilySync,
    handleCloseFamilySync,
    handleOpenLegal,
    handleCloseLegal,
  };
}
