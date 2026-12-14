import { audioBridge, type StudioMode } from '../core/audioBridge';
import { euclideanPattern, mulberry32 } from '../core/seedRandom';
import type { ObjectAction, ObjectProfile } from '../data/objects';
import { classifyYamnet, type YamnetClass } from './micAiClassifier';

export type { YamnetClass } from './micAiClassifier';

let context: AudioContext | null = null;
let master: GainNode | null = null;
let analyser: AnalyserNode | null = null;
let recordingDestination: MediaStreamAudioDestinationNode | null = null;
let micAnalyser: AnalyserNode | null = null;
let bedCleanup: (() => void) | null = null;
let micCleanup: (() => void) | null = null;

function ensureGraph(): AudioContext {
  if (!context) {
    context = new AudioContext({ latencyHint: 'interactive' });
    master = context.createGain();
    analyser = context.createAnalyser();
    analyser.fftSize = 2048;
    analyser.smoothingTimeConstant = 0.78;
    recordingDestination = context.createMediaStreamDestination();
    master.gain.value = 0.72;
    master.connect(analyser);
    analyser.connect(context.destination);
    analyser.connect(recordingDestination);
  }
  if (context.state === 'suspended') void context.resume();
  return context;
}

export function getVisualAnalyser(): AnalyserNode | null {
  return micAnalyser || analyser;
}

export async function getRecordingAudioStream(): Promise<MediaStream> {
  ensureGraph();
  if (!recordingDestination) throw new Error('Audio output is not ready');
  return recordingDestination.stream;
}

function output(): GainNode {
  ensureGraph();
  if (!master) throw new Error('Audio output is not ready');
  return master;
}

export function setMasterVolume(value: number): void {
  const target = output();
  target.gain.setTargetAtTime(Math.max(0, Math.min(1, value)), ensureGraph().currentTime, 0.035);
}

function noiseBuffer(duration: number, tint = 0): AudioBuffer {
  const ctx = ensureGraph();
  const length = Math.max(1, Math.floor(ctx.sampleRate * duration));
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  let last = 0;
  for (let i = 0; i < length; i += 1) {
    const white = Math.random() * 2 - 1;
    last = last * (tint ? 0.94 : 0.28) + white * (tint ? 0.06 : 0.72);
    data[i] = tint ? last : white;
  }
  return buffer;
}

function oneShotTone(frequency: number, when: number, duration: number, level: number, type: OscillatorType = 'sine', detune = 0): void {
  const ctx = ensureGraph();
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  const filter = ctx.createBiquadFilter();
  osc.type = type;
  osc.frequency.setValueAtTime(Math.max(24, frequency), when);
  if (detune) osc.detune.setValueAtTime(detune, when);
  filter.type = 'lowpass';
  filter.frequency.setValueAtTime(Math.max(280, frequency * 5), when);
  gain.gain.setValueAtTime(0.0001, when);
  gain.gain.exponentialRampToValueAtTime(Math.max(0.001, level), when + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.0001, when + Math.max(0.08, duration));
  osc.connect(filter); filter.connect(gain); gain.connect(output());
  osc.start(when); osc.stop(when + duration + 0.04);
  osc.onended = () => { osc.disconnect(); filter.disconnect(); gain.disconnect(); };
}

function oneShotNoise(when: number, duration: number, level: number, cutoff: number, kind: BiquadFilterType = 'bandpass'): void {
  const ctx = ensureGraph();
  const source = ctx.createBufferSource();
  const filter = ctx.createBiquadFilter();
  const gain = ctx.createGain();
  source.buffer = noiseBuffer(duration + 0.05, cutoff < 300 ? 1 : 0);
  filter.type = kind;
  filter.frequency.setValueAtTime(cutoff, when);
  filter.Q.value = kind === 'highpass' ? 0.4 : 0.8;
  gain.gain.setValueAtTime(Math.max(0.001, level), when);
  gain.gain.exponentialRampToValueAtTime(0.0001, when + Math.max(0.08, duration));
  source.connect(filter); filter.connect(gain); gain.connect(output());
  source.start(when); source.stop(when + duration + 0.03);
  source.onended = () => { source.disconnect(); filter.disconnect(); gain.disconnect(); };
}

function stopBed(): void {
  bedCleanup?.();
  bedCleanup = null;
}

function stopMic(): void {
  micCleanup?.();
  micCleanup = null;
  micAnalyser = null;
}

export function stopStudioAudio(): void {
  stopBed();
  stopMic();
  audioBridge.bass = 0; audioBridge.mid = 0; audioBridge.treble = 0;
  audioBridge.waveHeight = 0; audioBridge.lightning = 0; audioBridge.isDrop = false;
  audioBridge.detectedClass = 'Quiet'; audioBridge.confidence = 0;
}

export async function startMusic(options: { bpm: number; seed: number; intensity: number }): Promise<void> {
  const ctx = ensureGraph();
  stopBed(); stopMic();
  audioBridge.mode = 'music';
  const rng = mulberry32(options.seed);
  const kick = euclideanPattern(4, 16, 0);
  const snare = euclideanPattern(4, 16, 4);
  const hats = euclideanPattern(11, 16, 0);
  const scale = [0, 3, 5, 7, 10, 12, 15, 17];
  const base = 65.406;
  let melodyIndex = 3;
  let step = 0;
  let nextTime = ctx.currentTime + 0.06;
  let isRunning = true;
  const activeOscillators: OscillatorNode[] = [];

  const scheduleStep = (index: number, time: number) => {
    const beatLength = 60 / Math.max(50, Math.min(170, options.bpm));
    const formPosition = index % 256;
    const formGain = formPosition < 64 ? 0.62 : formPosition < 128 ? 0.82 : formPosition < 192 ? 1 : 0.72;
    audioBridge.isDrop = formPosition >= 128 && formPosition < 192;
    if (kick[index % 16]) {
      oneShotTone(112, time, 0.2, 0.62 * options.intensity * formGain, 'sine');
      audioBridge.pulse = 1;
    }
    if (snare[index % 16]) {
      oneShotNoise(time, 0.14, 0.22 * options.intensity * formGain, 1800, 'highpass');
      oneShotTone(178, time, 0.11, 0.13 * options.intensity * formGain, 'triangle');
    }
    if (hats[index % 16]) oneShotNoise(time, 0.035, 0.09 * options.intensity * formGain, 7600, 'highpass');
    if (index % 4 === 0) {
      const transition = rng();
      const jump = transition < 0.12 ? -2 : transition < 0.31 ? -1 : transition < 0.63 ? 0 : transition < 0.88 ? 1 : 2;
      melodyIndex = (melodyIndex + jump + scale.length) % scale.length;
      const scaleDegree = scale[melodyIndex];
      const octave = rng() > 0.68 ? 2 : 1;
      const freq = base * Math.pow(2, scaleDegree / 12) * octave;
      oneShotTone(freq, time, beatLength * (rng() > 0.5 ? 0.43 : 0.8), 0.11 * options.intensity * formGain, rng() > 0.55 ? 'triangle' : 'sine');
      audioBridge.pulse = Math.max(audioBridge.pulse, 0.42);
    }
  };

  const scheduler = window.setInterval(() => {
    if (!isRunning) return;
    const beatLength = 60 / Math.max(50, Math.min(170, options.bpm));
    while (nextTime < ctx.currentTime + 0.12) {
      scheduleStep(step, nextTime);
      nextTime += beatLength / 4;
      step += 1;
    }
  }, 25);
  bedCleanup = () => {
    isRunning = false;
    window.clearInterval(scheduler);
    activeOscillators.forEach((osc) => { try { osc.stop(); } catch { /* already stopped */ } });
  };
}

export async function startAmbient(preset: string, intensity = 0.7): Promise<void> {
  const ctx = ensureGraph();
  stopBed(); stopMic();
  audioBridge.mode = 'nature';
  const source = ctx.createBufferSource();
  const filter = ctx.createBiquadFilter();
  const gain = ctx.createGain();
  const lfo = ctx.createOscillator();
  const lfoGain = ctx.createGain();
  const lower = preset.toLowerCase();
  const isFire = lower.includes('fire') || lower.includes('ember');
  const isRain = lower.includes('rain') || lower.includes('storm');
  const isWind = lower.includes('wind') || lower.includes('forest');
  const isOcean = lower.includes('ocean') || lower.includes('water') || lower.includes('wave');
  source.buffer = noiseBuffer(4, isOcean || isWind ? 1 : 0);
  source.loop = true;
  filter.type = isRain ? 'highpass' : isFire ? 'bandpass' : 'lowpass';
  filter.frequency.value = isRain ? 4600 : isFire ? 1250 : isWind ? 680 : 360;
  filter.Q.value = 0.5;
  gain.gain.value = 0.16 * intensity;
  lfo.type = 'sine'; lfo.frequency.value = isOcean ? 0.14 : isWind ? 0.08 : isFire ? 4.2 : 0.6;
  lfoGain.gain.value = isFire ? 0.09 * intensity : 0.11 * intensity;
  lfo.connect(lfoGain); lfoGain.connect(gain.gain);
  source.connect(filter); filter.connect(gain); gain.connect(output());
  source.start(); lfo.start();
  const timers: number[] = [];
  if (isFire) {
    const crackle = window.setInterval(() => {
      if (Math.random() > 0.46) return;
      oneShotNoise(ctx.currentTime, 0.025 + Math.random() * 0.045, 0.035 + Math.random() * 0.055 * intensity, 900 + Math.random() * 3600, 'bandpass');
      audioBridge.pulse = Math.max(audioBridge.pulse, 0.22);
    }, 145);
    timers.push(crackle);
  }
  if (lower.includes('storm') || lower.includes('thunder')) {
    const strike = () => {
      const when = ctx.currentTime;
      audioBridge.lightning = 1;
      oneShotNoise(when, 0.55, 0.28 * intensity, 180, 'lowpass');
      oneShotTone(52, when, 1.7, 0.32 * intensity, 'sine');
      window.setTimeout(() => { audioBridge.lightning = 0; }, 300);
    };
    const timer = window.setInterval(strike, 7500 + Math.random() * 5500);
    timers.push(timer);
  }
  bedCleanup = () => {
    timers.forEach(window.clearInterval);
    try { source.stop(); lfo.stop(); } catch { /* stopped */ }
    source.disconnect(); filter.disconnect(); gain.disconnect(); lfo.disconnect(); lfoGain.disconnect();
  };
}

export async function triggerObjectAction(profile: ObjectProfile, action: ObjectAction): Promise<void> {
  const ctx = ensureGraph();
  stopBed();
  const now = ctx.currentTime + 0.015;
  const intensity = Math.max(0.1, Math.min(1, action.intensity));
  const frequency = Math.max(30, action.frequencyHz || profile.baseFreqs[0]);
  const driver = action.driver.toLowerCase();
  audioBridge.pulse = 1;
  audioBridge.waveHeight = Math.min(1, 0.35 + intensity * 0.6);
  audioBridge.detectedClass = action.label;
  if (driver.includes('noise') || driver.includes('rain') || driver.includes('wind') || driver.includes('hiss') || driver.includes('spray') || driver.includes('rattle') || driver.includes('crackle') || profile.noiseMix > 0.48) {
    oneShotNoise(now, action.durationMs / 1000, 0.24 * intensity * (0.5 + profile.noiseMix), frequency * 2.6, driver.includes('hiss') ? 'highpass' : 'bandpass');
  }
  const frequencies = [frequency, ...profile.baseFreqs.slice(0, 2)];
  frequencies.forEach((hz, index) => oneShotTone(hz, now + index * 0.012, action.durationMs / 1000 * (index === 0 ? 0.66 : 0.84), 0.18 * intensity / (index + 1), index === 0 ? 'triangle' : 'sine', index === 1 ? 3 : -2));
  if (driver.includes('burst') || driver.includes('impact') || driver.includes('shatter') || driver.includes('strike') || driver.includes('snap')) {
    oneShotNoise(now, Math.min(0.38, action.durationMs / 2400), 0.22 * intensity, Math.max(400, frequency * 1.8), 'highpass');
  }
}

function resampleTo16k(input: Float32Array, sourceRate: number): Float32Array {
  const desiredSamples = 15360;
  const outputSamples = Math.min(desiredSamples, Math.round(input.length * 16000 / sourceRate));
  const outputSamplesArray = new Float32Array(desiredSamples);
  for (let i = 0; i < outputSamples; i += 1) {
    const sourcePosition = i * sourceRate / 16000;
    const left = Math.floor(sourcePosition);
    const right = Math.min(input.length - 1, left + 1);
    const mix = sourcePosition - left;
    outputSamplesArray[i] = (input[left] * (1 - mix) + input[right] * mix) || 0;
  }
  return outputSamplesArray;
}

export async function startMicrophone(onResult: (classes: YamnetClass[], status: string) => void): Promise<void> {
  const ctx = ensureGraph();
  stopBed(); stopMic();
  if (!navigator.mediaDevices?.getUserMedia) throw new Error('Microphone capture is not available in this browser.');
  const stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: false, autoGainControl: false } });
  const source = ctx.createMediaStreamSource(stream);
  const nextAnalyser = ctx.createAnalyser();
  const recordGain = ctx.createGain();
  nextAnalyser.fftSize = 32768;
  nextAnalyser.smoothingTimeConstant = 0.2;
  source.connect(nextAnalyser);
  recordGain.gain.value = 0.62;
  source.connect(recordGain);
  if (recordingDestination) recordGain.connect(recordingDestination);
  micAnalyser = nextAnalyser;
  audioBridge.mode = 'live';
  let busy = false;
  let stopped = false;
  const timer = window.setInterval(async () => {
    if (busy || stopped) return;
    busy = true;
    const timeData = new Float32Array(nextAnalyser.fftSize);
    nextAnalyser.getFloatTimeDomainData(timeData);
    const waveform = resampleTo16k(timeData, ctx.sampleRate);
    try {
      onResult(await classifyYamnet(waveform), 'YAMNet · local model');
    } catch (error) {
      const fallback = classifySignal(timeData, nextAnalyser);
      onResult(fallback, `Signal fallback · ${error instanceof Error ? error.message : 'model unavailable'}`);
    } finally {
      busy = false;
    }
  }, 1200);
  micCleanup = () => {
    stopped = true; window.clearInterval(timer);
    stream.getTracks().forEach((track) => track.stop());
    source.disconnect(); nextAnalyser.disconnect(); recordGain.disconnect();
    if (micAnalyser === nextAnalyser) micAnalyser = null;
  };
}

function classifySignal(timeData: Float32Array, fft: AnalyserNode): YamnetClass[] {
  const spectrum = new Uint8Array(fft.frequencyBinCount);
  fft.getByteFrequencyData(spectrum);
  let low = 0, mid = 0, high = 0, rms = 0;
  for (let i = 0; i < spectrum.length; i += 1) {
    const value = spectrum[i] / 255;
    if (i < spectrum.length * 0.12) low += value;
    else if (i < spectrum.length * 0.52) mid += value;
    else high += value;
  }
  for (const value of timeData) rms += value * value;
  rms = Math.sqrt(rms / timeData.length);
  const total = Math.max(0.001, low + mid + high);
  const features = { low: low / total, mid: mid / total, high: high / total };
  const label = rms < 0.01 ? 'Silence' : features.low > 0.52 ? 'Wind / low rumble' : features.high > 0.52 ? 'Rain / hiss' : features.mid > 0.48 ? 'Speech / activity' : 'Ambient sound';
  return [{ className: label, score: Math.min(0.78, 0.42 + rms * 4) }];
}
