import JSZip from 'jszip';
import { encodeMp3, encodeWav } from '../exporters.ts';
import { renderFeatureOffline } from './resynthesizer.ts';
import type { FeatureCurves, SynthMacros, SynthMode } from './types.ts';

function download(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = name;
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 30_000);
}

function slug(value: string) { return value.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''); }

export async function exportFeatureAudio(features: FeatureCurves, mode: SynthMode, macros: SynthMacros, seed: number, format: 'wav' | 'mp3') {
  const buffer = await renderFeatureOffline(features, mode, macros, seed);
  download(format === 'wav' ? encodeWav(buffer) : encodeMp3(buffer), `mouth-to-sfx-${slug(features.source)}-${mode}.${format}`);
}

export async function exportFeaturePack(features: FeatureCurves, mode: SynthMode, macros: SynthMacros, seed: number) {
  const zip = new JSZip();
  const variations: Array<{ file: string; seed: number; mode: SynthMode }> = [];
  for (let i = 0; i < 4; i++) {
    const variationSeed = (seed + i * 7919) >>> 0;
    const buffer = await renderFeatureOffline(features, mode, { ...macros, pitchShift: macros.pitchShift + (i - 1.5) * 0.35, texture: Math.min(1, macros.texture + i * 0.035) }, variationSeed);
    const filename = `variation-${i + 1}-${mode}.wav`;
    zip.file(filename, encodeWav(buffer));
    variations.push({ file: filename, seed: variationSeed, mode });
  }
  zip.file('metadata.json', JSON.stringify({ app: 'Mouth to SFX', source: features.source, format: 'WAV / PCM 16-bit', variations }, null, 2));
  download(await zip.generateAsync({ type: 'blob', compression: 'DEFLATE' }), `mouth-to-sfx-${mode}-4-variations.zip`);
}

export function featureJsSnippet(features: FeatureCurves, mode: SynthMode, macros: SynthMacros) {
  const compact = (values: Float32Array) => Array.from({ length: Math.min(72, values.length) }, (_, i) => {
    const index = Math.round(i / Math.max(1, Math.min(72, values.length) - 1) * Math.max(0, values.length - 1));
    return Number(values[index].toFixed(2));
  });
  return `// Mouth to SFX · ${mode} · feature-driven Web Audio recipe\n// Curves are derived locally from the recorded voice; no raw recording is embedded.\nconst features = ${JSON.stringify({ hop: Number(features.hopSeconds.toFixed(3)), duration: Number(features.duration.toFixed(3)), rms: compact(features.rms), pitch: compact(features.pitch), zcr: compact(features.zcr) })};\nconst macros = ${JSON.stringify(macros)};\nfunction playMouthToSfx(context = new AudioContext()) {\n  const now = context.currentTime + 0.02;\n  const osc = context.createOscillator();\n  const gain = context.createGain();
  const filter = context.createBiquadFilter();\n  const pitch = features.pitch.map((hz) => Math.max(60, hz || 165) * 2 ** (macros.pitchShift / 12));\n  const envelope = features.rms.map((r) => Math.max(0.0001, Math.min(0.72, r * 3.2 * macros.energy)));\n  osc.type = ${JSON.stringify(mode === 'droid' ? 'square' : mode === 'metal' ? 'triangle' : mode === 'scifi' ? 'sawtooth' : 'sine')};\n  osc.frequency.setValueCurveAtTime(new Float32Array(pitch), now, features.duration);\n  gain.gain.setValueCurveAtTime(new Float32Array(envelope), now, features.duration);\n  filter.type = 'lowpass'; filter.frequency.value = 1800 + macros.texture * 6200;\n  osc.connect(filter).connect(gain).connect(context.destination);\n  osc.start(now); osc.stop(now + features.duration + 0.04);\n  return context;\n}\n`;
}

export async function copyFeatureCode(features: FeatureCurves, mode: SynthMode, macros: SynthMacros) {
  await navigator.clipboard.writeText(featureJsSnippet(features, mode, macros));
}
