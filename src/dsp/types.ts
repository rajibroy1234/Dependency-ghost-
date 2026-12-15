export type SynthMode = 'scifi' | 'droid' | 'ui' | 'metal' | 'whoosh';

export type SynthMacros = {
  pitchShift: number;
  texture: number;
  energy: number;
  space: number;
};

export type FeatureCurves = {
  sampleRate: number;
  hopSeconds: number;
  duration: number;
  rms: Float32Array;
  pitch: Float32Array;
  zcr: Float32Array;
  transients: Float32Array;
  cadenceHz: number;
  speechCadence: boolean;
  source: string;
};

export const DEFAULT_SYNTH_MACROS: SynthMacros = {
  pitchShift: 0,
  texture: 0.28,
  energy: 0.72,
  space: 0.18,
};

export const SYNTH_MODES: Array<{ id: SynthMode; label: string; subtitle: string }> = [
  { id: 'scifi', label: 'Sci-Fi', subtitle: 'Laser / energy' },
  { id: 'droid', label: 'Droid / NPC', subtitle: 'Vocal follower' },
  { id: 'ui', label: 'UI Pop', subtitle: 'Glass / tactile' },
  { id: 'metal', label: 'Metal / Impact', subtitle: 'Modal strike' },
  { id: 'whoosh', label: 'Whoosh', subtitle: 'Air / motion' },
];
