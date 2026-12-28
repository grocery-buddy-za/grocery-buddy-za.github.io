import {Loader2} from 'lucide-react';
import {useEffect, useState} from 'react';
import type {GoogleUser} from '../lib/google';

interface SignOutConfirmModalProps {
  open: boolean;
  user: GoogleUser | null;
  onCancel: () => void;
  onConfirm: (removeFromDevice: boolean) => Promise<void> | void;
}

export function SignOutConfirmModal({
  open,
  user,
  onCancel,
  onConfirm,
}: SignOutConfirmModalProps) {
  const [removeFromDevice, setRemoveFromDevice] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open) return;
    setRemoveFromDevice(false);
    setSubmitting(false);
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !submitting) onCancel();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onCancel, submitting]);

  if (!open) return null;

  const accountLabel = user?.email || user?.name;

  const handleConfirm = async () => {
    if (submitting) return;
    setSubmitting(true);
    try {
      await onConfirm(removeFromDevice);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-black/60 backdrop-blur-xs p-4"
      onClick={() => {
        if (!submitting) onCancel();
      }}
      role="presentation"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="signout-dialog-title"
        aria-describedby="signout-dialog-desc"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-sm rounded-3xl bg-white dark:bg-zinc-900 p-6 shadow-2xl space-y-5"
      >
        <div className="space-y-2.5">
          <h2
            id="signout-dialog-title"
            className="font-display text-xl font-bold tracking-tight text-zinc-900 dark:text-white"
          >
            Sign out
          </h2>
          <p
            id="signout-dialog-desc"
            className="text-sm leading-relaxed text-zinc-600 dark:text-zinc-300"
          >
            {accountLabel
              ? `Signing out disconnects ${accountLabel} from this browser. `
              : 'Signing out disconnects your Google account from this browser. '}
            Until removed, this device keeps an offline copy of your shopping
            lists, pantry items, watchlist items, and loyalty card preferences.
          </p>
        </div>

        <label className="flex min-h-[44px] cursor-pointer items-start gap-3 rounded-2xl bg-zinc-50 dark:bg-zinc-800/60 p-3.5 select-none hover:bg-zinc-100/80 dark:hover:bg-zinc-800 transition-colors">
          <input
            type="checkbox"
            checked={removeFromDevice}
            disabled={submitting}
            onChange={(e) => setRemoveFromDevice(e.target.checked)}
            className="mt-0.5 h-5 w-5 shrink-0 rounded-md border-zinc-300 dark:border-zinc-600 accent-red-600 cursor-pointer"
          />
          <span className="min-w-0">
            <span className="block text-sm font-semibold text-zinc-900 dark:text-zinc-100">
              Remove from this device
            </span>
            <span className="mt-0.5 block text-xs leading-snug text-zinc-500 dark:text-zinc-400">
              Clears offline lists, pantry, watchlist, and cached account data from
              this browser. Cloud backup stays safe.
            </span>
          </span>
        </label>

        <div className="grid grid-cols-2 gap-3 pt-1">
          <button
            type="button"
            disabled={submitting}
            onClick={onCancel}
            className="min-h-[48px] rounded-full bg-zinc-100 dark:bg-zinc-800 px-4 text-sm font-semibold text-zinc-900 dark:text-zinc-100 hover:bg-zinc-200 dark:hover:bg-zinc-700 disabled:opacity-60 transition-colors"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={submitting}
            onClick={() => void handleConfirm()}
            className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-full bg-red-600 px-4 text-sm font-semibold text-white shadow-xs hover:bg-red-700 disabled:opacity-60 transition-colors"
          >
            {submitting && (
              <Loader2 className="h-4 w-4 animate-spin shrink-0" aria-hidden="true" />
            )}
            <span>{submitting ? 'Signing out…' : 'Sign out'}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
