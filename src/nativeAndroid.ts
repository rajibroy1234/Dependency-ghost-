import { Capacitor, registerPlugin } from '@capacitor/core';

interface MicrophoneAccessPlugin {
  requestPermission(): Promise<{ granted: boolean }>;
  startRecording(): Promise<{ sampleRate: number }>;
  stopRecording(): Promise<{ sampleRate: number; pcmBase64: string }>;
}

interface NativeDownloadsPlugin {
  saveFile(options: { filename: string; mimeType: string; base64: string }): Promise<{ path: string }>;
}

const microphoneAccess = registerPlugin<MicrophoneAccessPlugin>('MicrophoneAccess');
const nativeDownloads = registerPlugin<NativeDownloadsPlugin>('NativeDownloads');

export function isAndroidApp(): boolean {
  return Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android';
}

export async function requestAndroidMicrophonePermission(): Promise<void> {
  if (!isAndroidApp()) return;
  const result = await microphoneAccess.requestPermission();
  if (!result.granted) {
    throw new Error('Microphone permission was not granted. On your phone, open Settings → Apps → Mouth to SFX → Permissions → Microphone, allow access, then try again.');
  }
}

export async function startAndroidRecording(): Promise<{ sampleRate: number; stop: () => Promise<Float32Array> }> {
  const started = await microphoneAccess.startRecording();
  return {
    sampleRate: started.sampleRate,
    stop: async () => decodePcm16Base64((await microphoneAccess.stopRecording()).pcmBase64),
  };
}

export function decodePcm16Base64(encoded: string): Float32Array {
  const binary = atob(encoded);
  const frameCount = Math.floor(binary.length / 2);
  const samples = new Float32Array(frameCount);
  for (let i = 0; i < frameCount; i += 1) {
    const lo = binary.charCodeAt(i * 2);
    const hi = binary.charCodeAt(i * 2 + 1);
    let value = (hi << 8) | lo;
    if (value & 0x8000) value -= 0x10000;
    samples[i] = value / 32768;
  }
  return samples;
}

async function blobToBase64(blob: Blob): Promise<string> {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let binary = '';
  const chunkSize = 0x8000;
  for (let offset = 0; offset < bytes.length; offset += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(offset, Math.min(offset + chunkSize, bytes.length)));
  }
  return btoa(binary);
}

/** Save a generated file to Android's user-visible Downloads folder, or use a browser download elsewhere. */
export async function saveBlob(blob: Blob, filename: string): Promise<string> {
  if (isAndroidApp()) {
    const result = await nativeDownloads.saveFile({
      filename,
      mimeType: blob.type || 'application/octet-stream',
      base64: await blobToBase64(blob),
    });
    return result.path;
  }

  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.style.display = 'none';
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 30_000);
  return filename;
}
