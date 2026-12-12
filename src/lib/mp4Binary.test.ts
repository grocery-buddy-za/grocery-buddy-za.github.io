import assert from 'node:assert/strict';
import test from 'node:test';
import {
  isJpegMagicBytes,
  MAX_MP4_FRAMES,
  packJpegFramesBinary,
  parseJpegFramesBinary,
} from './mp4Binary';

function makeFakeJpeg(seed: number, size = 16): Uint8Array {
  const buf = new Uint8Array(size);
  buf[0] = 0xff;
  buf[1] = 0xd8;
  buf[2] = 0xff;
  buf[3] = 0xe0;
  for (let i = 4; i < size - 2; i += 1) {
    buf[i] = (seed + i) & 0xff;
  }
  buf[size - 2] = 0xff;
  buf[size - 1] = 0xd9;
  return buf;
}

test('packJpegFramesBinary and parseJpegFramesBinary round-trip ordered JPEG frames cleanly', () => {
  const f1 = makeFakeJpeg(1, 20);
  const f2 = makeFakeJpeg(42, 64);
  const f3 = makeFakeJpeg(99, 12);

  const packed = packJpegFramesBinary([f1, f2, f3]);
  assert.equal(packed.byteLength, 4 + 20 + 4 + 64 + 4 + 12);

  const unpacked = parseJpegFramesBinary(packed);
  assert.equal(unpacked.length, 3);
  assert.deepEqual(Array.from(unpacked[0]), Array.from(f1));
  assert.deepEqual(Array.from(unpacked[1]), Array.from(f2));
  assert.deepEqual(Array.from(unpacked[2]), Array.from(f3));
});

test('isJpegMagicBytes and parseJpegFramesBinary reject corrupted, truncated, or oversized payloads', () => {
  assert.equal(isJpegMagicBytes(new Uint8Array([0x89, 0x50, 0x4e, 0x47])), false);
  assert.equal(isJpegMagicBytes(makeFakeJpeg(0)), true);

  assert.throws(() => packJpegFramesBinary([]));
  assert.throws(() => packJpegFramesBinary([new Uint8Array([0, 1, 2, 3])]));

  const tooMany = Array.from({length: MAX_MP4_FRAMES + 1}, (_, i) => makeFakeJpeg(i, 8));
  assert.throws(() => packJpegFramesBinary(tooMany));

  const valid = packJpegFramesBinary([makeFakeJpeg(5, 24)]);
  assert.throws(() => parseJpegFramesBinary(valid.subarray(0, valid.byteLength - 3)));
  assert.throws(() => parseJpegFramesBinary(new Uint8Array([0, 0, 0, 4, 0, 0, 0, 0])));
});
