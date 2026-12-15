import { isAndroidApp, startAndroidRecording } from '../nativeAndroid.ts';

export type RecordingSession = {
  sampleRate: number;
  stop: () => Promise<Float32Array>;
};

export async function startRecording(): Promise<RecordingSession> {
  if (isAndroidApp()) {
    const nativeSession = await startAndroidRecording();
    return {
      sampleRate: nativeSession.sampleRate,
      stop: async () => trimSilence(highPass80(await nativeSession.stop(), nativeSession.sampleRate)),
    };
  }
  if (!navigator.mediaDevices?.getUserMedia) {
    throw new Error(window.isSecureContext
      ? 'Microphone capture is unavailable in this Android WebView. Update Android System WebView/Chrome and reopen the app.'
      : 'Microphone access requires a secure app context. Reinstall and open the Mouth to SFX Android app, not an HTTP preview.');
  }
  let stream: MediaStream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({
      audio: {
        echoCancellation: { ideal: false },
        noiseSuppression: { ideal: false },
        autoGainControl: { ideal: false },
        channelCount: { ideal: 1 },
      },
    });
  } catch (error) {
    const name = error instanceof DOMException ? error.name : '';
    if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
      throw new Error('Android did not grant microphone access. Open Settings → Apps → Mouth to SFX → Permissions → Microphone, allow it, then reopen the app.');
    }
    if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
      throw new Error('No microphone was found. Connect or enable a microphone and try again.');
    }
    if (name === 'NotReadableError' || name === 'TrackStartError') {
      throw new Error('The microphone is busy or unavailable. Close other apps using the mic and try again.');
    }
    throw new Error(error instanceof Error ? `Could not open the microphone: ${error.message}` : 'Could not open the microphone. Check Android app permissions and try again.');
  }
  const AudioContextConstructor = window.AudioContext;
  const context = new AudioContextConstructor();
  if (context.state === 'suspended') await context.resume();
  const source = context.createMediaStreamSource(stream);
  const highPass = context.createBiquadFilter();
  highPass.type = 'highpass';
  highPass.frequency.value = 80;
  highPass.Q.value = 0.707;
  const processor = context.createScriptProcessor(2048, 1, 1);
  const silence = context.createGain();
  silence.gain.value = 0;
  const chunks: Float32Array[] = [];
  let stopped = false;
  processor.onaudioprocess = (event) => {
    if (!stopped) chunks.push(new Float32Array(event.inputBuffer.getChannelData(0)));
  };
  source.connect(highPass);
  highPass.connect(processor);
  processor.connect(silence);
  silence.connect(context.destination);
  const stop = async () => {
    if (stopped) return new Float32Array();
    stopped = true;
    processor.onaudioprocess = null;
    try { source.disconnect(); highPass.disconnect(); processor.disconnect(); silence.disconnect(); } catch { /* already disconnected */ }
    for (const track of stream.getTracks()) track.stop();
    const samples = new Float32Array(chunks.reduce((sum, chunk) => sum + chunk.length, 0));
    let offset = 0;
    for (const chunk of chunks) { samples.set(chunk, offset); offset += chunk.length; }
    await context.close();
    return trimSilence(samples);
  };
  return { sampleRate: context.sampleRate, stop };
}

function highPass80(samples: Float32Array, sampleRate: number): Float32Array {
  const rc = 1 / (2 * Math.PI * 80);
  const alpha = rc / (rc + 1 / sampleRate);
  const filtered = new Float32Array(samples.length);
  let previousInput = 0;
  let previousOutput = 0;
  for (let i = 0; i < samples.length; i += 1) {
    const input = samples[i];
    const output = alpha * (previousOutput + input - previousInput);
    filtered[i] = output;
    previousInput = input;
    previousOutput = output;
  }
  return filtered;
}

function trimSilence(samples: Float32Array): Float32Array {
  if (!samples.length) throw new Error('No audio was captured. Hold the button a little longer and try again.');
  let peak = 0;
  for (const sample of samples) peak = Math.max(peak, Math.abs(sample));
  if (peak < 0.006) throw new Error('The recording was too quiet. Check your microphone input and try again.');
  const threshold = Math.max(0.004, peak * 0.045);
  let first = 0;
  let last = samples.length - 1;
  while (first < last && Math.abs(samples[first]) < threshold) first++;
  while (last > first && Math.abs(samples[last]) < threshold) last--;
  const pad = Math.min(Math.floor(samples.length * 0.02), Math.floor(0.06 * 48000));
  first = Math.max(0, first - pad);
  last = Math.min(samples.length - 1, last + pad);
  return samples.slice(first, last + 1);
}
