import assert from 'node:assert/strict';
import test from 'node:test';
import { makeDemoFeatures } from '../src/dsp/featureExtractor.ts';
import { featureJsSnippet } from '../src/dsp/featureExporters.ts';

test('copied JavaScript recipe is compact and contains only extracted curves', () => {
  const recipe = featureJsSnippet(makeDemoFeatures('hello'), 'droid', { pitchShift: 0, texture: 0.28, energy: 0.72, space: 0.18 });
  assert.ok(new TextEncoder().encode(recipe).length < 3000, `recipe should stay below 3 KB, got ${recipe.length} characters`);
  assert.match(recipe, /features\.pitch/);
  assert.match(recipe, /Web Audio recipe/);
  assert.doesNotMatch(recipe, /recordingSamples|rawAudio|Float32Array\(\[.*?\]\)/s);
});
