import assert from 'node:assert/strict';
import test from 'node:test';
import {
  ARTWORK_HEIGHT,
  ARTWORK_LAYERS,
  ARTWORK_WIDTH,
  createSeededRandom,
  renderArtwork,
  resolveVisibleLayers,
} from '../src/artwork/renderer.ts';

const allActive = Object.fromEntries(ARTWORK_LAYERS.map(({ key }) => [key, true]));

function fakeContext(width = 1288, height = 724) {
  const calls = [];
  const gradients = [];
  const gradient = (kind, args) => {
    const value = { kind, args, stops: [], addColorStop(offset, color) { this.stops.push([offset, color]); } };
    gradients.push(value);
    return value;
  };
  const methods = new Set([
    'save', 'restore', 'scale', 'translate', 'rotate', 'beginPath', 'moveTo', 'lineTo',
    'quadraticCurveTo', 'bezierCurveTo', 'closePath', 'fill', 'stroke', 'fillRect',
    'strokeRect', 'ellipse', 'arc', 'clip', 'setLineDash',
  ]);
  const target = {
    canvas: { width, height },
    createLinearGradient(...args) { calls.push(['createLinearGradient', ...args]); return gradient('linear', args); },
    createRadialGradient(...args) { calls.push(['createRadialGradient', ...args]); return gradient('radial', args); },
  };
  const context = new Proxy(target, {
    get(object, property) {
      if (property in object) return object[property];
      if (methods.has(property)) return (...args) => { calls.push([property, ...args]); };
      return undefined;
    },
    set(object, property, value) { object[property] = value; return true; },
  });
  return { context, calls, gradients };
}

test('exports the canonical artboard and eight back-to-front, human-readable layers', () => {
  assert.equal(ARTWORK_WIDTH, 2576);
  assert.equal(ARTWORK_HEIGHT, 1449);
  assert.deepEqual(ARTWORK_LAYERS.map(({ key }) => key), [
    'bedsheet', 'phone', 'box', 'cable', 'handle', 'cup', 'tea', 'biscuit',
  ]);
  assert.equal(ARTWORK_LAYERS.length, 8);
  assert.ok(ARTWORK_LAYERS.every(({ label }) => typeof label === 'string' && label.length > 3));
});

test('seeded random stream is repeatable and changes with the seed', () => {
  const stream = (seed) => Array.from({ length: 12 }, createSeededRandom(seed));
  assert.deepEqual(stream(2026), stream(2026));
  assert.notDeepEqual(stream(2026), stream(2027));
  assert.ok(stream(-1).every((value) => value >= 0 && value < 1));
});

test('visible layer resolution respects reveal step and active-layer switches', () => {
  assert.deepEqual(resolveVisibleLayers(allActive), ARTWORK_LAYERS.map(({ key }) => key));
  assert.deepEqual(resolveVisibleLayers(allActive, 3), ['bedsheet', 'phone', 'box']);
  assert.deepEqual(resolveVisibleLayers(allActive, 0), []);
  assert.deepEqual(resolveVisibleLayers(allActive, 999), ARTWORK_LAYERS.map(({ key }) => key));
  const selected = { ...allActive, phone: false, handle: false, tea: false };
  assert.deepEqual(resolveVisibleLayers(selected, 7), ['bedsheet', 'box', 'cable', 'cup']);
});

test('renderer scales to the target canvas and repeats identical draw operations for equal options', () => {
  const options = { seed: 481, activeLayers: allActive, showTexture: true };
  const first = fakeContext();
  const second = fakeContext();
  renderArtwork(first.context, options);
  renderArtwork(second.context, options);
  assert.deepEqual(first.calls, second.calls);
  assert.deepEqual(first.calls[0], ['save']);
  assert.deepEqual(first.calls[1], ['scale', 0.5, 724 / ARTWORK_HEIGHT]);
  assert.deepEqual(first.calls.at(-1), ['restore']);
  assert.ok(first.gradients.length > 10);
  assert.ok(first.calls.some(([name]) => name === 'setLineDash'));
});

test('texture can be suppressed and background can be omitted independently of the layers', () => {
  const plain = fakeContext();
  renderArtwork(plain.context, {
    seed: 3,
    activeLayers: { ...allActive, bedsheet: false, phone: false, box: false, cable: false, handle: false, cup: false, tea: false, biscuit: false },
    showTexture: false,
    includeBackground: false,
  });
  assert.deepEqual(plain.calls, [['save'], ['scale', 0.5, 724 / ARTWORK_HEIGHT], ['restore']]);

  const untextured = fakeContext();
  renderArtwork(untextured.context, { seed: 3, activeLayers: allActive, showTexture: false });
  assert.equal(untextured.calls.some(([name]) => name === 'setLineDash'), false);
  const textured = fakeContext();
  renderArtwork(textured.context, { seed: 3, activeLayers: allActive, showTexture: true });
  assert.ok(textured.calls.some(([name]) => name === 'setLineDash'));
});
