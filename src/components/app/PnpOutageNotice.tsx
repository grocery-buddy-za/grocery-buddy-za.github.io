import {useEffect, useState} from 'react';
import {AlertTriangle, CheckCircle2, CreditCard, ShieldAlert, Store, Truck, X} from 'lucide-react';

const DISMISS_KEY = 'gb_pnp_outage_dismissed_v1';

export function PnpOutageNotice() {
  const [dismissed, setDismissed] = useState<boolean>(() => {
    try {
      return sessionStorage.getItem(DISMISS_KEY) === '1';
    } catch {
      return false;
    }
  });
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open]);

  const handleDismiss = () => {
    setDismissed(true);
    try {
      sessionStorage.setItem(DISMISS_KEY, '1');
    } catch {
      // Ignore storage errors in restricted browsing modes
    }
  };

  if (dismissed && !open) {
    return (
      <div className="mb-3 flex justify-end">
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="inline-flex min-h-[36px] items-center gap-1.5 rounded-full border border-[var(--gb-border)] bg-[var(--gb-warning-bg)] px-3 py-1 text-xs font-semibold text-[var(--gb-warning)] hover:opacity-90 transition-opacity cursor-pointer"
        >
          <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>Pick n Pay outage update</span>
        </button>
      </div>
    );
  }

  return (
    <>
      {!dismissed && (
        <section
          aria-label="Pick n Pay outage notice"
          data-testid="pnp-outage-banner"
          className="mb-3 w-full max-w-full min-w-0 rounded-2xl border border-[var(--gb-border)] bg-[var(--gb-warning-bg)] px-3.5 py-3 text-[var(--gb-text)] shadow-xs"
        >
          <div className="flex items-start gap-2.5">
            <AlertTriangle
              className="mt-0.5 h-4 w-4 shrink-0 text-[var(--gb-warning)]"
              aria-hidden="true"
            />
            <div className="min-w-0 flex-1 space-y-1">
              <p className="text-sm font-bold leading-snug text-[var(--gb-text)]">
                Pick n Pay asap! &amp; website are offline
              </p>
              <p className="text-xs leading-relaxed text-[var(--gb-text-secondary)]">
                In-date Pick n Pay specials are still listed below. Physical stores remain open and
                grocery delivery works on <strong>Mr D</strong>. Bring a physical Smart Shopper
                card or give the cashier your number at the till.
              </p>
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setOpen(true)}
                  className="inline-flex min-h-[36px] items-center rounded-xl bg-[var(--gb-surface)] px-3 py-1.5 text-xs font-semibold text-[var(--gb-text)] border border-[var(--gb-border)] hover:bg-[var(--gb-surface-alt)] transition-colors cursor-pointer"
                >
                  What&rsquo;s affected &amp; data breach info
                </button>
              </div>
            </div>
            <button
              type="button"
              onClick={handleDismiss}
              aria-label="Dismiss Pick n Pay outage notice"
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[var(--gb-text-secondary)] hover:bg-black/5 transition-colors cursor-pointer"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </section>
      )}

      {open && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="pnp-outage-title"
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/55 backdrop-blur-xs p-0 sm:p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) setOpen(false);
          }}
        >
          <div className="w-full max-w-lg max-h-[90dvh] overflow-y-auto rounded-t-3xl sm:rounded-3xl border border-[var(--gb-border)] bg-[var(--gb-surface)] text-[var(--gb-text)] shadow-xl">
            <div className="sticky top-0 z-10 flex items-center justify-between gap-3 border-b border-[var(--gb-border)] bg-[var(--gb-surface)] px-5 py-4">
              <div className="flex items-center gap-2 min-w-0">
                <AlertTriangle
                  className="h-5 w-5 shrink-0 text-[var(--gb-warning)]"
                  aria-hidden="true"
                />
                <h2 id="pnp-outage-title" className="font-display text-base font-bold truncate">
                  Pick n Pay Outage &amp; Safety Update
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Close outage notice"
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--gb-surface-alt)] text-[var(--gb-text-secondary)] hover:text-[var(--gb-text)] cursor-pointer"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <div className="space-y-4 px-5 py-4 text-sm leading-relaxed">
              <div className="overflow-hidden rounded-2xl border border-[var(--gb-border)] bg-white">
                <img
                  src="/assets/aistudio/image_73b15b2f.png"
                  alt="Pick n Pay offline maintenance notice screenshot"
                  className="block w-full h-auto object-contain"
                />
              </div>

              <div className="space-y-2.5">
                <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--gb-text-secondary)]">
                  What&rsquo;s affected &amp; what still works
                </h3>
                <ul className="space-y-2 text-xs sm:text-sm text-[var(--gb-text)]">
                  <li className="flex items-start gap-2.5">
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[var(--gb-warning)]" aria-hidden="true" />
                    <span>
                      <strong>Offline:</strong> The asap! app and pnp.co.za (along with connected
                      homeware, appliance, and clothing sites) are in maintenance mode with no
                      confirmed restoration date yet.
                    </span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <Store className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" aria-hidden="true" />
                    <span>
                      <strong>In-store shopping:</strong> Physical stores remain open and trading
                      normally.
                    </span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <Truck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" aria-hidden="true" />
                    <span>
                      <strong>Mr D deliveries:</strong> Grocery delivery through Mr D continues as
                      normal (60-minute delivery).
                    </span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <CreditCard className="mt-0.5 h-4 w-4 shrink-0 text-[var(--gb-warning)]" aria-hidden="true" />
                    <span>
                      <strong>Smart Shopper at tills:</strong> You cannot open the virtual card or
                      load new app vouchers while asap! is down. Physical cards still work, or you
                      can give the cashier your Smart Shopper number.
                    </span>
                  </li>
                </ul>
              </div>

              <div className="rounded-2xl border border-[var(--gb-border)] bg-[var(--gb-surface-alt)] p-3.5 space-y-2.5">
                <div className="flex items-center gap-2">
                  <ShieldAlert className="h-4 w-4 shrink-0 text-[var(--gb-brand)]" aria-hidden="true" />
                  <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--gb-text)]">
                    Data breach &amp; next steps
                  </h3>
                </div>
                <ul className="space-y-2 text-xs text-[var(--gb-text-secondary)]">
                  <li>
                    <strong className="text-[var(--gb-text)]">Exposed info:</strong> Pick n
                    Pay&rsquo;s initial investigation found personal information for 34 customers
                    was accessed&mdash;potentially including names, contact details, ID numbers,
                    Smart Shopper numbers, delivery addresses, and order history. No full credit
                    card details were exposed, as Pick n Pay does not store them.
                  </li>
                  <li>
                    <strong className="text-[var(--gb-text)]">Missed Smart Shopper deals:</strong>{' '}
                    Keep your till slip and ask a store manager for a claim form to get missed
                    benefits credited as points. Active Smart Shopper PRO subscribers will be
                    emailed a promotional code matching their monthly fee once online services
                    return.
                  </li>
                  <li>
                    <strong className="text-[var(--gb-text)]">Stay alert:</strong> Pick n Pay is
                    notifying affected customers and the Information Regulator&mdash;watch out for
                    scam calls or messages asking for banking details.
                  </li>
                </ul>
              </div>

              <div className="flex items-start gap-2 text-xs text-[var(--gb-text-secondary)]">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" aria-hidden="true" />
                <span>
                  Current in-date Pick n Pay specials remain visible in Grocery Buddy ZA so you can
                  still compare prices before shopping in store or via Mr D.
                </span>
              </div>

              <button
                type="button"
                onClick={() => setOpen(false)}
                className="w-full min-h-[44px] rounded-xl bg-[var(--gb-brand)] px-4 py-2.5 text-sm font-semibold text-[var(--gb-on-brand)] hover:bg-[var(--gb-brand-hover)] transition-colors cursor-pointer"
              >
                Got it
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
