import {type ChangeEvent, useCallback, useRef, useState} from 'react';
import {postAiJson} from '../lib/api';
import {trackEvent} from '../lib/analytics';
import {downscaleImageToJpegDataUrl} from '../lib/imageDownscale';
import {
  buildListPhotoItems,
  validateListPhotoResponse,
} from '../lib/listPhotoParse';
import type {ListItem} from '../lib/voiceListParser';
import type {IndexedProduct} from '../types/grocery';

const PHOTO_CONSENT_STORAGE_KEY = 'gb_list_photo_consent_v1';

function readPhotoConsent(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.localStorage.getItem(PHOTO_CONSENT_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

function writePhotoConsent(): void {
  try {
    window.localStorage.setItem(PHOTO_CONSENT_STORAGE_KEY, '1');
  } catch {
    // ignore storage quota errors
  }
}

export function useListPhotoSnap(catalogue: IndexedProduct[]) {
  const [hasConsented, setHasConsented] = useState<boolean>(() => readPhotoConsent());
  const [consentPromptOpen, setConsentPromptOpen] = useState(false);
  const [isParsing, setIsParsing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [confirmItems, setConfirmItems] = useState<ListItem[]>([]);
  const [skippedLines, setSkippedLines] = useState<string[]>([]);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const catalogueRef = useRef(catalogue);
  catalogueRef.current = catalogue;

  const triggerSnapClick = useCallback(() => {
    setError(null);
    if (!hasConsented) {
      setConsentPromptOpen(true);
      return;
    }
    fileInputRef.current?.click();
  }, [hasConsented]);

  const confirmConsentAndOpenPicker = useCallback(() => {
    writePhotoConsent();
    setHasConsented(true);
    setConsentPromptOpen(false);
    setError(null);
    fileInputRef.current?.click();
  }, []);

  const dismissConsentPrompt = useCallback(() => {
    setConsentPromptOpen(false);
  }, []);

  const handleFileChange = useCallback(async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setError(null);
    setIsParsing(true);
    let imageDataUrl: string | null = null;
    try {
      imageDataUrl = await downscaleImageToJpegDataUrl(file, 1600, 0.82);
      const raw = await postAiJson<unknown>('/api/list-photo-parse', {imageDataUrl});
      // Release image buffer immediately after parsing
      imageDataUrl = null;

      const validated = validateListPhotoResponse(raw);
      if (!validated.ok) {
        throw new Error(
          'Could not read items from that photo. Please try a clearer picture or enter your items manually.'
        );
      }

      const built = buildListPhotoItems(validated.items, catalogueRef.current);
      if (built.listItems.length === 0) {
        const msg =
          built.skipped.length > 0
            ? `Only non-grocery items were found (${built.skipped.join(', ')}). Please snap a grocery list or add items manually.`
            : 'No grocery items were found in that photo. Try better lighting or type your items manually.';
        setError(msg);
        return;
      }

      setSkippedLines(built.skipped);
      setConfirmItems(built.listItems);
      setConfirmOpen(true);
      trackEvent('photo_list_used');
    } catch (err) {
      imageDataUrl = null;
      const rawMessage = err instanceof Error ? err.message : '';
      const friendly =
        rawMessage && rawMessage.length < 180
          ? rawMessage
          : 'Photo list scanning is unavailable right now. Please add your items manually.';
      setError(friendly);
    } finally {
      imageDataUrl = null;
      setIsParsing(false);
    }
  }, []);

  const closeConfirm = useCallback(() => {
    setConfirmOpen(false);
  }, []);

  const resetConfirm = useCallback(() => {
    setConfirmOpen(false);
    setConfirmItems([]);
    setSkippedLines([]);
  }, []);

  return {
    fileInputRef,
    hasConsented,
    consentPromptOpen,
    isParsing,
    error,
    setError,
    confirmOpen,
    confirmItems,
    setConfirmItems,
    skippedLines,
    triggerSnapClick,
    confirmConsentAndOpenPicker,
    dismissConsentPrompt,
    handleFileChange,
    closeConfirm,
    resetConfirm,
  };
}
