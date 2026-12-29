import {useEffect, useMemo, useRef, useState} from 'react';
import {isItemOnSpecial, isVatZeroRatedItem} from '../lib/saShopper';
import {
  buildAutocompleteSuggestions,
  buildCompactSearchIndex,
  extractAutocompleteBrands,
  filterCompactSearchIndex,
  MAX_AUTOCOMPLETE_SUGGESTIONS,
  type RawSearchIndexInput,
  type SearchSuggestion,
  type WorkerSearchFilters,
} from '../lib/specialsSearch';
import type {IndexedProduct} from '../types/grocery';

export interface SpecialsWorkerSearchResult {
  matchedIds: string[] | null;
  suggestions: SearchSuggestion[];
  workerActive: boolean;
}

export function useSpecialsSearchWorker({
  catalogue,
  query,
  suggestionQuery,
  filters,
}: {
  catalogue: IndexedProduct[];
  query: string;
  suggestionQuery?: string;
  filters: WorkerSearchFilters;
}): SpecialsWorkerSearchResult {
  const activeSuggestionQuery = suggestionQuery ?? query;
  const workerRef = useRef<Worker | null>(null);
  const reqIdRef = useRef(0);
  const [workerReady, setWorkerReady] = useState(false);
  const [workerFailed, setWorkerFailed] = useState(
    () => typeof Worker === 'undefined'
  );
  const [workerMatchedIds, setWorkerMatchedIds] = useState<string[] | null>(null);
  const [workerSuggestions, setWorkerSuggestions] = useState<SearchSuggestion[]>([]);

  // Only build the full search index and VAT flags on the main thread when
  // Web Workers are unavailable or fail to start.
  const fallbackIndex = useMemo(() => {
    if (!workerFailed) return null;
    return buildCompactSearchIndex(catalogue, {
      isOnSpecial: isItemOnSpecial,
      isVatZero: isVatZeroRatedItem,
    });
  }, [catalogue, workerFailed]);

  const fallbackBrands = useMemo(
    () => (fallbackIndex ? extractAutocompleteBrands(fallbackIndex) : []),
    [fallbackIndex]
  );

  useEffect(() => {
    if (typeof Worker === 'undefined') {
      setWorkerFailed(true);
      return;
    }
    try {
      const worker = new Worker(
        new URL('../workers/specialsSearch.worker.ts', import.meta.url),
        {type: 'module'}
      );
      workerRef.current = worker;
      worker.onmessage = (event: MessageEvent) => {
        const msg = event.data as
          | {type: 'indexed'}
          | {type: 'result'; reqId: number; ids: string[]; suggestions: SearchSuggestion[]};
        if (!msg) return;
        if (msg.type === 'indexed') {
          setWorkerReady(true);
          return;
        }
        if (msg.type === 'result' && msg.reqId === reqIdRef.current) {
          setWorkerMatchedIds(msg.ids);
          setWorkerSuggestions(msg.suggestions);
        }
      };
      worker.onerror = () => {
        setWorkerFailed(true);
        setWorkerReady(false);
      };
      return () => {
        worker.terminate();
        workerRef.current = null;
      };
    } catch {
      setWorkerFailed(true);
    }
  }, []);

  useEffect(() => {
    const worker = workerRef.current;
    if (!worker || workerFailed) return;
    setWorkerReady(false);
    const rawItems: RawSearchIndexInput[] = new Array(catalogue.length);
    for (let i = 0; i < catalogue.length; i++) {
      const p = catalogue[i];
      rawItems[i] = {
        id: p.id,
        name: p.name,
        lowerName: p.lowerName,
        store: p.store,
        category: p.category,
        aisleKey: p.aisleKey,
        onSpecial: isItemOnSpecial(p),
        isCombo: p.combo.isCombo,
        validUntil: p.validUntil || '',
        ...(p.eans && p.eans.length > 0 ? {eans: p.eans} : {}),
      };
    }
    worker.postMessage({type: 'index-raw', items: rawItems});
  }, [catalogue, workerFailed]);

  useEffect(() => {
    const worker = workerRef.current;
    if (!worker || !workerReady || workerFailed) return;
    const reqId = ++reqIdRef.current;
    worker.postMessage({
      type: 'search',
      reqId,
      query,
      suggestionQuery: activeSuggestionQuery,
      filters,
      suggestionLimit: MAX_AUTOCOMPLETE_SUGGESTIONS,
    });
  }, [workerReady, workerFailed, query, activeSuggestionQuery, filters]);

  const fallbackResult = useMemo(() => {
    if (!workerFailed || !fallbackIndex) return null;
    const ids = filterCompactSearchIndex(query, fallbackIndex, filters);
    const suggestions = activeSuggestionQuery.trim()
      ? buildAutocompleteSuggestions(
          activeSuggestionQuery,
          fallbackIndex,
          fallbackBrands,
          MAX_AUTOCOMPLETE_SUGGESTIONS
        )
      : [];
    return {ids, suggestions};
  }, [workerFailed, fallbackIndex, query, activeSuggestionQuery, filters, fallbackBrands]);

  if (fallbackResult) {
    return {
      matchedIds: fallbackResult.ids,
      suggestions: fallbackResult.suggestions,
      workerActive: false,
    };
  }

  return {
    matchedIds: workerMatchedIds,
    suggestions: activeSuggestionQuery.trim() ? workerSuggestions : [],
    workerActive: true,
  };
}
