import assert from 'node:assert/strict';
import test from 'node:test';
import { extractFeatures, makeDemoFeatures } from '../src/dsp/featureExtractor.ts';

test('YIN tracks the fundamental of a steady 220 Hz tone', () => {
  const sampleRate = 44100;
  const samples = new Float32Array(sampleRate * 0.7);
  for (let i = 0; i < samples.length; i++) samples[i] = Math.sin(2 * Math.PI * 220 * i / sampleRate) * 0.55;
  const features = extractFeatures(samples, sampleRate);
  const voiced = Array.from(features.pitch).filter((hz) => hz > 0);
  const mean = voiced.reduce((sum, hz) => sum + hz, 0) / voiced.length;
  assert.ok(voiced.length > 30, `expected a voiced pitch track, got ${voiced.length} frames`);
  assert.ok(mean > 205 && mean < 235, `expected ~220 Hz, got ${mean.toFixed(1)} Hz`);
  assert.ok(features.rms.length > 50);
  assert.ok(features.zcr.every((value) => value >= 0 && value <= 1));
});

test('demo sources expose feature curves without microphone access', () => {
  for (const kind of ['woosh-boom', 'tik-pop', 'hello']) {
    const features = makeDemoFeatures(kind);
    assert.ok(features.rms.length > 20);
    assert.equal(features.rms.length, features.pitch.length);
    assert.equal(features.rms.length, features.zcr.length);
    assert.ok(features.duration > 0);
  }
  assert.equal(makeDemoFeatures('hello').speechCadence, true);
});

test('YIN retains low-register fundamentals near the 80 Hz lower bound', () => {
  const sampleRate = 44100;
  const samples = new Float32Array(sampleRate * 0.65);
  for (let i = 0; i < samples.length; i++) samples[i] = Math.sin(2 * Math.PI * 90 * i / sampleRate) * 0.6;
  const features = extractFeatures(samples, sampleRate);
  const voiced = Array.from(features.pitch).filter((hz) => hz > 0);
  const mean = voiced.reduce((sum, hz) => sum + hz, 0) / voiced.length;
  assert.ok(voiced.length > 25, `expected low-pitch frames, got ${voiced.length}`);
  assert.ok(mean > 82 && mean < 98, `expected ~90 Hz, got ${mean.toFixed(1)} Hz`);
});
