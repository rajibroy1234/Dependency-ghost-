import { useCallback, useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { ArrowDownToLine, Box, Check, Code2, Copy, FileImage, ImagePlus, LogOut, Play, RotateCcw, Upload, WandSparkles, X } from 'lucide-react';
import { api, ApiError, tokenStore } from './lib/api';
import type { User } from './lib/api';
import { createIllustration, type Illustration } from './engine/npr';
import type { Point } from './engine/tracer';
import { traceFilledContours } from './engine/marchingSquares';
import { simplifyPaths } from './engine/simplify';
import { drawCss, drawPaths, downloadText, exportHitbox, exportSpriteSheet, filledSvgDocument, recordWebM } from './engine/exporters';

type Stage = 'original' | 'posterized' | 'ink' | 'vectors' | 'final';
type Product = { width: number; height: number; original: ImageData; art: Illustration; paths: Point[][]; simplified: Point[][] };
type Photo = { url: string; name: string };
const SAMPLES = [{ name: 'Cup', src: '/samples/cup.svg' }, { name: 'Notebook doodle', src: '/samples/doodle.svg' }, { name: 'Object icon', src: '/samples/object.svg' }];

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [authMode, setAuthMode] = useState<'login' | 'register'>('login');
  const [authBusy, setAuthBusy] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [toast, setToast] = useState('');
  const [photo, setPhoto] = useState<Photo | null>(null);
  const [product, setProduct] = useState<Product | null>(null);
  const [stage, setStage] = useState<Stage>('final');
  const [threshold, setThreshold] = useState(48);
  const [epsilon, setEpsilon] = useState(2.5);
  const [paper, setPaper] = useState(true);
  const [tab, setTab] = useState<'svg' | 'game' | 'animation'>('svg');
  const [copied, setCopied] = useState(false);
  const [processing, setProcessing] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const spriteRef = useRef<HTMLCanvasElement>(null);
  const currentBlobUrl = useRef<string | null>(null);

  const notify = useCallback((message: string) => { setToast(message); window.setTimeout(() => setToast(''), 3000); }, []);
  useEffect(() => {
    if (!tokenStore.access) return;
    setLoading(true);
    api.me().then(setUser).catch(err => { if (err instanceof ApiError && err.status === 401) tokenStore.clear(); setError(err instanceof Error ? err.message : 'Could not validate your session.'); }).finally(() => setLoading(false));
  }, []);
  useEffect(() => () => { if (currentBlobUrl.current) URL.revokeObjectURL(currentBlobUrl.current); }, []);
  const acceptAuth = (auth: { access_token: string; refresh_token: string; user: User }) => { tokenStore.save(auth.access_token, auth.refresh_token); setUser(auth.user); setError(''); };
  const authSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault(); setAuthBusy(true); setError(''); const form = new FormData(e.currentTarget);
    try { const email = String(form.get('email')), password = String(form.get('password')); const auth = authMode === 'register' ? await api.register({ name: String(form.get('name')), email, password }) : await api.login({ email, password }); acceptAuth(auth); }
    catch (err) { setError(err instanceof Error ? err.message : 'Authentication failed.'); } finally { setAuthBusy(false); }
  };
  const loadPhoto = useCallback((url: string, name: string) => { setPhoto({ url, name }); setProduct(null); setError(''); setStage('final'); }, []);
  const addFiles = (files: FileList | null) => {
    const file = files?.[0]; if (!file) return;
    if (!file.type.startsWith('image/') || file.type === 'image/svg+xml') { setError('Choose a raster image (PNG, JPG, WebP, or similar).'); return; }
    if (file.size > 20 * 1024 * 1024) { setError('Image must be 20 MiB or smaller.'); return; }
    if (currentBlobUrl.current) URL.revokeObjectURL(currentBlobUrl.current);
    currentBlobUrl.current = URL.createObjectURL(file); loadPhoto(currentBlobUrl.current, file.name);
  };
  useEffect(() => {
    if (!photo) return;
    let cancelled = false; const timer = window.setTimeout(async () => {
      setProcessing(true);
      try {
        const image = new Image(); image.src = photo.url; await image.decode();
        const ratio = Math.min(1, 600 / Math.max(image.naturalWidth, image.naturalHeight));
        const width = Math.max(1, Math.round(image.naturalWidth * ratio)), height = Math.max(1, Math.round(image.naturalHeight * ratio));
        const offscreen = document.createElement('canvas'); offscreen.width = width; offscreen.height = height;
        const ctx = offscreen.getContext('2d', { willReadFrequently: true }); if (!ctx) throw new Error('Canvas is not available in this browser.');
        ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, width, height); ctx.drawImage(image, 0, 0, width, height);
        const original = ctx.getImageData(0, 0, width, height), art = createIllustration(original.data, width, height, threshold, 5);
        const paths = traceFilledContours(art.inkMask, width, height, 9), simplified = simplifyPaths(paths, epsilon).filter(path => path.length >= 3);
        if (!cancelled) setProduct({ width, height, original, art, paths, simplified });
      } catch (err) { if (!cancelled) setError(err instanceof Error ? err.message : 'Could not process this image.'); }
      finally { if (!cancelled) setProcessing(false); }
    }, 90);
    return () => { cancelled = true; window.clearTimeout(timer); };
  }, [photo, threshold, epsilon]);
  useEffect(() => {
    const canvas = canvasRef.current; if (!canvas || !product) return;
    const ctx = canvas.getContext('2d'); if (!ctx) return;
    const w = canvas.width, h = canvas.height, scale = Math.min((w - 54) / product.width, (h - 60) / product.height), x = (w - product.width * scale) / 2, y = (h - product.height * scale) / 2;
    ctx.clearRect(0, 0, w, h); ctx.fillStyle = paper ? '#f4f1e9' : '#111216'; ctx.fillRect(0, 0, w, h);
    if (paper) { ctx.fillStyle = '#d5d0c4'; for (let i=0;i<1900;i++){const px=(i*73%w),py=(i*151%h);ctx.fillRect(px,py,1,1);} }
    ctx.save(); ctx.translate(x, y); ctx.scale(scale, scale);
    const drawRaster=(pixels:Uint8ClampedArray)=>{const off=document.createElement('canvas');off.width=product.width;off.height=product.height;off.getContext('2d')!.putImageData(new ImageData(pixels,product.width,product.height),0,0);ctx.drawImage(off,0,0);};
    if (stage === 'original') { const off = document.createElement('canvas'); off.width=product.width;off.height=product.height;off.getContext('2d')!.putImageData(product.original,0,0);ctx.drawImage(off,0,0); }
    else if (stage === 'posterized') drawRaster(product.art.posterized);
    else if (stage === 'ink') drawRaster(product.art.ink);
    else if (stage === 'vectors') { ctx.fillStyle='#f4f1e9';ctx.fillRect(0,0,product.width,product.height);ctx.fillStyle='#17191d'; for(const path of product.simplified){if(path.length<3)continue;ctx.beginPath();ctx.moveTo(path[0]!.x,path[0]!.y);for(let i=1;i<path.length;i++)ctx.lineTo(path[i]!.x,path[i]!.y);ctx.closePath();ctx.fill('evenodd');} }
    else drawRaster(product.art.composite);
    ctx.restore();
    if (paper && stage !== 'original') { ctx.save(); ctx.globalAlpha=.055; ctx.fillStyle='#514a3d'; for(let i=0;i<1900;i++)ctx.fillRect(i*73%w,i*151%h,1,1); ctx.restore(); }
  }, [product, stage, paper]);
  useEffect(() => {
    const canvas = spriteRef.current; if (!canvas || !product) return;
    let frame=0, last=0, id=0; const ctx=canvas.getContext('2d')!;
    const draw=(now:number)=>{ if(now-last>=125){last=now;frame=(frame+1)%4;ctx.clearRect(0,0,canvas.width,canvas.height);ctx.fillStyle='#f4f1e9';ctx.fillRect(0,0,canvas.width,canvas.height);drawPaths(ctx,product.simplified,canvas.width/product.width,canvas.height/product.height,frame?2.5:0,frame+7); const hit=exportHitbox(product.simplified,product.width,product.height);const pts=(JSON.parse(hit) as {points:{x:number;y:number}[]}).points; if(pts.length>1){ctx.save();ctx.scale(canvas.width,canvas.height);ctx.beginPath();ctx.setLineDash([.008,.006]);ctx.strokeStyle='#e04f57';ctx.lineWidth=.004;ctx.moveTo(pts[0]!.x,pts[0]!.y);pts.slice(1).forEach(p=>ctx.lineTo(p.x,p.y));ctx.closePath();ctx.stroke();ctx.restore();}} id=requestAnimationFrame(draw);}; id=requestAnimationFrame(draw);return()=>cancelAnimationFrame(id);
  }, [product]);
  const exportSvg = () => { if (!product) return; downloadText(filledSvgDocument(product.simplified, product.width, product.height), 'hand-drawn-filled-vector.svg', 'image/svg+xml'); };
  const exportPng = () => { if (!product) return; const canvas=document.createElement('canvas');canvas.width=product.width;canvas.height=product.height;const ctx=canvas.getContext('2d');if(!ctx)return;ctx.putImageData(new ImageData(product.art.composite,product.width,product.height),0,0);canvas.toBlob(blob=>{if(!blob){setError('Could not create the illustration PNG.');return;}const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='cel-shaded-ink-illustration.png';a.click();setTimeout(()=>URL.revokeObjectURL(url),1200);},'image/png'); };
  const exportSprite = async () => { if (!product) return; try { const blob=await exportSpriteSheet(product.simplified,product.width,product.height); const a=document.createElement('a'),url=URL.createObjectURL(blob);a.href=url;a.download='line-boil-sprite-4frame.png';a.click();setTimeout(()=>URL.revokeObjectURL(url),1200);notify('4-frame sprite sheet downloaded.'); } catch(e){setError(e instanceof Error?e.message:'Sprite export failed.');} };
  const exportVideo = async () => { if (!product || !canvasRef.current) return; try { const blob=await recordWebM(canvasRef.current,product.simplified,product.width,product.height); const a=document.createElement('a'),url=URL.createObjectURL(blob);a.href=url;a.download='sketch-draw-animation.webm';a.click();setTimeout(()=>URL.revokeObjectURL(url),1200);notify('WebM animation downloaded.'); } catch(e){setError(e instanceof Error?e.message:'Video export failed.');} };
  const copyCss = async () => { if (!product) return; try { await navigator.clipboard.writeText(drawCss(product.simplified,product.width,product.height)); setCopied(true); notify('Draw-animation CSS copied.'); setTimeout(()=>setCopied(false),1600); } catch { setError('Clipboard access is unavailable.'); } };
  const logout = () => { tokenStore.clear(); setUser(null); setProduct(null); setPhoto(null); setError(''); };

  if (!user) return <main className="auth-screen"><section className="auth-card"><div className="auth-brand"><span className="brand-glyph"><Box size={19}/></span><div><b>GHOST CANVAS</b><small>RECONSTRUCTION STUDIO</small></div></div><h1>{loading ? 'Checking your session' : authMode === 'login' ? 'Welcome back' : 'Create your account'}</h1><p>Sign in to manage projects and reconstruct your photo sets.</p>{error && <div className="error-banner" role="alert">{error}</div>}{loading ? <span className="loading-copy">Validating your session…</span> : <form onSubmit={authSubmit} className="auth-form">{authMode === 'register' && <label>Name<input name="name" autoComplete="name" required/></label>}<label>Email<input name="email" type="email" autoComplete="email" required/></label><label>Password<input name="password" type="password" autoComplete={authMode === 'login' ? 'current-password' : 'new-password'} required minLength={8}/></label><button className="button-primary" disabled={authBusy}>{authBusy ? 'Signing in…' : authMode === 'login' ? 'Sign in' : 'Create account'}</button></form>}<button className="auth-switch" onClick={() => { setAuthMode(authMode === 'login' ? 'register' : 'login'); setError(''); }}>{authMode === 'login' ? 'Need an account? Register' : 'Already registered? Sign in'}</button><small className="auth-foot">Connects to the configured reconstruction server. No demo account is provided.</small></section></main>;

  return <div className="app-shell"><aside className="sidebar"><div className="brand"><span className="brand-glyph"><Box size={17}/></span><span><b>GHOST CANVAS</b><small>SKETCH ASSET STUDIO</small></span></div><div className="side-section"><small>STUDIO</small><button className="side-link selected" onClick={()=>fileRef.current?.click()}><ImagePlus size={15}/> New sketch</button><button className="side-link" onClick={()=>{setPhoto(null);setProduct(null);setError('');}}><RotateCcw size={15}/> Reset canvas</button></div><div className="side-section sample-side"><small>TRY A SAMPLE</small>{SAMPLES.map(s=><button key={s.src} className="side-link" onClick={()=>loadPhoto(s.src,s.name)}><span className="project-dot"/><span className="truncate">{s.name}</span></button>)}</div><div className="side-bottom"><div className="profile"><span className="profile-avatar">{user.name.split(/\s+/).map(n=>n[0]).slice(0,2).join('').toUpperCase()}</span><span><b>{user.name}</b><small>{user.email}</small></span></div><button className="side-link" onClick={logout}><LogOut size={15}/> Sign out</button></div></aside>
    <main className="main-area"><header className="topbar"><div className="breadcrumbs"><span>Workspace</span><span>/</span><b>Hand-drawn studio</b></div><span className="server-indicator local-indicator"><i/> Local processing</span></header>{error&&<div className="error-banner inline-error" role="alert">{error}<button onClick={()=>setError('')}><X size={14}/></button></div>}
      <section className="sketch-studio"><div className="sketch-heading"><div><div className="eyebrow"><i className="eyebrow-dot"/> PHOTO-TO-HAND-DRAWN ASSET STUDIO</div><h1>{photo?.name ?? 'Turn a photo into a sketch asset'}</h1><p>Create polished comic-style art with cel-shaded color, XDoG ink, filled SVG paths, game sprites, and draw-on animations.</p></div><div className="sketch-heading-actions"><input ref={fileRef} hidden type="file" accept="image/png,image/jpeg,image/webp,image/bmp,image/gif" onChange={e=>addFiles(e.target.files)}/><button className="button-primary" onClick={()=>fileRef.current?.click()}><Upload size={14}/> Upload image</button></div></div>
      {!photo ? <div className="welcome-drop" onDragOver={e=>e.preventDefault()} onDrop={e=>{e.preventDefault();addFiles(e.dataTransfer.files);}} onClick={()=>fileRef.current?.click()} role="button" tabIndex={0}><span className="upload-icon"><ImagePlus size={19}/></span><b>Drop an image here or browse files</b><small>PNG, JPG, WebP and other raster images · up to 20 MiB</small><div className="sample-buttons">{SAMPLES.map(s=><button key={s.src} className="button-quiet" onClick={e=>{e.stopPropagation();loadPhoto(s.src,s.name);}}>Try {s.name}</button>)}</div></div> : <div className="studio-layout"><aside className="studio-controls"><div className="control-title">IMAGE PIPELINE</div><label className="field-label">INK SENSITIVITY <b>{threshold}</b></label><input className="range-control" type="range" min="0" max="100" value={threshold} onChange={e=>setThreshold(Number(e.target.value))}/><small className="control-help">Higher sensitivity reveals finer XDoG ink detail; bilateral filtering suppresses grain.</small><label className="field-label">VECTOR DETAIL <b>{epsilon.toFixed(1)} px</b></label><input className="range-control" type="range" min="0.5" max="8" step="0.5" value={epsilon} onChange={e=>setEpsilon(Number(e.target.value))}/><small className="control-help">RDP simplification reduces jagged points.</small><button className={`toggle-row ${paper?'enabled':''}`} onClick={()=>setPaper(v=>!v)}><span className="toggle-indicator"/> Paper texture <small>{paper?'ON':'OFF'}</small></button><div className="stats-card"><span>INK PIXELS</span><b>{product?.art.inkPixels.toLocaleString() ?? '—'}</b><span>VECTOR POINTS</span><b>{product?.paths.flat().length.toLocaleString() ?? '—'} → {product?.simplified.flat().length.toLocaleString() ?? '—'}</b><small>{product ? `${Math.max(0,100*(1-product.simplified.flat().length/Math.max(1,product.paths.flat().length))).toFixed(1)}% points reduced` : 'Select an image to start'}</small></div><div className="complexity-note">Bilateral O(25WH) · XDoG O(WH) · Marching Squares O(WH)</div></aside>
      <div className="preview-column"><div className="pipeline-switcher">{([['original','Original'],['posterized','Cel colors'],['ink','XDoG ink'],['vectors','Filled paths'],['final','Final art']] as const).map(([key,label],i)=><button key={key} className={stage===key?'active':''} onClick={()=>setStage(key)}><span>{i+1}</span>{label}</button>)}</div><div className="sketch-viewport"><canvas ref={canvasRef} width={900} height={620}/>{(!product||processing)&&<div className="canvas-placeholder">{processing?<><WandSparkles size={22}/><b>Processing image…</b></>:<><FileImage size={25}/><b>Preview will appear here</b></>}</div>}<span className="canvas-badge">{stage.toUpperCase()} {product&&`· ${product.width} × ${product.height}`}</span></div></div>
      <aside className="export-panel"><div className="export-panel-head"><span>EXPORT</span><small>{product?`${product.simplified.length} paths`:'READY'}</small></div><div className="export-tabs"><button className={tab==='svg'?'active':''} onClick={()=>setTab('svg')}><Code2 size={13}/> SVG + CSS</button><button className={tab==='game'?'active':''} onClick={()=>setTab('game')}><Box size={13}/> Game dev</button><button className={tab==='animation'?'active':''} onClick={()=>setTab('animation')}><Play size={13}/> Animation</button></div>{tab==='svg'?<div className="export-content"><b>Filled ink vectors</b><p>Marching Squares traces clean closed shapes from the XDoG ink mask for filled SVG export.</p><button className="button-primary export-action" onClick={exportPng} disabled={!product}><FileImage size={14}/> Download color PNG</button><button className="button-primary export-action" onClick={exportSvg} disabled={!product}><ArrowDownToLine size={14}/> Download filled SVG</button><button className="button-quiet export-action" onClick={copyCss} disabled={!product}>{copied?<Check size={14}/>:<Copy size={14}/>} {copied?'Copied':'Copy draw CSS'}</button><div className="export-code">stroke-dasharray<br/>stroke-dashoffset<br/>animation: draw</div></div>:tab==='game'?<div className="export-content"><b>Game asset preview</b><p>4-frame line-boil sprite sheet and normalized convex collider from traced ink shapes.</p><div className="sprite-preview"><canvas ref={spriteRef} width={230} height={145}/><span>8 FPS · HITBOX OVERLAY</span></div><button className="button-primary export-action" onClick={exportSprite} disabled={!product}><FileImage size={14}/> Download 4-frame PNG</button><button className="button-quiet export-action" onClick={()=>product&&downloadText(exportHitbox(product.simplified,product.width,product.height),'collider-hitbox.json','application/json')} disabled={!product}><ArrowDownToLine size={14}/> Download hitbox JSON</button></div>:<div className="export-content"><b>Draw-on animation</b><p>Record a stroke-by-stroke animation as a browser-native WebM file.</p><div className="animation-card"><span className="play-orb"><Play size={15}/></span><span><b>Live pen animation</b><small>30 FPS · WebM video</small></span></div><button className="button-primary export-action" onClick={exportVideo} disabled={!product}><Play size={14}/> Render & download WebM</button></div>}</aside></div>}
      <div className="studio-footer"><span><i/> Runs on this device · no image upload to an AI service</span><span>{product ? `Processed at max 600px · ${product.art.inkPixels.toLocaleString()} ink pixels` : 'Bilateral · XDoG · cel-shading pipeline'}</span></div></section>{toast&&<div className="toast"><Check size={14}/>{toast}</div>}</main></div>;
}
