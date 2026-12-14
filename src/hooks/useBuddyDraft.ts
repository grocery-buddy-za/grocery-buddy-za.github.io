import {useCallback, useEffect, useMemo, useState} from 'react';
import {QUICK_PRESETS} from '../data/categories';
import {
  type DraftItem,
  makeDraftId,
  needsToDraft,
  parseListTextToDraft,
} from '../lib/basketEstimate';
import {buildItemAutocompleteSuggestions} from '../lib/saSuggestions';
import type {ListItem} from '../lib/voiceListParser';
import type {IndexedProduct, ListNeed} from '../types/grocery';

const DEFAULT_STARTER_PRESET_ID = 'weekly-basics';
export const BUDDY_DRAFT_STORAGE_KEY = 'gb_za_buddy_draft_v2';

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
    setDraftItems((prev) => {
      const next = [...prev];
      for (const incoming of parsed) {
        const idx = next.findIndex((x) => x.label.toLowerCase() === incoming.label.toLowerCase());
        if (idx >= 0) next[idx] = {...next[idx], qty: Math.min(99, next[idx].qty + incoming.qty)};
        else next.push(incoming);
      }
      return next;
    });
    setActivePresetId(null);
  }, []);

  const updateDraftQty = useCallback((id: string, delta: number) => {
    setDraftItems((prev) =>
      prev.map((item) => (item.id === id ? {...item, qty: item.qty + delta} : item)).filter((i) => i.qty > 0)
    );
    setActivePresetId(null);
  }, []);

  const removeDraftItem = useCallback((id: string) => {
    setDraftItems((prev) => prev.filter((item) => item.id !== id));
    setActivePresetId(null);
  }, []);

  const appendConfirmedVoiceItems = useCallback((confirmed: ListItem[]) => {
    setDraftItems((prev) => {
      const next = [...prev];
      confirmed.forEach((incoming, i) => {
        const cleanLabel = incoming.name.trim();
        if (!cleanLabel) return;
        const idx = next.findIndex((x) => x.label.toLowerCase() === cleanLabel.toLowerCase());
        if (idx >= 0) {
          next[idx] = {
            ...next[idx],
            qty: Math.min(99, next[idx].qty + incoming.quantity),
            isCustom: next[idx].isCustom ?? incoming.isCustom,
          };
        } else {
          next.push({
            id: makeDraftId(`v${i}`),
            label: cleanLabel,
            qty: Math.max(1, Math.min(99, incoming.quantity)),
            isCustom: incoming.isCustom,
          });
        }
      });
      return next;
    });
    setActivePresetId(null);
  }, []);

  const selectStarterPreset = useCallback(
    (presetId: string) => {
      const preset = QUICK_PRESETS.find((p) => p.id === presetId);
      if (!preset) return;
      setActivePresetId(preset.id);
      setDraftItems(parseListTextToDraft(preset.text));
      if (preset.id === 'r500-month' && budget > 500) onBudgetChange(500);
    },
    [budget, onBudgetChange]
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
    addItemsToDraft,
    updateDraftQty,
    removeDraftItem,
    appendConfirmedVoiceItems,
    selectStarterPreset,
    loadDefaultStarterPreset,
    clearDraftState,
  };
}
