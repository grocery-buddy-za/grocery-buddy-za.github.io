import {useCallback, useEffect, useMemo, useState} from 'react';
import {QUICK_PRESETS} from '../data/categories';
import {
  type DraftItem,
  findMatchingDraftItem,
  makeDraftId,
  needsToDraft,
  parseListTextToDraft,
  type PendingDraftDuplicate,
} from '../lib/basketEstimate';
import {buildItemAutocompleteSuggestions} from '../lib/saSuggestions';
import type {ListItem} from '../lib/voiceListParser';
import type {IndexedProduct, ListNeed} from '../types/grocery';

const DEFAULT_STARTER_PRESET_ID = 'weekly-basics';
export const BUDDY_DRAFT_STORAGE_KEY = 'gb_za_buddy_draft_v2';

export type DuplicateResolution = 'update' | 'increment' | 'separate' | 'cancel';

export function useBuddyDraft({
  needs,
  budget,
  catalogue,
  onBudgetChange,
}: {
  needs: ListNeed[];
  budget: number;
  catalogue: IndexedProduct[];
  onBudgetChange: (next: number) => void;
}) {
  const [draftItems, setDraftItems] = useState<DraftItem[]>(() => {
    if (needs.length > 0) return needsToDraft(needs);
    try {
      const raw = window.sessionStorage.getItem(BUDDY_DRAFT_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as DraftItem[];
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {
      // ignore storage errors
    }
    return [];
  });
  const [activePresetId, setActivePresetId] = useState<string | null>(null);
  const [itemInput, setItemInput] = useState('');
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [pendingDuplicates, setPendingDuplicates] = useState<PendingDraftDuplicate[]>([]);
  const [pinnedOverrides, setPinnedOverrides] = useState<Record<string, string>>({});

  useEffect(() => {
    try {
      window.sessionStorage.setItem(BUDDY_DRAFT_STORAGE_KEY, JSON.stringify(draftItems));
    } catch {
      // ignore storage errors
    }
  }, [draftItems]);

  const orderedPresets = useMemo(() => {
    const weekly = QUICK_PRESETS.find((p) => p.id === DEFAULT_STARTER_PRESET_ID);
    const rest = QUICK_PRESETS.filter((p) => p.id !== DEFAULT_STARTER_PRESET_ID);
    return weekly ? [weekly, ...rest] : QUICK_PRESETS;
  }, []);

  const itemSuggestions = useMemo(
    () => buildItemAutocompleteSuggestions(itemInput, draftItems, catalogue),
    [itemInput, draftItems, catalogue]
  );

  const addItemsToDraft = useCallback((rawText: string) => {
    const parsed = parseListTextToDraft(rawText);
    if (!parsed.length) return;
    const queued: PendingDraftDuplicate[] = [];
    setDraftItems((prev) => {
      const next = [...prev];
      for (const incoming of parsed) {
        const match = findMatchingDraftItem(next, incoming.label);
        if (!match) {
          next.push(incoming);
        } else if (match.matchType === 'exact') {
          next[match.existingIndex] = {
            ...next[match.existingIndex],
            qty: Math.min(99, next[match.existingIndex].qty + incoming.qty),
          };
        } else {
          queued.push({
            incoming,
            existingId: match.existingItem.id,
            existingLabel: match.existingItem.label,
          });
        }
      }
      return next;
    });
    if (queued.length > 0) {
      setPendingDuplicates((prev) => [...prev, ...queued]);
    }
    setActivePresetId(null);
  }, []);

  const resolvePendingDuplicate = useCallback(
    (action: DuplicateResolution) => {
      setPendingDuplicates((prevQueue) => {
        if (prevQueue.length === 0) return prevQueue;
        const [current, ...rest] = prevQueue;
        if (action !== 'cancel') {
          setDraftItems((prevItems) => {
            const idx = prevItems.findIndex((x) => x.id === current.existingId);
            if (action === 'separate' || idx < 0) {
              return [...prevItems, current.incoming];
            }
            const next = [...prevItems];
            if (action === 'update') {
              next[idx] = {
                ...next[idx],
                label: current.incoming.label,
                qty:
                  current.incoming.qty > 1
                    ? current.incoming.qty
                    : next[idx].qty,
                isCustom: current.incoming.isCustom ?? next[idx].isCustom,
              };
            } else if (action === 'increment') {
              next[idx] = {
                ...next[idx],
                qty: Math.min(99, next[idx].qty + current.incoming.qty),
              };
            }
            return next;
          });
          setActivePresetId(null);
        }
        return rest;
      });
    },
    []
  );

  const updateDraftQty = useCallback((id: string, delta: number) => {
    setDraftItems((prev) =>
      prev.map((item) => (item.id === id ? {...item, qty: item.qty + delta} : item)).filter((i) => i.qty > 0)
    );
    setActivePresetId(null);
  }, []);

  const setDraftOverride = useCallback((label: string, productId: string | null) => {
    const key = label.trim().toLowerCase();
    if (!key) return;
    setPinnedOverrides((prev) => {
      if (!productId) {
        if (!(key in prev)) return prev;
        const next = {...prev};
        delete next[key];
        return next;
      }
      return {...prev, [key]: productId};
    });
  }, []);

  const removeDraftItem = useCallback(
    (id: string) => {
      const removed = draftItems.find((item) => item.id === id);
      setDraftItems((prev) => prev.filter((item) => item.id !== id));
      if (removed) {
        const key = removed.label.trim().toLowerCase();
        setPinnedOverrides((curr) => {
          if (!(key in curr)) return curr;
          const next = {...curr};
          delete next[key];
          return next;
        });
      }
      setPendingDuplicates((prev) => prev.filter((p) => p.existingId !== id));
      setActivePresetId(null);
    },
    [draftItems]
  );

  const appendConfirmedVoiceItems = useCallback((confirmed: ListItem[]) => {
    const queued: PendingDraftDuplicate[] = [];
    setDraftItems((prev) => {
      const next = [...prev];
      confirmed.forEach((incoming, i) => {
        const cleanLabel = incoming.name.trim();
        if (!cleanLabel) return;
        const draftIncoming: DraftItem = {
          id: makeDraftId(`v${i}`),
          label: cleanLabel,
          qty: Math.max(1, Math.min(99, incoming.quantity)),
          isCustom: incoming.isCustom,
        };
        const match = findMatchingDraftItem(next, cleanLabel);
        if (!match) {
          next.push(draftIncoming);
        } else if (match.matchType === 'exact') {
          next[match.existingIndex] = {
            ...next[match.existingIndex],
            qty: Math.min(99, next[match.existingIndex].qty + draftIncoming.qty),
            isCustom: next[match.existingIndex].isCustom ?? draftIncoming.isCustom,
          };
        } else {
          queued.push({
            incoming: draftIncoming,
            existingId: match.existingItem.id,
            existingLabel: match.existingItem.label,
          });
        }
      });
      return next;
    });
    if (queued.length > 0) {
      setPendingDuplicates((prev) => [...prev, ...queued]);
    }
    setActivePresetId(null);
  }, []);

  const selectStarterPreset = useCallback(
    (presetId: string) => {
      const preset = QUICK_PRESETS.find((p) => p.id === presetId);
      if (!preset) return;
      const presetItems = parseListTextToDraft(preset.text);
      setDraftItems((prev) => {
        // Never erase a shopper's own saved/custom items — append missing starter items instead
        if (prev.length > 0 && activePresetId === null) {
          const next = [...prev];
          for (const incoming of presetItems) {
            if (!findMatchingDraftItem(next, incoming.label)) {
              next.push(incoming);
            }
          }
          return next;
        }
        return presetItems;
      });
      setActivePresetId((prevPreset) =>
        draftItems.length > 0 && prevPreset === null ? null : preset.id
      );
      if (preset.id === 'r500-month' && budget > 500) onBudgetChange(500);
    },
    [activePresetId, budget, draftItems.length, onBudgetChange]
  );

  const loadDefaultStarterPreset = useCallback(() => {
    const defaultPreset =
      QUICK_PRESETS.find((p) => p.id === DEFAULT_STARTER_PRESET_ID) || QUICK_PRESETS[0];
    if (defaultPreset) {
      setActivePresetId(defaultPreset.id);
      setDraftItems(parseListTextToDraft(defaultPreset.text));
    }
  }, []);

  const clearDraftState = useCallback(() => {
    setDraftItems([]);
    setPendingDuplicates([]);
    setPinnedOverrides({});
    setActivePresetId(null);
    setItemInput('');
    try {
      window.sessionStorage.removeItem(BUDDY_DRAFT_STORAGE_KEY);
    } catch {
      // ignore storage errors
    }
  }, []);

  return {
    draftItems,
    setDraftItems,
    activePresetId,
    setActivePresetId,
    itemInput,
    setItemInput,
    showSuggestions,
    setShowSuggestions,
    orderedPresets,
    itemSuggestions,
    pendingDuplicate: pendingDuplicates[0] ?? null,
    resolvePendingDuplicate,
    pinnedOverrides,
    setDraftOverride,
    addItemsToDraft,
    updateDraftQty,
    removeDraftItem,
    appendConfirmedVoiceItems,
    selectStarterPreset,
    loadDefaultStarterPreset,
    clearDraftState,
  };
}

