import {Image, MessageCircle, Share2} from 'lucide-react';
import {useEffect, useState} from 'react';
import {
  buildStokvelWhatsAppText,
  type HamperCostAnalysis,
  type StokvelPotProjection,
} from '../../lib/stokvel';
import {
  renderStokvelShareBlob,
  shareStokvelCardImage,
} from '../../lib/stokvelShareCard';
import type {Stokvel} from '../../types/grocery';

export interface ShareSummaryProps {
  stokvel: Stokvel;
  cost: HamperCostAnalysis;
  pot: StokvelPotProjection;
  onNotify: (msg: string) => void;
}

export function ShareSummary({
  stokvel,
  cost,
  pot,
  onNotify,
}: ShareSummaryProps) {
  // Default OFF: never display member amounts or paid status on the image by default
  const [includeWhoHasPaid, setIncludeWhoHasPaid] = useState(false);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [sharing, setSharing] = useState(false);

  const shareText = buildStokvelWhatsAppText({
    stokvel,
    cost,
    pot,
    includeWhoHasPaid,
  });

  useEffect(() => {
    let active = true;
    let objectUrl: string | null = null;
    void renderStokvelShareBlob({
      stokvel,
      cost,
      pot,
      includeWhoHasPaid,
    }).then((blob) => {
      if (!active || !blob) return;
      objectUrl = URL.createObjectURL(blob);
      setPreviewUrl(objectUrl);
    });
    return () => {
      active = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [stokvel, cost, pot, includeWhoHasPaid]);

  const handleShareCard = async () => {
    setSharing(true);
    try {
      const res = await shareStokvelCardImage(
        {stokvel, cost, pot, includeWhoHasPaid},
        shareText
      );
      if (res.message) onNotify(res.message);
    } finally {
      setSharing(false);
    }
  };

  const whatsappHref = `https://wa.me/?text=${encodeURIComponent(shareText)}`;

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-[var(--gb-border)] bg-[var(--gb-surface)] p-4 space-y-3 shadow-[var(--gb-shadow-card)]">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-[var(--gb-text)]">Share stokvel plan</h3>
            <p className="text-xs text-[var(--gb-text-muted)]">
              Member amounts are hidden by default. Planning &amp; record-keeping only.
            </p>
          </div>
          <label className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-[var(--gb-border)] bg-[var(--gb-surface-alt)] px-3 text-xs font-semibold text-[var(--gb-text)] cursor-pointer select-none">
            <input
              type="checkbox"
              data-testid="stokvel-include-paid-toggle"
              checked={includeWhoHasPaid}
              onChange={(e) => setIncludeWhoHasPaid(e.target.checked)}
              className="h-4 w-4 accent-[var(--gb-brand)]"
            />
            <span>Include who has paid</span>
          </label>
        </div>

        <div className="flex flex-wrap gap-2.5">
          <a
            href={whatsappHref}
            target="_blank"
            rel="noopener noreferrer"
            data-testid="stokvel-whatsapp-link"
            className="inline-flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-xl bg-emerald-700 px-4 text-sm font-bold text-white hover:bg-emerald-800 transition-colors whitespace-nowrap"
          >
            <MessageCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Share to WhatsApp</span>
          </a>
          <button
            type="button"
            disabled={sharing}
            data-testid="stokvel-share-image-btn"
            onClick={() => void handleShareCard()}
            className="inline-flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-xl bg-[var(--gb-brand)] px-4 text-sm font-bold text-[var(--gb-on-brand)] hover:bg-[var(--gb-brand-hover)] disabled:opacity-60 transition-colors cursor-pointer whitespace-nowrap"
          >
            <Share2 className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{sharing ? 'Preparing…' : 'Share / Save image'}</span>
          </button>
        </div>
      </div>

      {/* Live branded PNG preview */}
      <div className="rounded-2xl border border-[var(--gb-border)] bg-[var(--gb-surface)] p-4 space-y-2.5 shadow-[var(--gb-shadow-card)]">
        <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-[var(--gb-text-muted)]">
          <Image className="h-4 w-4" aria-hidden="true" />
          <span>Branded summary card preview</span>
        </div>
        {previewUrl ? (
          <img
            src={previewUrl}
            alt={`${stokvel.name} summary card preview`}
            className="w-full max-w-md mx-auto rounded-xl border border-[var(--gb-border)] shadow-sm"
          />
        ) : (
          <div className="h-40 rounded-xl bg-[var(--gb-surface-alt)] flex items-center justify-center text-xs text-[var(--gb-text-muted)]">
            Generating preview…
          </div>
        )}
      </div>

      {/* Text preview */}
      <div className="rounded-2xl border border-[var(--gb-border)] bg-[var(--gb-surface)] p-4 space-y-2">
        <p className="text-xs font-bold uppercase tracking-wide text-[var(--gb-text-muted)]">
          WhatsApp message text
        </p>
        <pre className="whitespace-pre-wrap rounded-xl bg-[var(--gb-surface-alt)] p-3 text-xs text-[var(--gb-text)] font-mono overflow-x-auto">
          {shareText}
        </pre>
      </div>
    </div>
  );
}
