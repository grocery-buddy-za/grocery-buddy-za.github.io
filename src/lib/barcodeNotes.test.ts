import test from 'node:test';
import assert from 'node:assert/strict';
import {lookupBarcodeDetailed} from './barcode';
import {
  clearBarcodeNotes,
  deleteBarcodeNote,
  listBarcodeNotes,
  readBarcodeNote,
  saveBarcodeNote,
  type KeyValueStorageLike,
} from './barcodeNotes';

function createMemoryStorage(): KeyValueStorageLike {
  const map = new Map<string, string>();
  return {
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => {
      map.set(k, v);
    },
    removeItem: (k) => {
      map.delete(k);
    },
  };
}

test('saveBarcodeNote persists and retrieves notes across UPC-A / EAN-13 variants offline', () => {
  const store = createMemoryStorage();
  const saved = saveBarcodeNote(
    {
      barcode: '06001240200018',
      productName: 'Clover Full Cream Milk',
      preferredPackSize: '2L',
      storage: 'fridge',
      note: 'Prefer blue cap 2L carton',
      updatedAt: 1000,
    },
    store
  );
  assert.equal(saved?.barcode, '06001240200018');

  const direct = readBarcodeNote('06001240200018', store);
  assert.equal(direct?.productName, 'Clover Full Cream Milk');
  assert.equal(direct?.preferredPackSize, '2L');
  assert.equal(direct?.storage, 'fridge');
  assert.equal(direct?.note, 'Prefer blue cap 2L carton');

  // 12-digit UPC / 13-digit 0-prefixed variant parity
  saveBarcodeNote(
    {
      barcode: '0123456789012',
      productName: 'Imported Olive Oil',
      preferredPackSize: '750ml',
      storage: 'pantry',
      updatedAt: 2000,
    },
    store
  );
  const upcVariant = readBarcodeNote('123456789012', store);
  assert.equal(upcVariant?.preferredPackSize, '750ml');
});

test('lookupBarcodeDetailed returns local-note offline even for custom barcodes', async () => {
  const store = createMemoryStorage();
  const saved = saveBarcodeNote(
    {
      barcode: '6001234567890',
      productName: 'House Brand Oats',
      preferredPackSize: '1kg box',
      storage: 'pantry',
      note: 'Prefer rolled oats box',
      updatedAt: 3000,
    },
    store
  );

  const outcome = await lookupBarcodeDetailed('6001234567890', [], [], {
    isOnline: false,
    savedNote: saved,
  });
  assert.equal(outcome.status, 'found');
  if (outcome.status === 'found') {
    assert.equal(outcome.result.source, 'local-note');
    assert.equal(outcome.result.name, 'House Brand Oats');
    assert.equal(outcome.result.quantity, '1kg box');
    assert.equal(outcome.result.preferredPackSize, '1kg box');
    assert.equal(outcome.result.note, 'Prefer rolled oats box');
  }
});

test('deleteBarcodeNote and clearBarcodeNotes clean stored entries without throwing', () => {
  const store = createMemoryStorage();
  saveBarcodeNote(
    {
      barcode: '6001087358125',
      productName: 'Albany Bread',
      preferredPackSize: '700g',
      storage: 'pantry',
    },
    store
  );
  assert.equal(Object.keys(listBarcodeNotes(store)).length, 1);
  assert.equal(deleteBarcodeNote('6001087358125', store), true);
  assert.equal(readBarcodeNote('6001087358125', store), null);

  saveBarcodeNote(
    {
      barcode: '6009522300111',
      productName: 'Koo Baked Beans',
      preferredPackSize: '410g',
      storage: 'pantry',
    },
    store
  );
  clearBarcodeNotes(store);
  assert.equal(Object.keys(listBarcodeNotes(store)).length, 0);
});
