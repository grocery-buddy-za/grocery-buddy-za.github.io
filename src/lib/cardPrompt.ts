import {getCardDisplayName} from './promoNormalizer';
import type {IndexedProduct, LoyaltyCardKey} from '../types/grocery';

export interface MemberCardPrompt {
  card: LoyaltyCardKey;
  cardName: string;
  question: string;
  actionLabel: string;
}

/**
 * Returns true when a product offers a loyalty-card-only discount
 * (either a lower cardPrice or a card-gated multi-buy).
 */
export function hasActionableMemberDeal(product: IndexedProduct): boolean {
  if (!product.card || product.card === 'vitality') return false;
  const hasCardSingle =
    typeof product.cardPrice === 'number' &&
    product.cardPrice > 0 &&
    product.cardPrice < product.price - 0.005;
  const hasCardMultiBuy = Boolean(product.multiBuy && product.multiBuy.qty > 1);
  return hasCardSingle || hasCardMultiBuy;
}

/**
 * Determines whether to gently ask the shopper once if they own the card
 * required for a member deal they are adding to their basket.
 */
export function getMemberCardPromptForProduct(
  product: IndexedProduct | null | undefined,
  ownedCards: LoyaltyCardKey[],
  promptedCards: LoyaltyCardKey[]
): MemberCardPrompt | null {
  if (!product || !product.card || product.card === 'vitality') return null;
  if (!hasActionableMemberDeal(product)) return null;
  if (ownedCards.includes(product.card)) return null;
  if (promptedCards.includes(product.card)) return null;
  const cardName = getCardDisplayName(product.card, product.store);
  return {
    card: product.card,
    cardName,
    question: `Do you have ${cardName}?`,
    actionLabel: 'I have this card',
  };
}

type PromptListener = (prompt: MemberCardPrompt | null) => void;
const listeners = new Set<PromptListener>();

export function emitMemberCardPrompt(prompt: MemberCardPrompt | null): void {
  for (const listener of listeners) listener(prompt);
}

export function subscribeMemberCardPrompt(listener: PromptListener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
