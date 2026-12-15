import type { FeatureCurves } from './types';

const FRAME_MS = 20;
const HOP_MS = 10;

export function extractFeatures(samples: Float32Array, sampleRate: number, source = 'Microphone take'): FeatureCurves {
  if (samples.length < sampleRate * 0.08) throw new Error('That take was too short. Hold to record for at least a fraction of a second.');
  const frameSize = Math.max(256, Math.round(sampleRate * FRAME_MS / 1000));
  const hopSize = Math.max(128, Math.round(sampleRate * HOP_MS / 1000));
  const count = Math.max(1, Math.floor((samples.length - frameSize) / hopSize) + 1);
  const rms = new Float32Array(count);
  const pitch = new Float32Array(count);
  const zcr = new Float32Array(count);
  const transients: number[] = [];

  for (let frame = 0; frame < count; frame++) {
    const start = frame * hopSize;
    let sumSquares = 0;
    let crossings = 0;
    let prior = samples[start];
    for (let i = 0; i < frameSize; i++) {
      const value = samples[start + i] ?? 0;
      sumSquares += value * value;
      if ((prior < 0 && value >= 0) || (prior >= 0 && value < 0)) crossings++;
      prior = value;
    }
    const level = Math.sqrt(sumSquares / frameSize);
    rms[frame] = level;
    zcr[frame] = crossings / frameSize;
    pitch[frame] = yinPitch(samples, start, frameSize, sampleRate);
    if (frame > 0 && level - rms[frame - 1] > 0.075 && level > 0.12) transients.push(frame * HOP_MS / 1000);
  }

  const peak = Math.max(...Array.from(rms));
  const gate = Math.max(0.009, peak * 0.055);
  for (let i = 0; i < count; i++) {
    if (rms[i] < gate) { rms[i] = 0; pitch[i] = 0; }
  }
  smoothPitch(pitch);
  const cadenceHz = estimateCadence(rms, HOP_MS / 1000);
  return {
    sampleRate,
    hopSeconds: HOP_MS / 1000,
    duration: samples.length / sampleRate,
    rms,
    pitch,
    zcr,
    transients: Float32Array.from(transients),
    cadenceHz,
    speechCadence: cadenceHz >= 3 && cadenceHz <= 7,
    source,
  };
}

function yinPitch(samples: Float32Array, start: number, frameSize: number, sampleRate: number): number {
  const stride = sampleRate > 24000 ? 2 : 1;
  const rate = sampleRate / stride;
  const size = Math.floor(frameSize / stride);
  const minLag = Math.max(2, Math.floor(rate / 900));
  const maxLag = Math.min(Math.floor(rate / 80), size - 2);
  const difference = new Float32Array(maxLag + 1);
  let frameEnergy = 0;
  for (let i = 0; i < size; i++) { const v = samples[start + i * stride] ?? 0; frameEnergy += v * v; }
  if (frameEnergy / size < 0.000025 || maxLag <= minLag) return 0;
  for (let lag = 1; lag <= maxLag; lag++) {
    let sum = 0;
    for (let i = 0; i < size - lag; i++) {
      const delta = (samples[start + i * stride] ?? 0) - (samples[start + (i + lag) * stride] ?? 0);
      sum += delta * delta;
    }
    difference[lag] = sum;
  }
  let running = 0;
  const cmndf = new Float32Array(maxLag + 1);
  cmndf[0] = 1;
  for (let lag = 1; lag <= maxLag; lag++) {
    running += difference[lag];
    cmndf[lag] = running ? difference[lag] * lag / running : 1;
  }
  let chosen = -1;
  for (let lag = minLag; lag < maxLag; lag++) {
    if (cmndf[lag] < 0.14) {
      while (lag + 1 < maxLag && cmndf[lag + 1] < cmndf[lag]) lag++;
      chosen = lag;
      break;
    }
  }
  if (chosen < 0) {
    let best = 1;
    for (let lag = minLag; lag <= maxLag; lag++) if (cmndf[lag] < best) { best = cmndf[lag]; chosen = lag; }
    if (best > 0.34) return 0;
  }
  const left = cmndf[Math.max(minLag, chosen - 1)] ?? cmndf[chosen];
  const center = cmndf[chosen];
  const right = cmndf[Math.min(maxLag, chosen + 1)];
  const denom = left - 2 * center + right;
  const shift = denom ? 0.5 * (left - right) / denom : 0;
  const frequency = rate / (chosen + shift);
  return frequency >= 80 && frequency <= 900 ? frequency : 0;
}

function smoothPitch(pitch: Float32Array) {
  const copy = Float32Array.from(pitch);
  for (let i = 1; i < pitch.length - 1; i++) {
    const valid = [copy[i - 1], copy[i], copy[i + 1]].filter((value) => value > 0).sort((a, b) => a - b);
    if (valid.length) pitch[i] = valid[Math.floor(valid.length / 2)];
  }
}

function estimateCadence(rms: Float32Array, hop: number) {
  if (rms.length < 3) return 0;
  const peak = Math.max(...Array.from(rms));
  const threshold = peak * 0.48;
  const peaks: number[] = [];
  for (let i = 1; i < rms.length - 1; i++) {
    if (rms[i] >= threshold && rms[i] > rms[i - 1] && rms[i] >= rms[i + 1] && (!peaks.length || i - peaks[peaks.length - 1] > 8)) peaks.push(i);
  }
  if (peaks.length < 2) return 0;
  const gaps = peaks.slice(1).map((index, i) => (index - peaks[i]) * hop);
  const average = gaps.reduce((a, b) => a + b, 0) / gaps.length;
  return average > 0 ? 1 / average : 0;
}

export function makeDemoFeatures(kind: 'woosh-boom' | 'tik-pop' | 'hello'): FeatureCurves {
  const duration = kind === 'hello' ? 1.45 : kind === 'woosh-boom' ? 1.05 : 0.48;
  const hopSeconds = HOP_MS / 1000;
  const count = Math.ceil(duration / hopSeconds);
  const rms = new Float32Array(count);
  const pitch = new Float32Array(count);
  const zcr = new Float32Array(count);
  const transients: number[] = [];
  for (let i = 0; i < count; i++) {
    const t = i * hopSeconds;
    const env = kind === 'woosh-boom'
      ? (t < 0.62 ? Math.sin(Math.PI * t / 0.72) * 0.36 : Math.exp(-(t - 0.62) * 5) * 0.95)
      : kind === 'tik-pop'
        ? (t < 0.16 ? Math.exp(-t * 15) * 0.8 : t > 0.2 ? Math.exp(-(t - 0.2) * 8) * 0.52 : 0.02)
        : (0.15 + Math.max(0, Math.sin(t * 14)) * 0.36) * Math.min(1, t * 12) * Math.max(0.18, 1 - t / 1.8);
    rms[i] = Math.max(0, env);
    pitch[i] = kind === 'hello' ? 155 + Math.sin(t * 8) * 38 + Math.sin(t * 2.1) * 22 : kind === 'tik-pop' ? (t < 0.12 ? 420 : 250) : (t < 0.62 ? 180 + 110 * t : 105);
    zcr[i] = kind === 'woosh-boom' ? (t < 0.62 ? 0.34 : 0.08) : kind === 'tik-pop' ? (t < 0.12 ? 0.22 : 0.04) : (0.16 + Math.max(0, Math.sin(t * 18)) * 0.11);
    if ((kind === 'woosh-boom' && Math.abs(t - 0.63) < hopSeconds / 2) || (kind === 'tik-pop' && i === 1)) transients.push(t);
  }
  return { sampleRate: 44100, hopSeconds, duration, rms, pitch, zcr, transients: Float32Array.from(transients), cadenceHz: kind === 'hello' ? 4.2 : 0, speechCadence: kind === 'hello', source: kind === 'hello' ? 'Hello Good Morning demo' : kind === 'tik-pop' ? 'Tik-Pop demo' : 'Vwoosh-Boom demo' };
}
