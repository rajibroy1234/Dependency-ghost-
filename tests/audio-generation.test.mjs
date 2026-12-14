import assert from 'node:assert/strict';
import test from 'node:test';
import { curveValue, getAudioContext, seededRandom, setVolume } from '../src/audio.ts';

test('seeded synthesis random source repeats for a matching seed', () => {
  const first = seededRandom(8492);
  const repeat = seededRandom(8492);
  const other = seededRandom(8493);
  const a = Array.from({ length: 12 }, () => first());
  const b = Array.from({ length: 12 }, () => repeat());
  const c = Array.from({ length: 12 }, () => other());
  assert.deepEqual(a, b);
  assert.notDeepEqual(a, c);
  assert.ok(a.every((value) => value >= 0 && value < 1));
});

test('Bezier easing maps endpoints and changes the motion envelope', () => {
  const linear = [0, 0, 1, 1];
  const delayed = [0.8, 0, 0.9, 1];
  assert.equal(curveValue(0, delayed), 0);
  assert.equal(curveValue(1, delayed), 1);
  assert.ok(Math.abs(curveValue(0.5, linear) - 0.5) < 0.001);
  assert.ok(curveValue(0.5, delayed) < 0.3);
});

test('mute chosen before the first preview is applied when audio initializes', () => {
  let masterGain;
  class FakeNode { connect() {} }
  class FakeGain extends FakeNode {
    constructor() {
      super();
      this.gain = { value: 1, setTargetAtTime(value) { this.value = value; } };
    }
  }
  class FakeAnalyser extends FakeNode {
    fftSize = 0;
    smoothingTimeConstant = 0;
  }
  class FakeAudioContext {
    currentTime = 0;
    state = 'running';
    destination = new FakeNode();
    createAnalyser() { return new FakeAnalyser(); }
    createGain() { return (masterGain = new FakeGain()); }
  }

  const original = globalThis.AudioContext;
  globalThis.AudioContext = FakeAudioContext;
  try {
    setVolume(0);
    getAudioContext();
    assert.equal(masterGain.gain.value, 0);
    setVolume(0.72);
    assert.equal(masterGain.gain.value, 0.72);
  } finally {
    globalThis.AudioContext = original;
  }
});
