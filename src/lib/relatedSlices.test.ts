import assert from 'node:assert/strict';
import test from 'node:test';
import {getRelatedProducts, prepareRelatedProducts} from './matcher';
import type {IndexedProduct} from '../types/grocery';

const words = ['milk', 'full', 'cream', 'bread', 'brown', 'rice', 'oil', 'sugar'];
const make = (): IndexedProduct[] =>
  Array.from({length: 9000}, (_, i) => {
    const name = `${words[i % 8]} ${words[(i * 3) % 8]} ${words[(i * 5) % 7]} ${i % 13}`;
    return {
      id: `p${i}`,
      name,
      lowerName: name,
      category: i % 3 ? 'dairy' : 'pantry',
      store: i % 2 ? 'pnp' : 'spar',
      price: 5 + (i % 90),
    } as unknown as IndexedProduct;
  });

test('ranking in slices gives the same results as ranking in one go', async () => {
  const whole = make();
  const sliced = make();
  assert.equal(await prepareRelatedProducts(sliced[7], sliced), true);
  assert.deepEqual(
    getRelatedProducts(sliced[7], sliced, 30).map((p) => p.id),
    getRelatedProducts(whole[7], whole, 30).map((p) => p.id)
  );
});
