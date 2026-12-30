import {useEffect, useState} from 'react';
import {
  REWARDS_AFFILIATION_NOTICE,
  filterRewardsForShop,
  getRewardCardAccent,
  getRewardSafeLink,
  parseRewardsPerks,
  type RewardPerk,
} from '../../lib/rewardsPerks';
import type {ShopKey} from '../../types/grocery';

interface CardRewardsPerksRowProps {
  shop: 'all' | ShopKey;
}

let cachedPerks: RewardPerk[] | null = null;
let inFlightPerks: Promise<RewardPerk[]> | null = null;

function loadRewardsPerks(): Promise<RewardPerk[]> {
  if (cachedPerks) return Promise.resolve(cachedPerks);
  if (inFlightPerks) return inFlightPerks;

  inFlightPerks = fetch('/rewards.json', {cache: 'no-cache'})
    .then(async (res) => {
      if (!res.ok) return [];
      const data: unknown = await res.json();
      const parsed = parseRewardsPerks(data);
      cachedPerks = parsed;
      return parsed;
    })
    .catch(() => [])
    .finally(() => {
      inFlightPerks = null;
    });

  return inFlightPerks;
}

export function CardRewardsPerksRow({shop}: CardRewardsPerksRowProps) {
  const [allPerks, setAllPerks] = useState<RewardPerk[]>(() => cachedPerks ?? []);

  useEffect(() => {
    if (shop !== 'checkers' && shop !== 'shoprite') return;
    if (cachedPerks) {
      setAllPerks(cachedPerks);
      return;
    }
    let active = true;
    loadRewardsPerks().then((perks) => {
      if (active) setAllPerks(perks);
    });
    return () => {
      active = false;
    };
  }, [shop]);

  const perks = filterRewardsForShop(allPerks, shop);
  if (perks.length === 0) return null;

  return (
    <section
      aria-labelledby="card-rewards-perks-heading"
      data-testid="card-rewards-perks-row"
      className="space-y-2.5 min-w-0 max-w-full"
    >
      <div className="space-y-0.5 px-0.5">
        <h2
          id="card-rewards-perks-heading"
          className="font-display text-sm sm:text-base font-bold text-[var(--gb-text)]"
        >
          Card &amp; Rewards Perks
        </h2>
        <p className="text-xs text-[var(--gb-text-muted)]">
          {REWARDS_AFFILIATION_NOTICE}
        </p>
      </div>

      <div className="flex overflow-x-auto snap-x snap-mandatory gap-3 scrollbar-none pb-1">
        {perks.map((perk) => {
          const accent = getRewardCardAccent(perk.title);
          const safeLink = getRewardSafeLink(perk.link);
          return (
            <article
              key={`${shop}-${perk.title}`}
              data-testid="reward-perk-card"
              className="snap-start shrink-0 w-[256px] sm:w-[272px] flex flex-col overflow-hidden rounded-2xl border border-[var(--gb-border)] bg-[var(--gb-surface)] shadow-[var(--gb-shadow-card)]"
            >
              <div className={`h-1.5 w-full ${accent.barClass}`} aria-hidden="true" />
              <div className="flex flex-1 flex-col gap-2 p-3.5">
                <h3 className={`font-display text-sm font-bold leading-tight ${accent.titleClass}`}>
                  {perk.title}
                </h3>
                <p className="text-xs sm:text-[13px] font-medium leading-snug text-[var(--gb-text)]">
                  {perk.offer}
                </p>
                {perk.note && (
                  <p className="text-xs leading-snug text-[var(--gb-text-secondary)]">
                    {perk.note}
                  </p>
                )}

                <div className="mt-auto flex flex-col gap-2.5 border-t border-[var(--gb-border)] pt-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5 text-xs text-[var(--gb-text-muted)]">
                    <span>T&amp;Cs apply</span>
                    <span className="tabular-nums">Checked {perk.lastChecked}</span>
                  </div>
                  {safeLink && (
                    <a
                      href={safeLink}
                      target="_blank"
                      rel="noopener noreferrer"
                      className={`inline-flex min-h-[44px] w-full items-center justify-center rounded-xl border px-3 text-xs font-semibold transition-colors ${accent.ctaClass}`}
                    >
                      Learn more
                    </a>
                  )}
                </div>
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
}
