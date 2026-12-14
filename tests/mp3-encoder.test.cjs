const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const test = require('node:test');

const bundlePath = path.join(__dirname, '..', 'public', 'lame.min.js');

test('local browser LAME bundle encodes and flushes stereo PCM', () => {
  const window = {};
  window.window = window;
  window.self = window;
  const sandbox = { window, self: window, console };
  vm.runInNewContext(fs.readFileSync(bundlePath, 'utf8'), sandbox, { filename: 'lame.min.js' });

  assert.equal(typeof window.lamejs?.Mp3Encoder, 'function');
  const encoder = new window.lamejs.Mp3Encoder(2, 44100, 192);
  const left = new Int16Array(4096);
  const right = new Int16Array(4096);
  for (let i = 0; i < left.length; i += 1) {
    left[i] = Math.round(Math.sin((2 * Math.PI * 440 * i) / 44100) * 9000);
    right[i] = Math.round(Math.sin((2 * Math.PI * 660 * i) / 44100) * 9000);
  }

  const encoded = encoder.encodeBuffer(left, right);
  const tail = encoder.flush();
  assert.ok(encoded.length + tail.length > 0, 'encoder should return MP3 bytes');
});
