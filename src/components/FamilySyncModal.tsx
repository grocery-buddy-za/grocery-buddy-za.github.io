import {
  Check,
  Cloud,
  Copy,
  Download,
  RefreshCw,
  Share2,
  ShieldCheck,
  Users,
  X,
} from 'lucide-react';
import {useEffect, useState} from 'react';
import {
  generateFamilyCode,
  isLegacyFamilyCode,
  sanitizeFamilyCode,
} from '../lib/familyCode';
import {
  auth,
  loadFamilyListFromCloud,
  saveFamilyListToCloud,
} from '../lib/firebase';
import type {GoogleUser} from '../lib/google';
import {t} from '../lib/i18n';
import {
  decodePortableSyncState,
  encodePortableSyncState,
  type PersistedAppState,
} from '../lib/offlineDb';
import {buildShareFooterLine} from '../lib/shareLinks';
import type {FamilyListRecord, LanguageCode} from '../types/grocery';
import type {LegalTab} from './LegalModal';

interface FamilySyncModalProps {
  open: boolean;
  language?: LanguageCode;
  onClose: () => void;
  appState: PersistedAppState;
  user: GoogleUser | null;
  onApplyFamilyList: (record: FamilyListRecord) => void;
  onImportFullState: (partial: Partial<PersistedAppState>) => void;
  onOpenLegal?: (tab: LegalTab) => void;
  onNotify: (msg: string) => void;
}

export function FamilySyncModal({
  open,
  language = 'en',
  onClose,
  appState,
  user,
  onApplyFamilyList,
  onImportFullState,
  onOpenLegal,
  onNotify,
}: FamilySyncModalProps) {
  const [tab, setTab] = useState<'family' | 'account'>('family');
  const [joinCode, setJoinCode] = useState(appState.familyCode || '');
  const [familyName, setFamilyName] = useState('Family Weekly Groceries');
  const [busy, setBusy] = useState(false);
  const [syncInput, setSyncInput] = useState('');
  const [copiedLabel, setCopiedLabel] = useState<string | null>(null);
  const [legacyListRecord, setLegacyListRecord] = useState<FamilyListRecord | null>(null);
  const [upgradedNotice, setUpgradedNotice] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !busy) {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, busy, onClose]);

  useEffect(() => {
    let active = true;
    const currentCode = appState.familyCode;
    if (!open || !currentCode || !isLegacyFamilyCode(currentCode) || !auth.currentUser?.uid) {
      setLegacyListRecord(null);
      return;
    }
    loadFamilyListFromCloud(currentCode)
      .then((rec) => {
        if (!active) return;
        setLegacyListRecord(rec);
        if (rec?.name) setFamilyName(rec.name);
      })
      .catch(() => {
        if (active) setLegacyListRecord(null);
      });
    return () => {
      active = false;
    };
  }, [open, appState.familyCode, user?.email]);

  if (!open) return null;

  const isLegacyOwner = Boolean(
    appState.familyCode &&
      isLegacyFamilyCode(appState.familyCode) &&
      auth.currentUser?.uid &&
      legacyListRecord?.ownerUid === auth.currentUser.uid
  );

  const copyText = async (text: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedLabel(label);
      setTimeout(() => setCopiedLabel(null), 2000);
      onNotify(`${label} copied`);
    } catch {
      onNotify('Copy failed — select text manually');
    }
  };

  const buildStaticFamilyUrl = (code: string) => {
    const portable = encodePortableSyncState({
      ...appState,
      familyCode: code,
    });
    const base = `${window.location.origin}${window.location.pathname}`;
    return `${base}?family=${encodeURIComponent(code)}#sync=${portable}`;
  };

  const handleCreateOrPushFamily = async () => {
    const existingCode = appState.familyCode;
    let desiredCode: string;
    if (existingCode) {
      const sanitized = sanitizeFamilyCode(existingCode);
      if (!sanitized) {
        onNotify(t(language, 'family_invalid_code'));
        return;
      }
      desiredCode = sanitized;
    } else {
      desiredCode = generateFamilyCode();
    }

    setBusy(true);
    const localRecord: FamilyListRecord = {
      code: desiredCode,
      name: familyName.trim() || 'Family Grocery List',
      updatedAt: Date.now(),
      budget: appState.budget,
      mode: appState.mode,
      needs: appState.needs,
      order: appState.order,
      customItems: appState.customItems,
    };

    try {
      const uid = auth.currentUser?.uid;
      if (!uid) {
        onApplyFamilyList(localRecord);
        setJoinCode(localRecord.code);
        onNotify(
          `Family link ready (${localRecord.code}) — sign in with Google to sync codes to cloud`
        );
        return;
      }
      const saved = await saveFamilyListToCloud(uid, localRecord);
      onApplyFamilyList(saved);
      setJoinCode(saved.code);
      onNotify(`Shared family list ${saved.code} synced to cloud!`);
    } catch (err) {
      const msg =
        err instanceof Error && err.message.trim()
          ? err.message
          : t(language, 'family_save_failed');
      onNotify(msg);
    } finally {
      setBusy(false);
    }
  };

  const handleUpgradeLegacyCode = async () => {
    const uid = auth.currentUser?.uid;
    const oldCode = appState.familyCode;
    if (!uid || !oldCode || !isLegacyOwner) return;

    setBusy(true);
    const newCode = generateFamilyCode();
    const migratedRecord: FamilyListRecord = {
      code: newCode,
      name: (legacyListRecord?.name || familyName || 'Family Grocery List').trim(),
      updatedAt: Date.now(),
      budget: appState.budget,
      mode: appState.mode,
      needs: appState.needs,
      order: appState.order,
      customItems: appState.customItems,
    };

    try {
      const saved = await saveFamilyListToCloud(uid, migratedRecord);
      onApplyFamilyList(saved);
      setJoinCode(saved.code);
      setLegacyListRecord(null);
      setUpgradedNotice(
        t(language, 'family_legacy_upgraded_banner').replace('{code}', saved.code)
      );
      onNotify(
        t(language, 'family_legacy_upgraded_msg')
          .replace('{code}', saved.code)
          .replace('{oldCode}', oldCode)
      );
    } catch (err) {
      const msg =
        err instanceof Error && err.message.trim()
          ? err.message
          : t(language, 'family_save_failed');
      onNotify(msg);
    } finally {
      setBusy(false);
    }
  };

  const handleJoinFamily = async () => {
    const clean = sanitizeFamilyCode(joinCode);
    if (!clean) {
      onNotify(t(language, 'family_invalid_code'));
      return;
    }
    if (!auth.currentUser?.uid) {
      onNotify(
        'Sign in with Google to load family codes from cloud, or paste a shared transfer link.'
      );
      return;
    }
    setBusy(true);
    try {
      const record = await loadFamilyListFromCloud(clean);
      if (record) {
        onApplyFamilyList(record);
        onNotify(`Joined family list ${record.code}!`);
        onClose();
      } else {
        onNotify(`No family list found for code ${clean}. Check the code or paste a share link.`);
      }
    } catch {
      onNotify(
        'Could not load that family code right now. Ask your family member to send the WhatsApp share link.'
      );
    } finally {
      setBusy(false);
    }
  };

  const portableSyncCode = encodePortableSyncState(appState);
  const portableSyncUrl = `${window.location.origin}${window.location.pathname}#sync=${portableSyncCode}`;

  const handleImportSyncCode = () => {
    const decoded = decodePortableSyncState(syncInput);
    if (!decoded) {
      onNotify('Invalid sync code or link');
      return;
    }
    onImportFullState(decoded);
    setSyncInput('');
    onNotify('Lists & pantry synced onto this phone!');
    onClose();
  };

  const activeFamilyUrl = appState.familyCode
    ? buildStaticFamilyUrl(appState.familyCode)
    : '';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="family-sync-title"
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 p-0 sm:p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-t-2xl sm:rounded-2xl bg-white dark:bg-zinc-900 p-5 sm:p-6 shadow-2xl"
      >
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-orange-50 dark:bg-orange-950/50 text-orange-700 dark:text-orange-300">
              {tab === 'family' ? (
                <Users className="h-5 w-5" aria-hidden="true" />
              ) : (
                <Cloud className="h-5 w-5" aria-hidden="true" />
              )}
            </div>
            <div>
              <h2
                id="family-sync-title"
                className="text-base font-bold text-zinc-900 dark:text-zinc-100"
              >
                Shared Family Lists &amp; Sync
              </h2>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                Share a grocery list or move your pantry to another phone
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Tab switch */}
        <div className="mt-4 flex rounded-xl bg-zinc-100 dark:bg-zinc-800 p-1">
          <button
            type="button"
            onClick={() => setTab('family')}
            className={`flex-1 min-h-[44px] rounded-lg text-xs font-semibold transition-colors ${
              tab === 'family'
                ? 'bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 shadow-xs'
                : 'text-zinc-600 dark:text-zinc-400'
            }`}
          >
            Shared Family List
          </button>
          <button
            type="button"
            onClick={() => setTab('account')}
            className={`flex-1 min-h-[44px] rounded-lg text-xs font-semibold transition-colors ${
              tab === 'account'
                ? 'bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 shadow-xs'
                : 'text-zinc-600 dark:text-zinc-400'
            }`}
          >
            Cross-Phone Sync
          </button>
        </div>

        {tab === 'family' ? (
          <div className="mt-4 space-y-4">
            <div className="rounded-xl bg-zinc-50 dark:bg-zinc-950/60 p-4 space-y-3">
              <p className="text-xs font-semibold text-zinc-800 dark:text-zinc-200">
                {appState.familyCode
                  ? `Active family code: ${appState.familyCode}`
                  : 'Create a shared list for your household'}
              </p>
              {!appState.familyCode && (
                <input
                  type="text"
                  value={familyName}
                  onChange={(e) => setFamilyName(e.target.value)}
                  placeholder="List name (e.g. Shabangu Weekly Shop)"
                  aria-label="Family list name"
                  className="min-h-[44px] w-full rounded-xl bg-white dark:bg-zinc-900 px-3 text-base text-zinc-900 dark:text-zinc-100 shadow-[0_1px_2px_rgba(15,23,42,0.05)] focus:ring-2 focus:ring-orange-600/40 focus:outline-none"
                />
              )}
              {upgradedNotice && (
                <div className="rounded-xl bg-emerald-50 dark:bg-emerald-950/40 px-3 py-2 text-xs text-emerald-800 dark:text-emerald-200">
                  {upgradedNotice}
                </div>
              )}
              <button
                type="button"
                disabled={busy}
                onClick={handleCreateOrPushFamily}
                className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-orange-700 px-4 text-xs font-semibold text-white hover:bg-orange-800 disabled:opacity-50"
              >
                {busy ? (
                  <RefreshCw className="h-4 w-4 animate-spin" />
                ) : (
                  <Share2 className="h-4 w-4" />
                )}
                <span>
                  {appState.familyCode
                    ? 'Push latest updates to family list'
                    : 'Generate shareable family list'}
                </span>
              </button>

              {activeFamilyUrl && (
                <div className="pt-2 space-y-2">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => copyText(activeFamilyUrl, 'Family link')}
                      className="flex-1 inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-white dark:bg-zinc-900 px-3 text-xs font-semibold text-zinc-800 dark:text-zinc-200 shadow-[0_1px_2px_rgba(15,23,42,0.05)] hover:bg-zinc-100 dark:hover:bg-zinc-800"
                    >
                      {copiedLabel === 'Family link' ? (
                        <Check className="h-3.5 w-3.5 text-emerald-600" />
                      ) : (
                        <Copy className="h-3.5 w-3.5" />
                      )}
                      <span>Copy share link</span>
                    </button>
                    <a
                      href={`https://wa.me/?text=${encodeURIComponent(
                        `Here is our Grocery Buddy ZA family list (${appState.familyCode}): ${activeFamilyUrl}\n${buildShareFooterLine('list')}`
                      )}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex-1 inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-emerald-700 px-3 text-xs font-semibold text-white hover:bg-emerald-800"
                    >
                      <span>Share on WhatsApp</span>
                    </a>
                  </div>
                </div>
              )}

              {isLegacyOwner && (
                <div className="pt-2 space-y-2">
                  <p className="text-xs text-zinc-600 dark:text-zinc-400">
                    {t(language, 'family_legacy_upgrade_hint')}
                  </p>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={handleUpgradeLegacyCode}
                    className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-zinc-900 dark:bg-zinc-100 px-4 text-xs font-semibold text-white dark:text-zinc-900 hover:opacity-90 disabled:opacity-50"
                  >
                    <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                    <span>{t(language, 'family_legacy_upgrade_btn')}</span>
                  </button>
                </div>
              )}
            </div>

            <div className="rounded-xl bg-zinc-50 dark:bg-zinc-950/60 p-4 space-y-2.5">
              <label
                htmlFor="family-join-code"
                className="block text-xs font-semibold text-zinc-800 dark:text-zinc-200"
              >
                Or join with a family code
              </label>
              <div className="flex flex-wrap sm:flex-nowrap gap-2">
                <input
                  id="family-join-code"
                  type="text"
                  value={joinCode}
                  onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                  placeholder="FAM-XXXXXXXXXXXX"
                  className="min-h-[44px] min-w-0 flex-1 rounded-xl bg-white dark:bg-zinc-900 px-3 font-mono text-base uppercase text-zinc-900 dark:text-zinc-100 shadow-[0_1px_2px_rgba(15,23,42,0.05)] focus:ring-2 focus:ring-orange-600/40 focus:outline-none"
                />
                <button
                  type="button"
                  disabled={busy || !joinCode.trim()}
                  onClick={handleJoinFamily}
                  className="min-h-[44px] shrink-0 whitespace-nowrap rounded-xl bg-zinc-900 dark:bg-zinc-100 px-4 text-xs font-semibold text-white dark:text-zinc-900 disabled:opacity-50"
                >
                  Load list
                </button>
              </div>
            </div>
          </div>
        ) : (
          <div className="mt-4 space-y-4">
            <div className="rounded-xl bg-zinc-50 dark:bg-zinc-950/60 p-4 text-xs text-zinc-600 dark:text-zinc-300 space-y-1.5">
              <p className="font-semibold text-zinc-900 dark:text-zinc-100">
                {user
                  ? `Signed in as ${user.name || user.email}`
                  : 'Sign in with Google or use a Transfer Sync Link'}
              </p>
              <p>
                When signed in with Google, your saved lists, loyalty cards,
                pantry, watchlist, and monthly savings sync automatically to
                Cloud Firestore across devices. You can also copy a Transfer Link
                below to move everything onto another phone offline.
              </p>
              <div className="pt-2 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => copyText(portableSyncUrl, 'Transfer link')}
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-orange-700 px-3.5 text-xs font-semibold text-white hover:bg-orange-800"
                >
                  <Copy className="h-3.5 w-3.5" />
                  <span>Copy transfer link for other phone</span>
                </button>
                <button
                  type="button"
                  onClick={() => copyText(portableSyncCode, 'Sync code')}
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-white dark:bg-zinc-900 px-3 text-xs font-semibold text-zinc-800 dark:text-zinc-200 shadow-[0_1px_2px_rgba(15,23,42,0.05)] hover:bg-zinc-100 dark:hover:bg-zinc-800"
                >
                  <span>Copy backup code</span>
                </button>
              </div>
            </div>

            <div className="rounded-xl bg-zinc-50 dark:bg-zinc-950/60 p-4 space-y-2.5">
              <label
                htmlFor="import-sync-code"
                className="block text-xs font-semibold text-zinc-800 dark:text-zinc-200"
              >
                Restore from another phone&apos;s transfer link or code
              </label>
              <textarea
                id="import-sync-code"
                rows={2}
                value={syncInput}
                onChange={(e) => setSyncInput(e.target.value)}
                placeholder="Paste sync code or #sync=... link here"
                className="w-full rounded-xl bg-white dark:bg-zinc-900 p-2.5 font-mono text-base text-zinc-900 dark:text-zinc-100 shadow-[0_1px_2px_rgba(15,23,42,0.05)] focus:ring-2 focus:ring-orange-600/40 focus:outline-none"
              />
              <button
                type="button"
                disabled={!syncInput.trim()}
                onClick={handleImportSyncCode}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-zinc-900 dark:bg-zinc-100 px-4 text-xs font-semibold text-white dark:text-zinc-900 disabled:opacity-50"
              >
                <Download className="h-3.5 w-3.5" />
                <span>Import lists &amp; pantry</span>
              </button>
            </div>
          </div>
        )}
        {onOpenLegal && (
          <div className="mt-4 pt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-zinc-500 dark:text-zinc-400">
            <span>Synced data follows POPIA minimisation rules.</span>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenLegal('privacy');
                }}
                className="inline-flex min-h-[44px] items-center px-1.5 font-medium text-zinc-700 dark:text-zinc-300 underline underline-offset-2 hover:text-orange-700 dark:hover:text-orange-300"
              >
                Privacy Policy
              </button>
              <span aria-hidden="true">·</span>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenLegal('terms');
                }}
                className="inline-flex min-h-[44px] items-center px-1.5 font-medium text-zinc-700 dark:text-zinc-300 underline underline-offset-2 hover:text-orange-700 dark:hover:text-orange-300"
              >
                Terms of Service
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
