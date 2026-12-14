import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import vm from 'node:vm';
import { encodeMp3, encodeWav } from '../src/exporters.ts';

const root = dirname(dirname(fileURLToPath(import.meta.url)));

function audioBuffer(sampleCount = 4096) {
  const left = new Float32Array(sampleCount);
  const right = new Float32Array(sampleCount);
  for (let i = 0; i < sampleCount; i += 1) {
    left[i] = Math.sin((2 * Math.PI * 440 * i) / 44100) * 0.35;
    right[i] = Math.sin((2 * Math.PI * 660 * i) / 44100) * 0.35;
  }
  return {
    numberOfChannels: 2,
    length: sampleCount,
    sampleRate: 44100,
    getChannelData(channel) { return channel === 0 ? left : right; },
  };
}

test('WAV export produces a stereo PCM16 RIFF/WAVE container', async () => {
  const source = audioBuffer(5);
  const wav = encodeWav(source);
  const bytes = new Uint8Array(await wav.arrayBuffer());
  const view = new DataView(bytes.buffer);
  assert.equal(wav.type, 'audio/wav');
  assert.equal(bytes.length, 44 + 5 * 2 * 2);
  assert.equal(new TextDecoder().decode(bytes.subarray(0, 4)), 'RIFF');
  assert.equal(new TextDecoder().decode(bytes.subarray(8, 12)), 'WAVE');
  assert.equal(view.getUint16(20, true), 1);
  assert.equal(view.getUint16(22, true), 2);
  assert.equal(view.getUint16(34, true), 16);
  assert.equal(view.getUint32(40, true), 20);
});

test('MP3 export returns a non-empty audio/mpeg Blob using the browser bundle', async () => {
  const window = {};
  window.window = window;
  window.self = window;
  vm.runInNewContext(readFileSync(join(root, 'public/lame.min.js'), 'utf8'), { window, self: window, console });
  const original = globalThis.window;
  globalThis.window = window;
  try {
    const mp3 = encodeMp3(audioBuffer());
    assert.equal(mp3.type, 'audio/mpeg');
    assert.ok(mp3.size > 0);
    const bytes = new Uint8Array(await mp3.arrayBuffer());
    assert.ok(bytes.some((byte) => byte !== 0));
  } finally {
    if (original === undefined) delete globalThis.window;
    else globalThis.window = original;
  }
});
