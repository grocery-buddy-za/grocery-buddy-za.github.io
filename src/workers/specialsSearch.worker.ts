import {isVatZeroRatedItem} from '../lib/saShopper';
import {
  buildAutocompleteSuggestions,
  buildCompactSearchIndexFromRaw,
  extractAutocompleteBrands,
  filterCompactSearchIndex,
  type CompactSearchRow,
  type RawSearchIndexInput,
  type SearchSuggestion,
  type WorkerSearchFilters,
} from '../lib/specialsSearch';

type WorkerRequest =
  | {type: 'index'; items: CompactSearchRow[]}
  | {type: 'index-raw'; items: RawSearchIndexInput[]}
  | {
      type: 'search';
      reqId: number;
      query: string;
      suggestionQuery?: string;
      filters: WorkerSearchFilters;
      suggestionLimit?: number;
    };

type WorkerResponse =
  | {type: 'indexed'; count: number}
  | {type: 'result'; reqId: number; ids: string[]; suggestions: SearchSuggestion[]};

let indexedRows: CompactSearchRow[] = [];
let indexedBrands: string[] = [];

self.onmessage = (event: MessageEvent<WorkerRequest>) => {
  const msg = event.data;
  if (!msg) return;

  if (msg.type === 'index-raw') {
    const rawItems = Array.isArray(msg.items) ? msg.items : [];
    indexedRows = buildCompactSearchIndexFromRaw(rawItems, isVatZeroRatedItem);
    indexedBrands = extractAutocompleteBrands(indexedRows);
    const reply: WorkerResponse = {type: 'indexed', count: indexedRows.length};
    self.postMessage(reply);
    return;
  }

  if (msg.type === 'index') {
    indexedRows = Array.isArray(msg.items) ? msg.items : [];
    indexedBrands = extractAutocompleteBrands(indexedRows);
    const reply: WorkerResponse = {type: 'indexed', count: indexedRows.length};
    self.postMessage(reply);
    return;
  }

  if (msg.type === 'search') {
    const ids = filterCompactSearchIndex(msg.query, indexedRows, msg.filters);
    const suggestQ = msg.suggestionQuery ?? msg.query;
    const suggestions = suggestQ.trim()
      ? buildAutocompleteSuggestions(
          suggestQ,
          indexedRows,
          indexedBrands,
          msg.suggestionLimit ?? 5
        )
      : [];
    const reply: WorkerResponse = {
      type: 'result',
      reqId: msg.reqId,
      ids,
      suggestions,
    };
    self.postMessage(reply);
  }
};
