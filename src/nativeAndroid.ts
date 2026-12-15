import { Capacitor, registerPlugin } from '@capacitor/core';

interface MicrophoneAccessPlugin {
  requestPermission(): Promise<{ granted: boolean }>;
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
