import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildPriceDropNotificationPayload,
  findTriggeredPriceDrops,
  removePriceDropSubscription,
  sanitizeAlertId,
  suggestTargetPrice,
  upsertPriceDropSubscription,
  urlBase64ToUint8Array,
  validateTargetPrice,
} from './pushNotifications';
import type {IndexedProduct, PriceDropSubscription} from '../types/grocery';

function makeProduct(overrides: Partial<IndexedProduct> = {}): IndexedProduct {
  return {
    id: 'pnp-clover-milk-2l',
    name: 'Clover Full Cream Milk 2L',
    lowerName: 'clover full cream milk 2l',
    normalizedKey: 'clover full cream milk 2l',
    price: 39.99,
    cardPrice: 35.99,
    card: 'smart_shopper',
    store: 'pnp',
    category: 'dairy',
    aisleKey: 'milk',
    aisle: 'Milk',
    size: {base: 2000, vol: true},
    combo: {
      isCombo: false,
      packQty: 1,
      unitPrice: 35.99,
      saving: 0,
      bestChoice: 'single',
      badgeText: '',
      detailText: '',
    },
    multiBuy: null,
    unitPrice: null,
    unitDisplay: 'R1.80 / 100ml',
    url: 'https://www.pnp.co.za',
    ...overrides,
  };
}

function makeSub(overrides: Partial<PriceDropSubscription> = {}): PriceDropSubscription {
  return {
    id: 'pnp-clover-milk-2l',
    productId: 'pnp-clover-milk-2l',
    productName: 'Clover Full Cream Milk 2L',
    store: 'pnp',
    targetPrice: 35,
    currentPrice: 39.99,
    enabled: true,
    pushSubscribed: true,
    createdAt: 1700000000000,
    updatedAt: 1700000000000,
    ...overrides,
  };
}

test('sanitizeAlertId constrains product IDs to safe Firestore path chars', () => {
  assert.equal(sanitizeAlertId('pnp/milk:2L (promo)!'), 'pnp-milk-2L-promo');
  assert.equal(sanitizeAlertId('   '), 'alert-item');
  assert.equal(sanitizeAlertId('a'.repeat(200)).length, 128);
});

test('suggestTargetPrice returns a clean lower positive target in Rand', () => {
  assert.equal(suggestTargetPrice(40), 36);
  assert.equal(suggestTargetPrice(19.99), 17.99);
  assert.ok(suggestTargetPrice(1.5) < 1.5);
  assert.ok(suggestTargetPrice(1.5) >= 0.5);
});

test('validateTargetPrice rejects empty, zero, negative, and oversized targets', () => {
  assert.equal(validateTargetPrice('').valid, false);
  assert.equal(validateTargetPrice('0').valid, false);
  assert.equal(validateTargetPrice('-12').valid, false);
  assert.equal(validateTargetPrice('150000').valid, false);
  assert.deepEqual(validateTargetPrice('29.95'), {valid: true, value: 29.95});
});

test('upsertPriceDropSubscription and removePriceDropSubscription manage alerts per productId', () => {
  const subA = makeSub({productId: 'prod-a', targetPrice: 30});
  const subB = makeSub({productId: 'prod-b', targetPrice: 50});
  let list = upsertPriceDropSubscription([], subA);
  list = upsertPriceDropSubscription(list, subB);
  assert.equal(list.length, 2);

  const updatedA = makeSub({productId: 'prod-a', targetPrice: 25});
  list = upsertPriceDropSubscription(list, updatedA);
  assert.equal(list.length, 2);
  assert.equal(list.find((s) => s.productId === 'prod-a')?.targetPrice, 25);

  list = removePriceDropSubscription(list, 'prod-a');
  assert.equal(list.length, 1);
  assert.equal(list[0].productId, 'prod-b');
});

test('findTriggeredPriceDrops fires only when effective price drops strictly below targetPrice and avoids duplicate alerts', () => {
  const productDrop = makeProduct({
    id: 'pnp-milk',
    price: 38.99,
    cardPrice: 29.99,
    card: 'smart_shopper',
  });
  const productEqual = makeProduct({
    id: 'checkers-bread',
    store: 'checkers',
    price: 18,
    cardPrice: 18,
    card: null,
  });

  const byId = new Map<string, IndexedProduct>([
    [productDrop.id, productDrop],
    [productEqual.id, productEqual],
  ]);

  const subs: PriceDropSubscription[] = [
    makeSub({productId: 'pnp-milk', targetPrice: 32, enabled: true}),
    makeSub({productId: 'checkers-bread', targetPrice: 18, enabled: true}),
    makeSub({productId: 'pnp-milk-disabled', targetPrice: 50, enabled: false}),
  ];

  // With Smart Shopper card owned: 29.99 < 32 triggers; 18 == 18 does not trigger
  const triggered = findTriggeredPriceDrops(subs, byId, ['smart_shopper']);
  assert.equal(triggered.length, 1);
  assert.equal(triggered[0].product.id, 'pnp-milk');
  assert.equal(triggered[0].newPrice, 29.99);
  assert.match(triggered[0].payload.body, /R29\.99.*Pick n Pay.*R32\.00/);

  // Without Smart Shopper card owned: shelf price 38.99 >= 32 -> no trigger
  const withoutCard = findTriggeredPriceDrops(subs, byId, []);
  assert.equal(withoutCard.length, 0);

  // Deduplication: if already notified at 29.99, same price doesn't fire again; lower price 27.99 does fire
  const deduped = findTriggeredPriceDrops(
    [makeSub({productId: 'pnp-milk', targetPrice: 32, lastNotifiedPrice: 29.99})],
    byId,
    ['smart_shopper']
  );
  assert.equal(deduped.length, 0);

  byId.set(
    'pnp-milk',
    makeProduct({id: 'pnp-milk', price: 27.99, cardPrice: 27.99, card: null})
  );
  const furtherDrop = findTriggeredPriceDrops(
    [makeSub({productId: 'pnp-milk', targetPrice: 32, lastNotifiedPrice: 29.99})],
    byId,
    ['smart_shopper']
  );
  assert.equal(furtherDrop.length, 1);
  assert.equal(furtherDrop[0].newPrice, 27.99);
});

test('buildPriceDropNotificationPayload and urlBase64ToUint8Array format cleanly', () => {
  const payload = buildPriceDropNotificationPayload(
    makeProduct({id: 'checkers-eggs-18', name: 'Free Range Eggs 18s', store: 'checkers'}),
    54.99,
    60
  );
  assert.equal(payload.title, 'Price drop: Free Range Eggs 18s');
  assert.equal(payload.url, '/?view=specials&product=checkers-eggs-18');
  assert.equal(payload.tag, 'price-drop-checkers-eggs-18');

  const bytes = urlBase64ToUint8Array('SGVsbG8');
  assert.equal(Buffer.from(bytes).toString('utf8'), 'Hello');
});
