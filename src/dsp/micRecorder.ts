export type RecordingSession = {
  sampleRate: number;
  stop: () => Promise<Float32Array>;
};

export async function startRecording(): Promise<RecordingSession> {
  if (!navigator.mediaDevices?.getUserMedia) {
    throw new Error('Microphone capture is unavailable. Use a secure browser context and check device permissions.');
  }
  const stream = await navigator.mediaDevices.getUserMedia({
    audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false, channelCount: 1 },
  });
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
