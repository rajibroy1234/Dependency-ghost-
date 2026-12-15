import { getAnalyser, getAudioContext, seededRandom } from '../audio.ts';
import type { FeatureCurves, SynthMacros, SynthMode } from './types.ts';

const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));
let activePreview: AudioBufferSourceNode | null = null;

function resampleCurve(values: Float32Array, length: number, map: (value: number, index: number) => number) {
  const output = new Float32Array(Math.max(2, length));
  for (let i = 0; i < output.length; i++) {
    const position = i / (output.length - 1) * Math.max(0, values.length - 1);
    const low = Math.floor(position);
    const high = Math.min(values.length - 1, low + 1);
    const amount = position - low;
    const value = values.length ? values[low] * (1 - amount) + values[high] * amount : 0;
    output[i] = map(value, i);
  }
  return output;
}

export function renderFromCurves(ctx: BaseAudioContext, destination: AudioNode, features: FeatureCurves, mode: SynthMode, macros: SynthMacros, seed = 8492) {
  const start = ctx.currentTime + 0.045;
  const duration = Math.max(0.1, Math.min(6.2, features.duration));
  const frameCount = Math.min(1200, Math.max(16, features.rms.length));
  const rng = seededRandom(seed);
  const rmsMax = Math.max(0.001, ...Array.from(features.rms));
  const energyCurve = resampleCurve(features.rms, frameCount, (value) => {
    const normalized = clamp(value / rmsMax, 0, 1);
    return Math.max(0.0001, Math.pow(normalized, 0.72) * 0.68 * macros.energy);
  });
  const pitchCurve = resampleCurve(features.pitch, frameCount, (value) => {
    const base = value > 0 ? value : 165;
    const modeScale = mode === 'ui' ? 1.75 : mode === 'metal' ? 0.72 : mode === 'whoosh' ? 0.82 : mode === 'scifi' ? 1.45 : 0.98;
    return clamp(base * modeScale * 2 ** (macros.pitchShift / 12), 60, 3200);
  });
  const zcrCurve = resampleCurve(features.zcr, frameCount, (value) => clamp(value * 4.3, 0, 1));
  const toneCurve = resampleCurve(features.rms, frameCount, (_, index) => energyCurve[index] * (0.22 + (1 - zcrCurve[index]) * (mode === 'whoosh' ? 0.24 : 0.7)));
  const noiseBias = mode === 'whoosh' ? 0.82 : mode === 'metal' ? 0.3 : mode === 'ui' ? 0.25 : 0.2;
  const noiseCurve = resampleCurve(features.rms, frameCount, (_, index) => Math.max(0.0001, energyCurve[index] * (noiseBias * (0.18 + zcrCurve[index]) + macros.texture * 0.13)));
  const toneFilterCurve = resampleCurve(features.pitch, frameCount, (_, index) => clamp(pitchCurve[index] * (1.7 + macros.texture * 9), 180, 9500));
  const noiseFilterCurve = resampleCurve(features.zcr, frameCount, (value) => clamp(550 + value * 16000 + macros.texture * 4800, 220, 15000));
  const bus = ctx.createGain();
  const compressor = ctx.createDynamicsCompressor();
  compressor.threshold.value = -14;
  compressor.knee.value = 12;
  compressor.ratio.value = 6;
  compressor.attack.value = 0.004;
  compressor.release.value = 0.18;
  const dry = ctx.createGain();
  const wet = ctx.createGain();
  dry.gain.value = 0.82;
  wet.gain.value = macros.space * 0.62;
  const delay = ctx.createDelay(0.5);
  const feedback = ctx.createGain();
  delay.delayTime.value = 0.095;
  feedback.gain.value = Math.min(0.42, macros.space * 0.34);
  bus.connect(dry);
  dry.connect(compressor);
  bus.connect(delay);
  delay.connect(feedback);
  feedback.connect(delay);
  delay.connect(wet);
  wet.connect(compressor);
  compressor.connect(destination);

  const oscillator = ctx.createOscillator();
  oscillator.type = mode === 'droid' ? 'square' : mode === 'metal' ? 'triangle' : mode === 'whoosh' ? 'sine' : mode === 'scifi' ? 'sawtooth' : 'triangle';
  oscillator.frequency.setValueCurveAtTime(pitchCurve, start, duration);
  const toneGain = ctx.createGain();
  toneGain.gain.setValueCurveAtTime(toneCurve, start, duration);
  const toneFilter = ctx.createBiquadFilter();
  toneFilter.type = 'lowpass';
  toneFilter.Q.value = 0.7 + macros.texture * 9;
  toneFilter.frequency.setValueCurveAtTime(toneFilterCurve, start, duration);
  const shaper = ctx.createWaveShaper();
  const distortion = new Float32Array(256);
  const amount = 1 + macros.texture * 36;
  for (let i = 0; i < distortion.length; i++) {
    const x = i * 2 / (distortion.length - 1) - 1;
    distortion[i] = Math.tanh(x * amount);
  }
  shaper.curve = distortion;
  shaper.oversample = '2x';
  oscillator.connect(shaper);
  shaper.connect(toneFilter);
  toneFilter.connect(toneGain);
  toneGain.connect(bus);
  oscillator.start(start);
  oscillator.stop(start + duration + 0.08);

  const noiseSamples = Math.ceil(ctx.sampleRate * (duration + 0.15));
  const noiseBuffer = ctx.createBuffer(1, noiseSamples, ctx.sampleRate);
  const noiseData = noiseBuffer.getChannelData(0);
  for (let i = 0; i < noiseData.length; i++) noiseData[i] = rng() * 2 - 1;
  const noise = ctx.createBufferSource();
  noise.buffer = noiseBuffer;
  const noiseFilter = ctx.createBiquadFilter();
  noiseFilter.type = mode === 'metal' ? 'bandpass' : 'highpass';
  noiseFilter.Q.value = 0.7 + macros.texture * 2.8;
  noiseFilter.frequency.setValueCurveAtTime(noiseFilterCurve, start, duration);
  const noiseGain = ctx.createGain();
  noiseGain.gain.setValueCurveAtTime(noiseCurve, start, duration);
  noise.connect(noiseFilter);
  noiseFilter.connect(noiseGain);
  noiseGain.connect(bus);
  noise.start(start);
  noise.stop(start + duration + 0.1);

  if (mode === 'metal' || mode === 'ui' || mode === 'scifi') {
    for (let i = 0; i < features.transients.length; i++) {
      const at = start + features.transients[i];
      if (at >= start + duration) continue;
      const impact = ctx.createOscillator();
      const impactGain = ctx.createGain();
      const center = mode === 'ui' ? 1350 + rng() * 900 : mode === 'metal' ? 290 + rng() * 820 : 520 + rng() * 1200;
      impact.type = mode === 'metal' ? 'triangle' : 'sine';
      impact.frequency.setValueAtTime(center, at);
      impact.frequency.exponentialRampToValueAtTime(Math.max(75, center * (mode === 'metal' ? 0.72 : 0.42)), at + 0.26);
      impactGain.gain.setValueAtTime(0.0001, at);
      impactGain.gain.linearRampToValueAtTime(macros.energy * (mode === 'ui' ? 0.19 : 0.31), at + 0.004);
      impactGain.gain.exponentialRampToValueAtTime(0.0001, at + (mode === 'ui' ? 0.14 : 0.38));
      impact.connect(impactGain);
      impactGain.connect(bus);
      impact.start(at);
      impact.stop(at + 0.4);
    }
  }
  bus.gain.setValueAtTime(1, start);
  bus.gain.setTargetAtTime(0.0001, start + duration, 0.035);
  return duration + 0.65;
}

export async function renderFeatureOffline(features: FeatureCurves, mode: SynthMode, macros: SynthMacros, seed = 8492): Promise<AudioBuffer> {
  const sampleRate = 44100;
  const duration = Math.max(0.1, Math.min(6.2, features.duration)) + 0.8;
  const offline = new OfflineAudioContext(2, Math.ceil(sampleRate * duration), sampleRate);
  const destination = offline.createGain();
  destination.gain.value = 0.76;
  destination.connect(offline.destination);
  renderFromCurves(offline, destination, features, mode, macros, seed);
  return offline.startRendering();
}

export async function playFeatureBuffer(buffer: AudioBuffer) {
  const context = getAudioContext();
  const analyser = getAnalyser();
  if (!analyser) throw new Error('Audio output is not ready. Tap once and try again.');
  if (context.state === 'suspended') await context.resume();
  if (activePreview) {
    try { activePreview.stop(); activePreview.disconnect(); } catch { /* already ended */ }
    activePreview = null;
  }
  const source = context.createBufferSource();
  source.buffer = buffer;
  source.connect(analyser);
  activePreview = source;
  source.onended = () => { if (activePreview === source) activePreview = null; };
  source.start();
  return source;
}
