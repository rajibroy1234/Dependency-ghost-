import type { Point } from './tracer.ts';
import { quadraticPath } from './simplify.ts';
import { normalizedHitbox } from './hitbox.ts';
export function svgDocument(paths: Point[][], width: number, height: number): string {
  return `<svg class="sketch" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}"><g fill="none" stroke="#17191d" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${paths.map(p => `<path pathLength="1" d="${quadraticPath(p)}"/>`).join('')}</g></svg>`;
}
export function filledSvgDocument(paths: Point[][], width: number, height: number): string {
  return `<svg class="sketch" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}"><g fill="#17191d" fill-rule="evenodd">${paths.map(p => `<path pathLength="1" d="${quadraticPath(p)} Z"/>`).join('')}</g></svg>`;
}
export function drawCss(paths: Point[][], width: number, height: number): string {
  const lengths = paths.map(path => path.reduce((n, p, i) => i ? n + Math.hypot(p.x - path[i - 1]!.x, p.y - path[i - 1]!.y) : 0, 0));
  return `.sketch path { fill:none; stroke:currentColor; stroke-width:2; stroke-linecap:round; stroke-linejoin:round; stroke-dasharray:1; stroke-dashoffset:1; animation:draw 1.2s ease forwards; }\n@keyframes draw { to { stroke-dashoffset:0; } }\n/* SVG paths use pathLength="1"; ${paths.length} paths, ${Math.round(lengths.reduce((a,b)=>a+b,0))} source px */`;
}
export function downloadText(text: string, filename: string, type = 'text/plain') { const a = document.createElement('a'), url = URL.createObjectURL(new Blob([text], { type })); a.href = url; a.download = filename; a.click(); setTimeout(() => URL.revokeObjectURL(url), 1200); }
export function exportHitbox(paths: Point[][], width: number, height: number): string { return JSON.stringify(normalizedHitbox(paths.flat(), width, height), null, 2); }
export function drawPaths(ctx: CanvasRenderingContext2D, paths: Point[][], scaleX: number, scaleY: number, jitter = 0, seed = 1) {
  let s = seed >>> 0; const rand = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
  ctx.beginPath(); ctx.lineWidth = Math.max(1, Math.min(scaleX, scaleY) * 1.6); ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.strokeStyle = '#181a20';
  for (const path of paths) { if (!path.length) continue; const jittered = path.map(p => ({ x: p.x + (rand() - .5) * jitter, y: p.y + (rand() - .5) * jitter })); ctx.moveTo(jittered[0]!.x * scaleX, jittered[0]!.y * scaleY); for (let i=1;i<jittered.length;i++) ctx.lineTo(jittered[i]!.x * scaleX, jittered[i]!.y * scaleY); }
  ctx.stroke();
}
export async function exportSpriteSheet(paths: Point[][], width: number, height: number): Promise<Blob> {
  const canvas = document.createElement('canvas'); canvas.width = width * 4; canvas.height = height;
  const ctx = canvas.getContext('2d')!;
  for (let frame=0;frame<4;frame++) { ctx.save(); ctx.translate(frame * width, 0); drawPaths(ctx, paths, 1, 1, frame ? 3 : 0, frame + 17); ctx.restore(); }
  return new Promise((resolve, reject) => canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error('Could not create sprite sheet.')), 'image/png'));
}
export async function recordWebM(canvas: HTMLCanvasElement, paths: Point[][], width: number, height: number): Promise<Blob> {
  if (!canvas.captureStream || typeof MediaRecorder === 'undefined') throw new Error('WebM recording is not supported in this browser.');
  const stream = canvas.captureStream(30), mime = ['video/webm;codecs=vp9','video/webm;codecs=vp8','video/webm'].find(v => MediaRecorder.isTypeSupported(v));
  const recorder = new MediaRecorder(stream, mime ? { mimeType: mime } : undefined), chunks: BlobPart[] = [], ctx = canvas.getContext('2d')!;
  const sorted = [...paths].sort((a,b) => Math.hypot(a[0]!.x-width/2,a[0]!.y-height/2)-Math.hypot(b[0]!.x-width/2,b[0]!.y-height/2));
  const fps=30, frameCount=150, length=sorted.reduce((n,p)=>n+p.length,0), duration=Math.max(1,length);
  return new Promise((resolve,reject) => { recorder.ondataavailable=e=>{if(e.data.size)chunks.push(e.data)}; recorder.onerror=()=>reject(new Error('WebM recording failed.')); recorder.onstop=()=>{stream.getTracks().forEach(t=>t.stop());resolve(new Blob(chunks,{type:'video/webm'}));}; recorder.start(); let frame=0; const draw=()=>{ctx.fillStyle='#faf9f5';ctx.fillRect(0,0,canvas.width,canvas.height);let remaining=Math.min(1,frame/(frameCount-1))*duration; for(const p of sorted){if(remaining<=0)break;const fraction=Math.min(1,remaining/Math.max(1,p.length));ctx.beginPath();ctx.strokeStyle='#17191d';ctx.lineWidth=2;ctx.lineCap='round';ctx.moveTo(p[0]!.x*canvas.width/width,p[0]!.y*canvas.height/height);const n=Math.max(1,Math.floor((p.length-1)*fraction));for(let i=1;i<=n;i++)ctx.lineTo(p[i]!.x*canvas.width/width,p[i]!.y*canvas.height/height);ctx.stroke();remaining-=p.length;} if(++frame<frameCount)requestAnimationFrame(draw);else recorder.stop();}; draw(); });
}
