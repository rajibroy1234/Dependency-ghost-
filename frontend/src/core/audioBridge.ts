export type StudioMode = 'music' | 'nature' | 'live';

export type AudioSignal = {
  bass: number;
  mid: number;
  treble: number;
  waveHeight: number;
  lightning: number;
  isDrop: boolean;
  pulse: number;
  detectedClass: string;
  confidence: number;
  mode: StudioMode;
};

export const audioBridge: AudioSignal = {
  bass: 0,
  mid: 0,
  treble: 0,
  waveHeight: 0,
  lightning: 0,
  isDrop: false,
  pulse: 0,
  detectedClass: 'Quiet',
  confidence: 0,
  mode: 'music',
};
