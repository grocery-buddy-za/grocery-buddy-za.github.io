/**
 * Shared validation and sanitisation for POST /api/content-captions basket payloads.
 * Kept pure (no Express or Node-only imports) so unit tests exercise the exact server logic.
 */

export interface ValidatedBasketCaptionItem {
  productName: string;
  sizeLabel: string;
  lowestPrice: number;
  cheapestStoreLabel: string;
  savings: number;
  category: string;
  isBraai: boolean;
  isAlcohol: boolean;
}

export interface ValidatedBasketCaptionPayload {
  items: ValidatedBasketCaptionItem[];
  total: number;
  totalSavings: number;
  personality: string;
  validUntilLabel: string;
  hasAlcohol: boolean;
  hasBraai: boolean;
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

export function validateContentCaptionsBasket(
  body: Record<string, unknown> | null | undefined
):
  | {ok: true; value: ValidatedBasketCaptionPayload}
  | {ok: false; error: string} {
  if (!body || !Array.isArray(body.basket)) {
    return {ok: false, error: 'Basket must be an array of 1 to 5 items.'};
  }

  const rawList = body.basket.slice(0, 5);
  const items: ValidatedBasketCaptionItem[] = [];

  for (const raw of rawList) {
    if (!raw || typeof raw !== 'object') continue;
    const obj = raw as Record<string, unknown>;
    const productName = String(obj.productName ?? '').trim().slice(0, 140);
    const cheapestStoreLabel = String(obj.cheapestStoreLabel ?? '')
      .trim()
      .slice(0, 60);
    const lowestPriceRaw = Number(obj.lowestPrice);
    if (!productName || !cheapestStoreLabel || !Number.isFinite(lowestPriceRaw) || lowestPriceRaw <= 0) {
      continue;
    }
    const lowestPrice = round2(lowestPriceRaw);
    const sizeLabel = String(obj.sizeLabel ?? '').trim().slice(0, 40);
    const savingsRaw = Number(obj.savings);
    const savings =
      Number.isFinite(savingsRaw) && savingsRaw > 0 ? round2(savingsRaw) : 0;
    const category = String(obj.category ?? '').trim().toLowerCase().slice(0, 32);
    const isAlcohol = Boolean(obj.isAlcohol) || category === 'liquor';
    const isBraai =
      Boolean(obj.isBraai) || category === 'meat' || category === 'outdoor';

    items.push({
      productName,
      sizeLabel,
      lowestPrice,
      cheapestStoreLabel,
      savings,
      category,
      isBraai,
      isAlcohol,
    });
  }

  if (items.length === 0) {
    return {
      ok: false,
      error: 'Provide at least 1 valid basket item with name, shop, and positive price.',
    };
  }

  // Recompute total & totalSavings strictly from validated item rows so inflated client values cannot leak into prompts.
  const total = round2(items.reduce((sum, item) => sum + item.lowestPrice, 0));
  const totalSavings = round2(items.reduce((sum, item) => sum + item.savings, 0));
  const personality = String(body.personality ?? '')
    .replace(/[\r\n]+/g, ' ')
    .trim()
    .slice(0, 60);
  const validUntilLabel = String(body.validUntilLabel ?? '')
    .replace(/[\r\n]+/g, ' ')
    .trim()
    .slice(0, 60);

  return {
    ok: true,
    value: {
      items,
      total,
      totalSavings,
      personality: personality || 'The All-Rounder',
      validUntilLabel,
      hasAlcohol: items.some((i) => i.isAlcohol),
      hasBraai: items.some((i) => i.isBraai),
    },
  };
}
