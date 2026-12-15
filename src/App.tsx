import { useEffect, useRef, useState } from 'react';
import type { CSSProperties, FormEvent } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  ChevronRight,
  Command,
  Download,
  Eye,
  EyeOff,
  Home,
  Layers,
  Keyboard,
  LayoutDashboard,
  Maximize2,
  Pause,
  Play,
  RotateCcw,
  Shuffle,
  Sparkles,
} from 'lucide-react';
import {
  ARTWORK_HEIGHT,
  ARTWORK_LAYERS,
  ARTWORK_WIDTH,
  renderArtwork,
  type ArtworkLayerKey,
} from './artwork/renderer';
import { saveBlob } from './nativeAndroid';

type View = 'login' | 'overview' | 'studio' | 'export';

const DEFAULT_LAYERS = Object.fromEntries(ARTWORK_LAYERS.map(({ key }) => [key, true])) as Record<ArtworkLayerKey, boolean>;
const STEPS = [
  { title: 'Reference photo', description: 'Frame the overhead still life and set the visual direction.', tag: 'REFERENCE' },
  { title: 'Canvas setup', description: 'Prepare a crisp 2576 × 1449 artboard for the composition.', tag: 'ARTBOARD' },
  { title: 'Layer order', description: 'Build the scene from the quilted base up to the foreground.', tag: 'STACK' },
  { title: 'Object shapes', description: 'Place the phone, parcel, cable, cup and biscuits.', tag: 'SHAPES' },
  { title: 'Light & shade', description: 'Use soft highlights and shadows to add depth.', tag: 'SHADING' },
  { title: 'Surface texture', description: 'Tune fabric stitches and baked biscuit detail with a seed.', tag: 'TEXTURE' },
  { title: 'Publish artwork', description: 'Export a self-contained HTML artwork for sharing.', tag: 'PUBLISH' },
];

export default function App() {
  const [view, setView] = useState<View>('login');
  const [email, setEmail] = useState('');
  const [signedIn, setSignedIn] = useState(false);
  const [activeLayers, setActiveLayers] = useState<Record<ArtworkLayerKey, boolean>>({ ...DEFAULT_LAYERS });
  const [seed, setSeed] = useState(7);
  const [showTexture, setShowTexture] = useState(true);
  const [visibleStep, setVisibleStep] = useState<number>(ARTWORK_LAYERS.length);
  const [playingSteps, setPlayingSteps] = useState(false);
  const [notice, setNotice] = useState('');
  const [artworkData, setArtworkData] = useState('');
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const frameCache = useRef<{ key: string; canvas: HTMLCanvasElement } | null>(null);
  const noticeTimer = useRef<number | null>(null);

  const notify = (message: string) => {
    setNotice(message);
    if (noticeTimer.current !== null) window.clearTimeout(noticeTimer.current);
    noticeTimer.current = window.setTimeout(() => setNotice(''), 3000);
  };

  const openView = (next: View) => {
    if (!signedIn && next !== 'login') return;
    setView(next);
    setPlayingSteps(false);
  };

  useEffect(() => {
    if (!playingSteps || view !== 'studio') return;
    const timer = window.setInterval(() => {
      setVisibleStep((current) => {
        if (current >= ARTWORK_LAYERS.length) {
          setPlayingSteps(false);
          return ARTWORK_LAYERS.length;
        }
        const next = current + 1;
        if (next >= ARTWORK_LAYERS.length) setPlayingSteps(false);
        return next;
      });
    }, 720);
    return () => window.clearInterval(timer);
  }, [playingSteps, view]);

  useEffect(() => {
    if (view !== 'studio') return;
    const canvas = canvasRef.current;
    const host = canvas?.parentElement;
    if (!canvas || !host) return;

    const draw = () => {
      const cssWidth = Math.min(host.clientWidth, 1600);
      if (cssWidth < 1) return;
      const pixelRatio = Math.min(window.devicePixelRatio || 1, 1.25);
      const width = Math.max(1, Math.round(cssWidth * pixelRatio));
      const height = Math.max(1, Math.round(width * ARTWORK_HEIGHT / ARTWORK_WIDTH));
      canvas.width = width;
      canvas.height = height;
      const cacheKey = JSON.stringify([width, height, seed, showTexture, visibleStep, activeLayers]);
      let frame = frameCache.current;
      if (!frame || frame.key !== cacheKey) {
        const buffer = document.createElement('canvas');
        buffer.width = width;
        buffer.height = height;
        const bufferContext = buffer.getContext('2d');
        if (!bufferContext) return;
        renderArtwork(bufferContext, { seed, activeLayers, showTexture, visibleStep });
        frame = { key: cacheKey, canvas: buffer };
        frameCache.current = frame;
      }
      const context = canvas.getContext('2d');
      if (!context) return;
      context.clearRect(0, 0, width, height);
      context.drawImage(frame.canvas, 0, 0);
      setArtworkData(canvas.toDataURL('image/png'));
    };

    const observer = new ResizeObserver(draw);
    observer.observe(host);
    draw();
    return () => observer.disconnect();
  }, [activeLayers, seed, showTexture, view, visibleStep]);

  useEffect(() => {
    if (view !== 'export') return;
    const preview = document.createElement('canvas');
    preview.width = 1288;
    preview.height = Math.round(preview.width * ARTWORK_HEIGHT / ARTWORK_WIDTH);
    const context = preview.getContext('2d');
    if (!context) return;
    renderArtwork(context, { seed, activeLayers, showTexture, visibleStep });
    setArtworkData(preview.toDataURL('image/png'));
  }, [activeLayers, seed, showTexture, view, visibleStep]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target;
      if (target instanceof HTMLElement && (['INPUT', 'TEXTAREA', 'SELECT', 'BUTTON'].includes(target.tagName) || target.isContentEditable)) return;
      if (view === 'login') return;
      if (event.code === 'Digit1') { event.preventDefault(); openView('overview'); }
      else if (event.code === 'Digit2') { event.preventDefault(); openView('studio'); }
      else if (event.code === 'Digit3') { event.preventDefault(); openView('export'); }
      else if (event.code === 'Space' && view === 'studio' && !event.repeat) {
        event.preventDefault();
        if (playingSteps) setPlayingSteps(false);
        else { setVisibleStep(0); setPlayingSteps(true); }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [playingSteps, signedIn, view]);

  useEffect(() => () => {
    if (noticeTimer.current !== null) window.clearTimeout(noticeTimer.current);
  }, []);

  const toggleLayer = (key: ArtworkLayerKey) => setActiveLayers((current) => ({ ...current, [key]: !current[key] }));
  const randomizeSeed = () => setSeed(Math.floor(Math.random() * 9999) + 1);
  const resetArtwork = () => {
    setActiveLayers({ ...DEFAULT_LAYERS });
    setSeed(7);
    setShowTexture(true);
    setVisibleStep(ARTWORK_LAYERS.length);
    setPlayingSteps(false);
    notify('Artwork settings reset to the original scene.');
  };

  const signIn = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSignedIn(true);
    setView('overview');
    notify('Local demo workspace opened. No account was created.');
  };

  const exportStandalone = async () => {
    if (!artworkData) {
      notify('Open Studio first so the current artwork can be rendered.');
      setView('studio');
      return;
    }
    const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="theme-color" content="#08090a"><title>Canvas 2D Studio — Artwork</title><style>*{box-sizing:border-box}body{margin:0;min-height:100vh;background:#08090a;color:#f7f8f8;font:14px Inter,system-ui,sans-serif;display:grid;place-items:center;padding:32px}.wrap{width:min(100%,1400px)}header{display:flex;justify-content:space-between;align-items:center;margin:0 0 18px;color:#a8aab2;font-size:12px;letter-spacing:.12em;text-transform:uppercase}header b{color:#f7f8f8}img{display:block;width:100%;height:auto;border:1px solid #ffffff1a;border-radius:14px;box-shadow:0 24px 90px #0009}footer{margin-top:14px;color:#777b84;font-size:11px}</style></head><body><main class="wrap"><header><b>Canvas 2D Studio</b><span>Seed ${seed} · ${showTexture ? 'Texture on' : 'Texture off'}</span></header><img src="${artworkData}" alt="Exported Canvas 2D still-life artwork"><footer>Self-contained artwork export · ${ARTWORK_WIDTH} × ${ARTWORK_HEIGHT} source composition</footer></main></body></html>`;
    try {
      const path = await saveBlob(new Blob([html], { type: 'text/html;charset=utf-8' }), 'canvas-2d-artwork.html');
      notify(`Standalone artwork saved: ${path}`);
    } catch (error) {
      notify(error instanceof Error ? error.message : 'The standalone HTML export could not be saved.');
    }
  };

  if (view === 'login') {
    return <main className="login-screen">
      <div className="ambient ambient-login" aria-hidden="true" />
      <header className="auth-topbar"><Brand/><span className="local-badge"><i/>LOCAL DEMO</span></header>
      <section className="login-stage">
        <div className="login-copy"><span className="eyebrow"><Sparkles size={13}/> A QUIET SPACE TO MAKE</span><h1>Make the scene<br/><em>your own.</em></h1><p>A focused Canvas 2D workspace for a layered still-life illustration. Tune the seed, reveal the scene step by step, and export a self-contained artwork.</p><div className="login-points"><span><Check size={15}/> Deterministic rendering</span><span><Check size={15}/> Layers stay on your device</span></div></div>
        <form className="login-card" onSubmit={signIn}>
          <span className="card-mark"><Command size={18}/></span><div className="login-card-heading"><h2>Welcome to the studio</h2><p>Enter a display email to open the local demo workspace.</p></div>
          <label className="field-label" htmlFor="studio-email">Email address</label><input id="studio-email" type="email" autoComplete="email" required value={email} onChange={(event) => setEmail(event.target.value)} placeholder="you@example.com" />
          <button className="primary-button full-button" type="submit">Continue to workspace <ArrowRight size={15}/></button>
          <p className="local-note"><span/>This is a local demo gate—not real authentication. No account or server request is made.</p>
        </form>
      </section>
      <footer className="auth-footer"><span>CANVAS 2D STUDIO <i/> PRIVATE BY DEFAULT</span><span>DESIGNED FOR THE DETAILS</span></footer>
      {notice && <div className="toast" role="status">{notice}</div>}
    </main>;
  }

  return <main className="app-shell">
    <div className="ambient" aria-hidden="true" />
    <Sidebar view={view} openView={openView} email={email} onSignOut={() => { setSignedIn(false); setView('login'); }} />
    <section className="workspace-main">
      <header className="workspace-topbar">
        <div className="breadcrumb"><span>Workspace</span><ChevronRight size={13}/><b>{view === 'overview' ? 'Overview' : view === 'studio' ? 'Canvas Studio' : 'Export'}</b></div>
        <div className="topbar-right"><span className="local-badge"><i/>LOCAL SESSION</span><span className="avatar">{(email.trim()[0] || 'C').toUpperCase()}</span></div>
      </header>
      {view === 'overview' && <section className="page-content overview-page">
        <div className="page-heading"><div><span className="eyebrow"><i/> YOUR WORKSPACE</span><h1>Canvas, ready when you are.</h1><p>A small, deliberate workflow from the first reference to a publishable still life.</p></div><button className="primary-button" onClick={() => { setVisibleStep(ARTWORK_LAYERS.length); openView('studio'); }}>Open Canvas Studio <ArrowRight size={15}/></button></div>
        <div className="overview-stats"><div className="stat-item"><small>ARTBOARD</small><b>2576 <span>×</span> 1449</b></div><div className="stat-item"><small>DRAWING LAYERS</small><b>08 <span>layers</span></b></div><div className="stat-item"><small>RENDER MODE</small><b>Canvas 2D <span>· local</span></b></div><div className="stat-note"><span className="status-dot"/> Draft autosaved in this session</div></div>
        <div className="section-heading"><div><span className="eyebrow">THE PROCESS</span><h2>Seven steps to a finished scene</h2></div><span className="section-counter">01—07</span></div>
        <div className="step-grid">{STEPS.map((step, index) => <button className="step-card" key={step.title} onClick={() => { setVisibleStep(index === 6 ? ARTWORK_LAYERS.length : Math.min(index + 1, ARTWORK_LAYERS.length)); openView(index === 6 ? 'export' : 'studio'); }}><div className="step-card-top"><span className="step-index">{String(index + 1).padStart(2, '0')}</span><span className="step-card-icon">{index === 6 ? <Download size={16}/> : index === 2 ? <Layers size={16}/> : <Sparkles size={16}/>}</span></div><small className="step-tag">{step.tag}</small><h3>{step.title}</h3><p>{step.description}</p><span className="step-link">{index === 6 ? 'Open export' : 'Open in studio'} <ArrowRight size={13}/></span></button>)}</div>
        <div className="overview-footer"><span><Keyboard size={14}/> Keyboard shortcuts</span><kbd>1</kbd><span>Overview</span><kbd>2</kbd><span>Studio</span><kbd>3</kbd><span>Export</span><kbd>Space</kbd><span>Play steps</span></div>
      </section>}

      {view === 'studio' && <section className="page-content studio-page">
        <div className="page-heading studio-page-heading"><div><button className="back-link" onClick={() => openView('overview')}><ArrowLeft size={13}/> Back to overview</button><h1>Canvas Studio</h1><p>Compose the still life with a deterministic Canvas 2D renderer.</p></div><div className="heading-actions"><button className="quiet-button" onClick={resetArtwork}><RotateCcw size={14}/> Reset</button><button className="primary-button" onClick={() => { openView('export'); }}><Download size={14}/> Export artwork</button></div></div>
        <div className="editor-layout">
          <section className="canvas-column">
            <div className="canvas-toolbar"><div className="toolbar-title"><span className="live-dot"/><b>STILL LIFE / UNTITLED</b><span className="toolbar-divider"/> <span>2576 × 1449</span></div><div className="canvas-tools"><span className="tool-status"><span/> AUTO-FIT</span><button className="icon-button" aria-label="Reset artwork" title="Reset artwork" onClick={resetArtwork}><Maximize2 size={15}/></button></div></div>
            <div className="canvas-host"><canvas ref={canvasRef} className="artwork-canvas" aria-label="Overhead still-life composition with bedsheet, phone, box, charging cable, tea cup and biscuits" /></div>
            <div className="canvas-caption"><span><span className="render-bullet"/> Canvas 2D renderer <i/> local-only</span><span>{Object.values(activeLayers).filter(Boolean).length} / 8 layers visible <i/> seed {seed}</span></div>
            <div className="step-player"><div className="player-copy"><span className="eyebrow">STEP-BY-STEP BUILD</span><b>{visibleStep === 0 ? 'Scene hidden' : `${Math.min(visibleStep, 8)} of 8 · ${ARTWORK_LAYERS[Math.min(Math.max(visibleStep - 1, 0), 7)].label}`}</b></div><div className="player-controls"><button className="player-button" onClick={() => { if (playingSteps) setPlayingSteps(false); else { setVisibleStep(0); setPlayingSteps(true); } }}><span>{playingSteps ? <Pause size={14}/> : <Play size={14} fill="currentColor"/>}</span>{playingSteps ? 'Pause build' : 'Play step-by-step'}</button><div className="step-dots" aria-label={`Build step ${visibleStep} of 8`}>{ARTWORK_LAYERS.map((layer, index) => <button key={layer.key} title={`${index + 1}: ${layer.label}`} aria-label={`Show through step ${index + 1}`} className={index < visibleStep ? 'done' : ''} onClick={() => { setPlayingSteps(false); setVisibleStep(index + 1); }} />)}</div></div></div>
          </section>
          <aside className="inspector-panel">
            <div className="inspector-heading"><div><span className="eyebrow">INSPECTOR</span><h2>Scene controls</h2></div><span className="inspector-count">{Object.values(activeLayers).filter(Boolean).length}/8</span></div>
            <div className="inspector-section"><div className="panel-label"><span>LAYERS</span><button className="text-button" onClick={() => setActiveLayers({ ...DEFAULT_LAYERS })}>Show all</button></div><div className="layer-list">{ARTWORK_LAYERS.map((layer, index) => <div className={`layer-row ${activeLayers[layer.key] ? '' : 'muted'}`} key={layer.key}><span className="layer-number">{String(index + 1).padStart(2, '0')}</span><span className="layer-swatch" data-layer={layer.key}/><span className="layer-name">{layer.label}</span><button className="visibility-button" title={`${activeLayers[layer.key] ? 'Hide' : 'Show'} ${layer.label}`} aria-label={`${activeLayers[layer.key] ? 'Hide' : 'Show'} ${layer.label}`} aria-pressed={activeLayers[layer.key]} onClick={() => toggleLayer(layer.key)}>{activeLayers[layer.key] ? <Eye size={15}/> : <EyeOff size={15}/>}</button></div>)}</div></div>
        <div className="inspector-section seed-section"><div className="panel-label"><span>SEED</span><button className="text-button" onClick={randomizeSeed}><Shuffle size={12}/> Randomize</button></div><div className="seed-value"><b>{String(seed).padStart(4, '0')}</b><span>Deterministic variation</span></div><input className="range-control" type="range" min="1" max="9999" value={seed} onChange={(event) => setSeed(Number(event.target.value))} aria-label="Artwork seed" style={{ '--range-progress': `${((seed - 1) / 9998) * 100}%` } as CSSProperties}/><div className="range-labels"><span>1</span><span>9999</span></div></div>
            <div className="inspector-section texture-section"><div><span className="panel-label-text">Surface texture</span><small>Fabric grain & biscuit crumbs</small></div><button className={`switch ${showTexture ? 'on' : ''}`} role="switch" aria-checked={showTexture} aria-label="Toggle surface texture" onClick={() => setShowTexture((current) => !current)}><span/></button></div>
            <div className="inspector-footnote"><span className="status-dot"/>Rendering stays in this browser</div>
          </aside>
        </div>
      </section>}

      {view === 'export' && <section className="page-content export-page">
        <div className="page-heading"><div><button className="back-link" onClick={() => openView('overview')}><ArrowLeft size={13}/> Back to overview</button><h1>Export your artwork</h1><p>Package the current composition as one portable, self-contained HTML file.</p></div><button className="quiet-button" onClick={() => openView('studio')}><Layers size={14}/> Edit layers</button></div>
        <div className="export-layout"><div className="export-preview-card"><div className="preview-top"><span><span className="live-dot"/> LIVE PREVIEW</span><span>HTML / SINGLE FILE</span></div>{artworkData ? <img className="export-preview" src={artworkData} alt="Preview of your current still-life artwork"/> : <div className="preview-empty"><Sparkles size={24}/><p>Open the studio to render your composition.</p><button className="quiet-button" onClick={() => openView('studio')}>Open Studio <ArrowRight size={14}/></button></div>}<div className="preview-details"><div><small>ARTBOARD</small><b>2576 × 1449</b></div><div><small>SEED</small><b>{seed}</b></div><div><small>TEXTURE</small><b>{showTexture ? 'Enabled' : 'Disabled'}</b></div></div></div>
          <aside className="export-details"><span className="export-icon"><Download size={19}/></span><span className="eyebrow">READY TO PUBLISH</span><h2>A portable piece of the studio.</h2><p>Your export is one HTML file with the current image embedded. It opens directly in a browser without a server, fonts, or external dependencies.</p><ul><li><Check size={14}/> Current layer visibility preserved</li><li><Check size={14}/> Seed {seed} and texture state included</li><li><Check size={14}/> PNG artwork embedded in the HTML</li></ul><button className="primary-button full-button" onClick={() => void exportStandalone()} disabled={!artworkData}><Download size={15}/> Download artwork.html</button><small className="export-privacy">No account, upload, or external service required.</small></aside></div>
      </section>}
      <footer className="workspace-footer"><span>CANVAS 2D STUDIO <i/> LOCAL RENDERING</span><span><kbd>1</kbd> Overview <kbd>2</kbd> Studio <kbd>3</kbd> Export <kbd>Space</kbd> Play build</span></footer>
    </section>
    {notice && <div className="toast" role="status">{notice}</div>}
  </main>;
}

function Brand() {
  return <a className="brand-lockup" href="#workspace" onClick={(event) => event.preventDefault()}><span className="brand-symbol"><Command size={17}/></span><span><b>CANVAS</b><small>2D STUDIO</small></span></a>;
}

function Sidebar({ view, openView, email, onSignOut }: { view: View; openView: (view: View) => void; email: string; onSignOut: () => void }) {
  return <aside className="sidebar"><Brand/><div className="workspace-switcher"><span className="workspace-avatar">C</span><span><b>Personal workspace</b><small>Local session</small></span><span className="switcher-caret">⌄</span></div><div className="sidebar-label">WORKSPACE</div><nav className="side-navigation" aria-label="Workspace navigation"><button className={view === 'overview' ? 'active' : ''} onClick={() => openView('overview')}><LayoutDashboard size={16}/> Overview <kbd>1</kbd></button><button className={view === 'studio' ? 'active' : ''} onClick={() => openView('studio')}><Layers size={16}/> Canvas Studio <kbd>2</kbd></button><button className={view === 'export' ? 'active' : ''} onClick={() => openView('export')}><Download size={16}/> Export <kbd>3</kbd></button></nav><div className="sidebar-bottom"><div className="sidebar-info"><span className="info-glyph"><Sparkles size={14}/></span><span><b>Local-first workspace</b><small>Your art stays on this device.</small></span></div><button className="user-menu" title={`Signed in as ${email}`} onClick={onSignOut}><span className="avatar">{(email.trim()[0] || 'C').toUpperCase()}</span><span><b>{email || 'Creator'}</b><small>Local demo session</small></span><span className="user-caret">···</span></button></div></aside>;
}
