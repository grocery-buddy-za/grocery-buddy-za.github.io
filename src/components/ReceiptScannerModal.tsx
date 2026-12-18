import {
  AlertTriangle,
  Camera,
  Check,
  Loader2,
  Plus,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import {type ChangeEvent, useMemo, useState} from 'react';
import {postAiJson} from '../lib/api';
import {formatZar, getJhbTodayIso} from '../lib/format';
import {t} from '../lib/i18n';
import {
  buildStoredReceiptSlip,
  hasLinePriceMismatch,
  matchReceiptLinesToCatalogue,
  normalizeParsedReceipt,
  normalizeReceiptProductName,
} from '../lib/personalInflation';
import type {
  IndexedProduct,
  LanguageCode,
  LoyaltyCardKey,
  ParsedReceiptSlip,
  ReceiptConsentState,
  ReceiptLineItem,
  StoredReceiptSlip,
} from '../types/grocery';
import {BottomSheet} from './ui/BottomSheet';

interface ReceiptScannerModalProps {
  open: boolean;
  onClose: () => void;
  language: LanguageCode;
  isSignedIn: boolean;
  consent: ReceiptConsentState;
  catalogue: IndexedProduct[];
  ownedCards: LoyaltyCardKey[];
  onSaveConsent: (next: ReceiptConsentState) => void;
  onSaveSlip: (slip: StoredReceiptSlip, nextConsent: ReceiptConsentState) => void;
}

const STORE_SUGGESTIONS = [
  'Checkers',
  'Pick n Pay',
  'Shoprite',
  'SPAR',
  'Woolworths',
  'Makro',
  'Dis-Chem',
  'Clicks',
];

async function downscaleImageToJpegDataUrl(file: File, maxDim = 1600): Promise<string> {
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Could not read the selected image.'));
      el.src = objectUrl;
    });

    const scale = Math.min(1, maxDim / Math.max(img.width || 1, img.height || 1));
    const width = Math.max(1, Math.round((img.width || 800) * scale));
    const height = Math.max(1, Math.round((img.height || 800) * scale));

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Image processing is unavailable in this browser.');
    ctx.drawImage(img, 0, 0, width, height);
    return canvas.toDataURL('image/jpeg', 0.82);
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export function ReceiptScannerModal({
  open,
  onClose,
  language,
  isSignedIn,
  consent,
  catalogue,
  ownedCards,
  onSaveConsent,
  onSaveSlip,
}: ReceiptScannerModalProps) {
  const [cloudOptIn, setCloudOptIn] = useState(Boolean(consent.cloudSyncConsented));
  const [parsing, setParsing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [draft, setDraft] = useState<ParsedReceiptSlip | null>(null);

  const resetDraft = () => {
    setDraft(null);
    setErrorMsg(null);
    setParsing(false);
  };

  const handleClose = () => {
    resetDraft();
    onClose();
  };

  const handleAgreeConsent = () => {
    const now = Date.now();
    onSaveConsent({
      scanConsented: true,
      scanConsentedAt: consent.scanConsentedAt || now,
      cloudSyncConsented: isSignedIn ? cloudOptIn : Boolean(consent.cloudSyncConsented),
      ...(isSignedIn && cloudOptIn ? {cloudSyncConsentedAt: now} : {}),
    });
  };

  const handleFilePicked = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setErrorMsg(null);
    setParsing(true);
    let imageDataUrl: string | null = null;
    try {
      imageDataUrl = await downscaleImageToJpegDataUrl(file, 1600);
      const raw = await postAiJson<ParsedReceiptSlip>('/api/receipt-parse', {imageDataUrl});
      // Release photo payload immediately after parse
      imageDataUrl = null;
      const normalized = normalizeParsedReceipt(raw, getJhbTodayIso());
      if (!normalized) {
        throw new Error('Could not read items from that slip. You can retry with better lighting or enter lines below.');
      }
      const matchedLines = matchReceiptLinesToCatalogue(normalized.lines, catalogue, ownedCards);
      setDraft({...normalized, branch: undefined, lines: matchedLines});
    } catch (err) {
      imageDataUrl = null;
      setErrorMsg(err instanceof Error ? err.message : 'Failed to read till slip.');
    } finally {
      imageDataUrl = null;
      setParsing(false);
    }
  };

  const handleStartManualReview = () => {
    setErrorMsg(null);
    setDraft({
      store: 'Checkers',
      date: getJhbTodayIso(),
      lines: [
        {
          id: `line-${Date.now()}`,
          name: '',
          normalisedName: '',
          qty: 1,
          unitPrice: 0,
          lineTotal: 0,
        },
      ],
      total: 0,
    });
  };

  const updateLine = (lineId: string, patch: Partial<ReceiptLineItem>) => {
    setDraft((prev) => {
      if (!prev) return prev;
      const nextLines = prev.lines.map((l) => {
        if (l.id !== lineId) return l;
        const merged = {...l, ...patch};
        const qty = Math.max(0.01, Number(merged.qty) || 1);
        const unitPrice = Math.max(0, Number(merged.unitPrice) || 0);
        const lineTotal =
          patch.lineTotal !== undefined
            ? Math.max(0, Number(patch.lineTotal) || 0)
            : patch.qty !== undefined || patch.unitPrice !== undefined
              ? Math.round(qty * unitPrice * 100) / 100
              : Math.max(0, Number(merged.lineTotal) || 0);
        return {
          ...merged,
          normalisedName: normalizeReceiptProductName(merged.name),
          qty,
          unitPrice,
          lineTotal,
          confidenceFlag: hasLinePriceMismatch(qty, unitPrice, lineTotal),
        };
      });
      const recomputed = Math.round(nextLines.reduce((s, x) => s + x.lineTotal, 0) * 100) / 100;
      return {...prev, lines: nextLines, total: recomputed};
    });
  };

  const addBlankLine = () => {
    setDraft((prev) =>
      prev
        ? {
            ...prev,
            lines: [
              ...prev.lines,
              {
                id: `line-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
                name: '',
                normalisedName: '',
                qty: 1,
                unitPrice: 0,
                lineTotal: 0,
              },
            ],
          }
        : prev
    );
  };

  const removeLine = (lineId: string) => {
    setDraft((prev) => {
      if (!prev) return prev;
      const nextLines = prev.lines.filter((l) => l.id !== lineId);
      const recomputed = Math.round(nextLines.reduce((s, x) => s + x.lineTotal, 0) * 100) / 100;
      return {...prev, lines: nextLines, total: recomputed};
    });
  };

  const flaggedCount = useMemo(
    () => (draft ? draft.lines.filter((l) => l.confidenceFlag).length : 0),
    [draft]
  );

  const handleSaveReviewedSlip = () => {
    if (!draft) return;
    const validLines = draft.lines.filter((l) => l.name.trim().length > 0 && l.lineTotal >= 0);
    if (!draft.store.trim() || validLines.length === 0) {
      setErrorMsg('Enter a store name and at least one item before saving.');
      return;
    }
    const matched = matchReceiptLinesToCatalogue(validLines, catalogue, ownedCards);
    const slip = buildStoredReceiptSlip({
      ...draft,
      branch: undefined,
      lines: matched,
    });
    const nextConsent: ReceiptConsentState = {
      scanConsented: true,
      scanConsentedAt: consent.scanConsentedAt || Date.now(),
      cloudSyncConsented: isSignedIn ? cloudOptIn : Boolean(consent.cloudSyncConsented),
      ...(isSignedIn && cloudOptIn
        ? {cloudSyncConsentedAt: consent.cloudSyncConsentedAt || Date.now()}
        : {}),
    };
    onSaveSlip(slip, nextConsent);
    handleClose();
  };

  return (
    <BottomSheet
      open={open}
      onClose={handleClose}
      titleId="receipt-scanner-title"
      title={t(language, 'slip_scanner_title')}
      subtitle={t(language, 'slip_scanner_sub')}
      maxWidthClass="sm:max-w-lg"
    >
      <div className="px-5 py-4 space-y-4">
        {!consent.scanConsented ? (
          <div data-testid="slip-consent-gate" className="space-y-4">
            <div className="rounded-2xl border border-[var(--gb-border)] bg-[var(--gb-surface-alt)] p-4 space-y-2.5">
              <div className="flex items-center gap-2 text-sm font-bold text-[var(--gb-text)]">
                <ShieldCheck className="h-4 w-4 text-[var(--gb-savings)] shrink-0" aria-hidden="true" />
                <span>{t(language, 'slip_consent_title')}</span>
              </div>
              <p className="text-xs leading-relaxed text-[var(--gb-text-secondary)]">
                {t(language, 'slip_consent_body')}
              </p>
              {isSignedIn && (
                <label className="flex min-h-[44px] items-start gap-2.5 pt-1 text-xs text-[var(--gb-text)] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={cloudOptIn}
                    onChange={(e) => setCloudOptIn(e.target.checked)}
                    className="mt-0.5 h-4 w-4 rounded accent-[var(--gb-brand)]"
                  />
                  <span>{t(language, 'slip_consent_cloud_label')}</span>
                </label>
              )}
            </div>

            <button
              type="button"
              data-testid="slip-consent-agree-btn"
              onClick={handleAgreeConsent}
              className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-[var(--gb-brand)] px-4 text-sm font-semibold text-white hover:bg-[var(--gb-brand-hover)]"
            >
              <Check className="h-4 w-4" aria-hidden="true" />
              <span>{t(language, 'slip_consent_agree')}</span>
            </button>
          </div>
        ) : !draft ? (
          <div className="space-y-4">
            <label
              data-testid="slip-file-label"
              className={`flex min-h-[128px] w-full cursor-pointer flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-[var(--gb-border)] bg-[var(--gb-surface-alt)] px-4 py-6 text-center transition-colors hover:border-[var(--gb-brand)] ${
                parsing ? 'pointer-events-none opacity-65' : ''
              }`}
            >
              {parsing ? (
                <>
                  <Loader2 className="h-7 w-7 animate-spin text-[var(--gb-brand)]" aria-hidden="true" />
                  <span className="text-sm font-semibold text-[var(--gb-text)]">
                    {t(language, 'slip_parsing')}
                  </span>
                </>
              ) : (
                <>
                  <Camera className="h-7 w-7 text-[var(--gb-brand)]" aria-hidden="true" />
                  <span className="text-sm font-semibold text-[var(--gb-text)]">
                    {t(language, 'slip_upload_label')}
                  </span>
                  <span className="text-xs text-[var(--gb-text-muted)]">
                    Image stays in memory only — discarded right after parsing
                  </span>
                </>
              )}
              <input
                type="file"
                accept="image/*"
                capture="environment"
                disabled={parsing}
                onChange={(e) => void handleFilePicked(e)}
                className="sr-only"
              />
            </label>

            {errorMsg && (
              <div
                role="alert"
                className="rounded-xl border border-[var(--gb-warning)]/40 bg-[var(--gb-warning-bg)] px-3.5 py-2.5 text-xs text-[var(--gb-warning)]"
              >
                {errorMsg}
              </div>
            )}

            <button
              type="button"
              data-testid="slip-manual-entry-btn"
              onClick={handleStartManualReview}
              className="w-full min-h-[44px] rounded-xl border border-[var(--gb-border)] bg-[var(--gb-surface)] px-4 text-xs font-semibold text-[var(--gb-text)] hover:bg-[var(--gb-surface-alt)]"
            >
              Or enter slip items manually
            </button>
          </div>
        ) : (
          <div data-testid="slip-review-form" className="space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-[var(--gb-text)]">
                {t(language, 'slip_review_title')}
              </h3>
              {flaggedCount > 0 && (
                <span className="inline-flex items-center gap-1 rounded-md bg-[var(--gb-warning-bg)] px-2 py-0.5 text-xs font-semibold text-[var(--gb-warning)]">
                  <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>
                    {flaggedCount} {t(language, 'slip_review_flag')}
                  </span>
                </span>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="block text-xs font-semibold text-[var(--gb-text-muted)]">
                  Store
                </label>
                <input
                  type="text"
                  list="gb-store-suggestions"
                  value={draft.store}
                  onChange={(e) => setDraft({...draft, store: e.target.value})}
                  className="min-h-[44px] w-full rounded-xl border border-[var(--gb-border)] bg-[var(--gb-surface-alt)] px-3 text-sm font-semibold text-[var(--gb-text)]"
                />
                <datalist id="gb-store-suggestions">
                  {STORE_SUGGESTIONS.map((s) => (
                    <option key={s} value={s} />
                  ))}
                </datalist>
              </div>
              <div className="space-y-1">
                <label className="block text-xs font-semibold text-[var(--gb-text-muted)]">
                  Date
                </label>
                <input
                  type="date"
                  value={draft.date}
                  onChange={(e) => setDraft({...draft, date: e.target.value})}
                  className="min-h-[44px] w-full rounded-xl border border-[var(--gb-border)] bg-[var(--gb-surface-alt)] px-3 text-sm font-semibold text-[var(--gb-text)] tabular-nums"
                />
              </div>
            </div>

            <div className="space-y-2 max-h-[38vh] overflow-y-auto pr-0.5">
              {draft.lines.map((line) => (
                <div
                  key={line.id}
                  className={`rounded-xl border p-2.5 space-y-2 ${
                    line.confidenceFlag
                      ? 'border-[var(--gb-warning)]/60 bg-[var(--gb-warning-bg)]/40'
                      : 'border-[var(--gb-border)] bg-[var(--gb-surface-alt)]'
                  }`}
                >
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      value={line.name}
                      placeholder="Item name"
                      onChange={(e) => updateLine(line.id, {name: e.target.value})}
                      className="min-h-[40px] flex-1 rounded-lg border border-[var(--gb-border)] bg-[var(--gb-surface)] px-2.5 text-xs font-semibold text-[var(--gb-text)]"
                    />
                    <button
                      type="button"
                      onClick={() => removeLine(line.id)}
                      aria-label="Remove line"
                      className="flex h-10 w-10 items-center justify-center rounded-lg text-[var(--gb-text-muted)] hover:text-[var(--gb-danger)]"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    <div>
                      <span className="block text-xs text-[var(--gb-text-muted)]">Qty</span>
                      <input
                        type="number"
                        min={0.1}
                        step={0.5}
                        value={line.qty}
                        onChange={(e) => updateLine(line.id, {qty: Number(e.target.value)})}
                        className="min-h-[38px] w-full rounded-lg border border-[var(--gb-border)] bg-[var(--gb-surface)] px-2 text-xs font-mono tabular-nums"
                      />
                    </div>
                    <div>
                      <span className="block text-xs text-[var(--gb-text-muted)]">Unit R</span>
                      <input
                        type="number"
                        min={0}
                        step={0.01}
                        value={line.unitPrice}
                        onChange={(e) => updateLine(line.id, {unitPrice: Number(e.target.value)})}
                        className="min-h-[38px] w-full rounded-lg border border-[var(--gb-border)] bg-[var(--gb-surface)] px-2 text-xs font-mono tabular-nums"
                      />
                    </div>
                    <div>
                      <span className="block text-xs text-[var(--gb-text-muted)]">Total R</span>
                      <input
                        type="number"
                        min={0}
                        step={0.01}
                        value={line.lineTotal}
                        onChange={(e) => updateLine(line.id, {lineTotal: Number(e.target.value)})}
                        className="min-h-[38px] w-full rounded-lg border border-[var(--gb-border)] bg-[var(--gb-surface)] px-2 text-xs font-mono font-bold tabular-nums"
                      />
                    </div>
                  </div>
                  {line.matchedProductName && (
                    <p className="text-xs font-medium text-[var(--gb-savings)] truncate">
                      Matched: {line.matchedProductName}
                    </p>
                  )}
                </div>
              ))}
            </div>

            <button
              type="button"
              onClick={addBlankLine}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[var(--gb-border)] px-3 text-xs font-semibold text-[var(--gb-text)]"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Add line item</span>
            </button>

            <div className="flex items-center justify-between border-t border-[var(--gb-border)] pt-3">
              <span className="text-xs font-semibold text-[var(--gb-text-muted)]">Slip total</span>
              <span className="gb-price text-lg font-bold text-[var(--gb-text)] tabular-nums">
                {formatZar(draft.total)}
              </span>
            </div>

            {isSignedIn && (
              <label className="flex min-h-[44px] items-center gap-2 text-xs text-[var(--gb-text-secondary)] cursor-pointer">
                <input
                  type="checkbox"
                  checked={cloudOptIn}
                  onChange={(e) => setCloudOptIn(e.target.checked)}
                  className="h-4 w-4 rounded accent-[var(--gb-brand)]"
                />
                <span>{t(language, 'slip_consent_cloud_label')}</span>
              </label>
            )}

            {errorMsg && (
              <p className="text-xs font-medium text-[var(--gb-danger)]">{errorMsg}</p>
            )}

            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={resetDraft}
                className="min-h-[44px] rounded-xl border border-[var(--gb-border)] px-4 text-xs font-semibold text-[var(--gb-text)]"
              >
                Retake
              </button>
              <button
                type="button"
                data-testid="slip-save-btn"
                onClick={handleSaveReviewedSlip}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[var(--gb-brand)] px-5 text-xs font-semibold text-white hover:bg-[var(--gb-brand-hover)]"
              >
                <Check className="h-4 w-4" aria-hidden="true" />
                <span>{t(language, 'slip_save_btn')}</span>
              </button>
            </div>
          </div>
        )}
      </div>
    </BottomSheet>
  );
}
