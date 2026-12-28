import {useEffect, useMemo, useRef, useState} from 'react';
import {isItemOnSpecial, isVatZeroRatedItem} from '../lib/saShopper';
import {
  buildAutocompleteSuggestions,
  buildCompactSearchIndex,
  extractAutocompleteBrands,
  filterCompactSearchIndex,
  MAX_AUTOCOMPLETE_SUGGESTIONS,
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
  const [workerFailed, setWorkerFailed] = useState(false);
  const [workerMatchedIds, setWorkerMatchedIds] = useState<string[] | null>(null);
  const [workerSuggestions, setWorkerSuggestions] = useState<SearchSuggestion[]>([]);

  const compactIndex = useMemo(
    () =>
      buildCompactSearchIndex(catalogue, {
        isOnSpecial: isItemOnSpecial,
        isVatZero: isVatZeroRatedItem,
      }),
    [catalogue]
  );

  const fallbackBrands = useMemo(
    () => (workerFailed || typeof Worker === 'undefined' ? extractAutocompleteBrands(compactIndex) : []),
    [compactIndex, workerFailed]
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
    worker.postMessage({type: 'index', items: compactIndex});
  }, [compactIndex, workerFailed]);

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
    if (!workerFailed && workerReady && workerMatchedIds !== null) return null;
    const ids = filterCompactSearchIndex(query, compactIndex, filters);
    const suggestions = activeSuggestionQuery.trim()
      ? buildAutocompleteSuggestions(
          activeSuggestionQuery,
          compactIndex,
          fallbackBrands,
          MAX_AUTOCOMPLETE_SUGGESTIONS
        )
      : [];
    return {ids, suggestions};
  }, [workerFailed, workerReady, workerMatchedIds, query, activeSuggestionQuery, compactIndex, filters, fallbackBrands]);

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
