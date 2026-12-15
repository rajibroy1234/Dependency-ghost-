import assert from 'node:assert/strict';
import test from 'node:test';
import { decodePcm16Base64 } from '../src/nativeAndroid.ts';

test('native Android PCM16 is decoded as signed, little-endian normalized samples', () => {
  const encoded = Buffer.from([0, 128, 0, 192, 0, 0, 0, 64, 255, 127]).toString('base64');
  const samples = decodePcm16Base64(encoded);
  assert.equal(samples.length, 5);
  assert.equal(samples[0], -1);
  assert.equal(samples[1], -0.5);
  assert.equal(samples[2], 0);
  assert.equal(samples[3], 0.5);
  assert.ok(Math.abs(samples[4] - (32767 / 32768)) < 1e-7);
});
