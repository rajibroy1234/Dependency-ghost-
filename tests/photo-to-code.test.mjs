import assert from 'node:assert/strict';
import test from 'node:test';
import { quantizePixels } from '../src/artwork/photo-to-code.ts';

test('quantizePixels maps color channels to the requested palette and preserves alpha', () => {
  const source = new Uint8ClampedArray([
    24, 82, 241, 255,
    173, 205, 61, 128,
  ]);
  const output = quantizePixels(source, 2, 1, 3, false);
  assert.deepEqual(Array.from(output), [0, 128, 255, 255, 128, 255, 0, 128]);
  assert.deepEqual(Array.from(source), [24, 82, 241, 255, 173, 205, 61, 128]);
});

test('dithering is deterministic and may diffuse a pixel error into neighboring samples', () => {
  const source = new Uint8ClampedArray([
    112, 112, 112, 255,
    112, 112, 112, 255,
    112, 112, 112, 255,
    112, 112, 112, 255,
  ]);
  const first = quantizePixels(source, 2, 2, 2, true);
  const second = quantizePixels(source, 2, 2, 2, true);
  assert.deepEqual(first, second);
  assert.notDeepEqual(first, quantizePixels(source, 2, 2, 2, false));
  assert.deepEqual([first[3], first[7], first[11], first[15]], [255, 255, 255, 255]);
});

test('quantizePixels clamps palette size and rejects mismatched image buffers', () => {
  const source = new Uint8ClampedArray([128, 128, 128, 255]);
  assert.deepEqual(Array.from(quantizePixels(source, 1, 1, 1, false)), [255, 255, 255, 255]);
  assert.throws(() => quantizePixels(source, 0, 1), /positive integers/);
  assert.throws(() => quantizePixels(source, 2, 1), /does not match/);
});
