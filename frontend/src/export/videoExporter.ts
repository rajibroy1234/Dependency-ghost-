import { FFmpeg } from '@ffmpeg/ffmpeg';
import { fetchFile, toBlobURL } from '@ffmpeg/util';
import { getRecordingAudioStream } from '../audio/engine';

let ffmpegInstance: FFmpeg | null = null;

function ffmpegAsset(name: string): string {
  return `${import.meta.env.BASE_URL}ffmpeg/${name}`;
}

async function getFFmpeg(onProgress?: (progress: number) => void): Promise<FFmpeg> {
  if (!ffmpegInstance) {
    const ffmpeg = new FFmpeg();
    ffmpeg.on('progress', ({ progress }) => onProgress?.(Math.max(0, Math.min(1, progress))));
    const coreURL = await toBlobURL(ffmpegAsset('ffmpeg-core.js'), 'text/javascript');
    const wasmURL = await toBlobURL(ffmpegAsset('ffmpeg-core.wasm'), 'application/wasm');
    await ffmpeg.load({ coreURL, wasmURL });
    ffmpegInstance = ffmpeg;
  }
  return ffmpegInstance;
}

function recorderMimeType(): string {
  const choices = ['video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm'];
  return choices.find((type) => MediaRecorder.isTypeSupported(type)) || '';
}

export async function exportStudioClip(
  canvas: HTMLCanvasElement,
  seconds: number,
  onProgress: (progress: number, stage: string) => void,
): Promise<Blob> {
  if (!canvas.captureStream || !window.MediaRecorder) throw new Error('Video capture is not supported in this browser.');
  const videoStream = canvas.captureStream(30);
  const audioStream = await getRecordingAudioStream();
  const stream = new MediaStream([
    ...videoStream.getVideoTracks(),
    ...audioStream.getAudioTracks().map((track) => track.clone()),
  ]);
  const mimeType = recorderMimeType();
  const recorder = new MediaRecorder(stream, mimeType ? { mimeType, videoBitsPerSecond: 5_000_000 } : undefined);
  const chunks: BlobPart[] = [];
  const webm = new Promise<Blob>((resolve, reject) => {
    recorder.ondataavailable = (event) => { if (event.data.size) chunks.push(event.data); };
    recorder.onerror = () => reject(new Error('Browser could not record the studio output.'));
    recorder.onstop = () => resolve(new Blob(chunks, { type: recorder.mimeType || 'video/webm' }));
  });
  recorder.start(250);
  const duration = Math.max(3, Math.min(20, seconds));
  const started = Date.now();
  await new Promise<void>((resolve) => {
    const tick = () => {
      const progress = Math.min(1, (Date.now() - started) / (duration * 1000));
      onProgress(progress * 0.58, 'Recording canvas + audio');
      if (progress >= 1) resolve(); else window.setTimeout(tick, 180);
    };
    tick();
  });
  recorder.stop();
  const raw = await webm;
  videoStream.getTracks().forEach((track) => track.stop());
  stream.getTracks().forEach((track) => track.stop());

  onProgress(0.6, 'Loading offline MP4 encoder');
  const ffmpeg = await getFFmpeg((progress) => onProgress(0.6 + progress * 0.38, 'Encoding MP4 locally'));
  const inputName = 'studio-capture.webm';
  const outputName = 'sonic-worlds.mp4';
  await ffmpeg.writeFile(inputName, await fetchFile(raw));
  await ffmpeg.exec(['-i', inputName, '-c:v', 'libx264', '-preset', 'ultrafast', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '160k', '-movflags', '+faststart', outputName]);
  const file = await ffmpeg.readFile(outputName);
  await ffmpeg.deleteFile(inputName).catch(() => undefined);
  await ffmpeg.deleteFile(outputName).catch(() => undefined);
  onProgress(1, 'MP4 ready');
  return new Blob([file], { type: 'video/mp4' });
}
