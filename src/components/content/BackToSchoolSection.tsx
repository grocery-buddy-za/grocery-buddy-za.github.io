import {Check, Copy, ExternalLink} from 'lucide-react';
import {useMemo, useState} from 'react';
import {useJhbTodayIso} from '../../hooks/useJhbTodayIso';
import {
  formatShortDate,
  formatZar,
  getEffectiveValidUntil,
  getShopInfo,
} from '../../lib/format';
import {buildSeasonalBasket, getSeasonalThemeById} from '../../lib/paydayStaples';
import type {CatalogueMeta, IndexedProduct} from '../../types/grocery';

export interface BackToSchoolCardSpec {
  id: string;
  label: string;
  prompt: string;
  headline: string;
  caption: string;
}

export const BACK_TO_SCHOOL_CARDS: readonly BackToSchoolCardSpec[] = [
  {
    id: 'lunchbox',
    label: 'Lunchbox',
    prompt:
      'An open lunchbox with a sandwich, apple slices and a juice bottle on a bright South African kitchen table. Slow push-in, morning sunlight, 5 seconds, vertical 9:16, realistic. No text, logos or people. Empty space at the top.',
    headline: 'Lunchbox sorted?',
    caption:
      "What goes in your child's lunchbox? Compare this week's specials on Grocery Buddy before you shop. www.grocerybuddyza.co.za",
  },
  {
    id: 'stationery',
    label: 'Stationery',
    prompt:
      'Top-down view of a wooden desk with exercise books, coloured pencils, a ruler, glue and scissors neatly arranged. Camera slowly rotates, soft daylight, 5 seconds, vertical 9:16, realistic. No text, logos or people. Empty space in the middle.',
    headline: 'Back to school list',
    caption: 'Got the list? Check prices first. www.grocerybuddyza.co.za',
  },
  {
    id: 'school-morning',
    label: 'School morning',
    prompt:
      'A packed school bag and polished black school shoes by a front door in a South African home, warm sunrise light. Slow camera slide, 5 seconds, vertical 9:16, realistic. No text, logos or people.',
    headline: 'Ready for term 1?',
    caption:
      "Save this and share it with a parent who's still shopping. www.grocerybuddyza.co.za",
  },
];

interface BackToSchoolSectionProps {
  catalogue: IndexedProduct[];
  catalogueMeta: CatalogueMeta | null;
  onCopyText: (text: string) => Promise<boolean>;
}

export function BackToSchoolSection({
  catalogue,
  catalogueMeta,
  onCopyText,
}: BackToSchoolSectionProps) {
  const todayIso = useJhbTodayIso();
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const lunchboxSpecials = useMemo(() => {
    const theme = getSeasonalThemeById('back-to-school');
    if (!theme || catalogue.length === 0) return [];
    const matched = buildSeasonalBasket(
      theme.items,
      catalogue,
      [],
      catalogueMeta,
      todayIso
    );
    return matched.map((entry) => {
      const shopLabel = getShopInfo(entry.product.store).label;
      const validUntil = getEffectiveValidUntil(
        entry.product,
        catalogueMeta?.shops?.[entry.product.store]
      );
      return {
        key: entry.query,
        label: entry.label,
        productName: entry.product.name,
        shopLabel,
        price: entry.price,
        validUntilLabel: validUntil ? formatShortDate(validUntil) : null,
      };
    });
  }, [catalogue, catalogueMeta, todayIso]);

  const handleCopy = async (key: string, text: string) => {
    if (await onCopyText(text)) {
      setCopiedKey(key);
      window.setTimeout(() => {
        setCopiedKey((current) => (current === key ? null : current));
      }, 2000);
    }
  };

  return (
    <section
      aria-labelledby="back-to-school-heading"
      data-testid="back-to-school-section"
      className="rounded-2xl border-2 border-[var(--gb-slip-ink)] bg-white p-4 sm:p-5 shadow-[4px_4px_0px_var(--gb-slip-ink)] space-y-5"
    >
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-zinc-200 pb-3">
        <div className="min-w-0 space-y-1">
          <h2
            id="back-to-school-heading"
            style={{fontFamily: 'var(--font-flyer)'}}
            className="text-lg sm:text-xl font-extrabold tracking-tight text-[var(--gb-slip-ink)]"
          >
            Back to School
          </h2>
          <p className="text-xs sm:text-sm text-zinc-600">
            Ready-to-use video prompts, captions and live lunchbox specials from the catalogue.
          </p>
        </div>
        <a
          href="https://higgsfield.ai"
          target="_blank"
          rel="noopener noreferrer"
          data-testid="open-higgsfield-link"
          className="inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-xl border-2 border-[var(--gb-slip-ink)] bg-[var(--gb-slip-yellow)] px-3.5 py-2 text-xs font-extrabold text-[var(--gb-slip-ink)] hover:opacity-90 transition-opacity whitespace-nowrap"
        >
          <span>Open Higgsfield</span>
          <ExternalLink className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        </a>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        {BACK_TO_SCHOOL_CARDS.map((card, idx) => {
          const promptKey = `${card.id}-prompt`;
          const captionKey = `${card.id}-caption`;
          const promptCopied = copiedKey === promptKey;
          const captionCopied = copiedKey === captionKey;

          return (
            <article
              key={card.id}
              data-testid={`bts-card-${card.id}`}
              className="flex flex-col rounded-xl border border-zinc-200 bg-[var(--gb-slip-paper)] p-3.5 space-y-3"
            >
              <div className="space-y-0.5">
                <p className="font-mono text-xs font-bold uppercase tracking-wider text-zinc-500">
                  Card {idx + 1} · {card.label}
                </p>
                <h3 className="text-sm font-extrabold text-[var(--gb-slip-ink)]">
                  {card.headline}
                </h3>
              </div>

              <div className="space-y-2 text-xs flex-1">
                <div className="rounded-lg border border-zinc-200 bg-white px-2.5 py-2">
                  <span className="font-mono text-xs font-bold uppercase tracking-wider text-zinc-500">
                    Video prompt
                  </span>
                  <p className="mt-1 leading-relaxed text-zinc-800 break-words">
                    {card.prompt}
                  </p>
                </div>

                <div className="rounded-lg border border-zinc-200 bg-white px-2.5 py-2">
                  <span className="font-mono text-xs font-bold uppercase tracking-wider text-zinc-500">
                    Caption
                  </span>
                  <p className="mt-1 leading-relaxed text-zinc-800 break-words">
                    {card.caption}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2 pt-1">
                <button
                  type="button"
                  data-testid={`bts-copy-prompt-${card.id}`}
                  aria-label={`Copy prompt for ${card.label}`}
                  onClick={() => void handleCopy(promptKey, card.prompt)}
                  className={`inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-bold transition-colors cursor-pointer ${
                    promptCopied
                      ? 'border-emerald-700 bg-emerald-700 text-white'
                      : 'border-[var(--gb-slip-ink)] bg-white text-[var(--gb-slip-ink)] hover:bg-[var(--gb-slip-yellow)]'
                  }`}
                >
                  {promptCopied ? (
                    <Check className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  ) : (
                    <Copy className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  )}
                  <span className="truncate">{promptCopied ? 'Copied!' : 'Copy prompt'}</span>
                </button>

                <button
                  type="button"
                  data-testid={`bts-copy-caption-${card.id}`}
                  aria-label={`Copy caption for ${card.label}`}
                  onClick={() => void handleCopy(captionKey, card.caption)}
                  className={`inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-bold transition-colors cursor-pointer ${
                    captionCopied
                      ? 'border-emerald-700 bg-emerald-700 text-white'
                      : 'border-[var(--gb-slip-ink)] bg-[var(--gb-slip-ink)] text-[var(--gb-slip-yellow)] hover:bg-zinc-800'
                  }`}
                >
                  {captionCopied ? (
                    <Check className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  ) : (
                    <Copy className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  )}
                  <span className="truncate">{captionCopied ? 'Copied!' : 'Copy caption'}</span>
                </button>
              </div>
            </article>
          );
        })}
      </div>

      {lunchboxSpecials.length > 0 && (
        <div
          data-testid="bts-lunchbox-specials"
          className="rounded-xl border border-zinc-200 bg-[var(--gb-slip-paper)] p-3.5 space-y-2.5"
        >
          <div>
            <h3 className="text-sm font-extrabold text-[var(--gb-slip-ink)]">
              Lunchbox specials
            </h3>
            <p className="text-xs text-zinc-600">
              Cheapest current specials from the catalogue right now.
            </p>
          </div>
          <ul className="divide-y divide-zinc-200 rounded-lg border border-zinc-200 bg-white">
            {lunchboxSpecials.map((item) => (
              <li
                key={item.key}
                data-testid={`bts-special-${item.key}`}
                className="flex flex-col gap-1 px-3 py-2.5 sm:flex-row sm:items-center sm:justify-between sm:gap-3"
              >
                <div className="min-w-0 space-y-0.5">
                  <p className="text-xs sm:text-sm font-bold text-[var(--gb-slip-ink)] break-words">
                    {item.productName}
                  </p>
                  <p className="text-xs text-zinc-600">
                    <span className="font-semibold text-[var(--gb-slip-ink)]">{item.shopLabel}</span>
                    {item.validUntilLabel ? ` · Ends ${item.validUntilLabel}` : ''}
                  </p>
                </div>
                <span className="font-mono text-sm font-extrabold text-[var(--gb-slip-ink)] tabular-nums shrink-0">
                  {formatZar(item.price)}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
