import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Capacitor } from '@capacitor/core';
import {
  Activity, AudioLines, Check, ChevronDown, CircleHelp, Download, Grid3X3, Headphones,
  Library, LoaderCircle, LogOut, Mic, Music2, Pause, Play, Search, Settings2, Shuffle,
  Sparkles, Square, Volume2, Waves, X,
} from 'lucide-react';
import { LocalAuth } from './local-auth';
import { audioBridge, type StudioMode } from './core/audioBridge';
import { matchCatalogPrompt, parsePrompt } from './core/promptParser';
import {
  getVisualAnalyser, setMasterVolume, startAmbient, startMicrophone, startMusic,
  stopStudioAudio, triggerObjectAction, type YamnetClass,
} from './audio/engine';
import { exportStudioClip } from './export/videoExporter';
import { OBJECT_CATEGORIES, OBJECTS_CATALOG, type ObjectAction, type ObjectProfile } from './data/objects';
import CanvasViewport from './visuals/CanvasViewport';

const firstProfile = OBJECTS_CATALOG[0];
const NATURE_PRESETS = ['Rain', 'Ocean', 'Wind', 'Thunderstorm', 'Campfire'];
const MODE_COPY: Record<StudioMode, { label: string; title: string; description: string }> = {
  music: { label: 'Beat lab', title: 'Procedural music', description: 'Seeded Euclidean rhythm, Markov melody and FFT-reactive visuals.' },
  nature: { label: 'Field studio', title: 'Nature & Foley', description: 'Shape rain, ocean, wind, thunder and fire from synthesized noise.' },
  live: { label: 'Live input', title: 'Microphone worlds', description: 'Listen locally, classify with YAMNet and let the scene follow the sound.' },
};

function modeIcon(mode: StudioMode) {
  if (mode === 'music') return <Music2 size={15}/>;
  if (mode === 'nature') return <Waves size={15}/>;
  return <Mic size={15}/>;
}

function shortSeed(): number {
  if (typeof crypto !== 'undefined' && 'getRandomValues' in crypto) {
    return crypto.getRandomValues(new Uint32Array(1))[0] % 1_000_000;
  }
  return Math.floor(Math.random() * 1_000_000);
}

export default function App() {
  const isAndroidNative = Capacitor.getPlatform() === 'android';
  const [localUser, setLocalUser] = useState(() => localStorage.getItem('dg-local-user') || '');
  const [mode, setMode] = useState<StudioMode>('music');
  const [selectedObject, setSelectedObject] = useState<ObjectProfile>(firstProfile);
  const [selectedActionId, setSelectedActionId] = useState(firstProfile.actions[0].id);
  const [activeCategory, setActiveCategory] = useState('all');
  const [librarySearch, setLibrarySearch] = useState('');
  const [activePreset, setActivePreset] = useState('Rain');
  const [bpm, setBpm] = useState(112);
  const [seed, setSeed] = useState(24812);
  const [lockedSeed, setLockedSeed] = useState(false);
  const [intensity, setIntensity] = useState(0.72);
  const [volume, setVolume] = useState(0.72);
  const [aspect, setAspect] = useState<'landscape' | 'portrait'>('landscape');
  const [playing, setPlaying] = useState(false);
  const [micState, setMicState] = useState<'idle' | 'starting' | 'active' | 'error'>('idle');
  const [micMessage, setMicMessage] = useState('Microphone is off');
  const [detections, setDetections] = useState<YamnetClass[]>([]);
  const [modelStatus, setModelStatus] = useState('YAMNet model loads locally when microphone starts');
  const [prompt, setPrompt] = useState('');
  const [notice, setNotice] = useState('');
  const [fps, setFps] = useState(0);
  const [fftBars, setFftBars] = useState<number[]>(() => Array.from({ length: 32 }, (_, i) => 0.08 + (i % 5) * 0.025));
  const [exportBusy, setExportBusy] = useState(false);
  const [exportProgress, setExportProgress] = useState(0);
  const [exportStage, setExportStage] = useState('');
  const [exportSeconds, setExportSeconds] = useState(8);
  const [telemetryOpen, setTelemetryOpen] = useState(true);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const libraryRef = useRef<HTMLElement | null>(null);
  const noticeTimer = useRef<number | null>(null);

  const actionCount = OBJECTS_CATALOG.reduce((total, object) => total + object.actions.length, 0);
  const selectedAction = selectedObject.actions.find((action) => action.id === selectedActionId) || selectedObject.actions[0];
  const filteredObjects = useMemo(() => OBJECTS_CATALOG.filter((object) => {
    const categoryMatch = activeCategory === 'all' || object.category === activeCategory;
    const query = librarySearch.trim().toLowerCase();
    const textMatch = !query || `${object.name} ${object.description} ${object.category} ${object.tags.join(' ')} ${object.actions.map((action) => `${action.label} ${action.driver}`).join(' ')}`.toLowerCase().includes(query);
    return categoryMatch && textMatch;
  }), [activeCategory, librarySearch]);

  useEffect(() => {
    document.title = 'Dependency Ghost — Audio Visual Studio';
    return () => {
      stopStudioAudio();
      if (noticeTimer.current) window.clearTimeout(noticeTimer.current);
    };
  }, []);

  useEffect(() => {
    let raf = 0;
    let frames = 0;
    let last = performance.now();
    const frequency = new Uint8Array(1024);
    const sample = (now: number) => {
      frames += 1;
      if (now - last >= 500) {
        setFps(Math.round(frames * 1000 / (now - last)));
        frames = 0;
        last = now;
        const analyser = getVisualAnalyser();
        if (analyser) {
          analyser.getByteFrequencyData(frequency.subarray(0, Math.min(analyser.frequencyBinCount, frequency.length)));
          const count = Math.min(analyser.frequencyBinCount, frequency.length);
          const bars = Array.from({ length: 32 }, (_, index) => {
            const start = Math.floor(index * count / 32);
            const end = Math.max(start + 1, Math.floor((index + 1) * count / 32));
            let total = 0;
            for (let i = start; i < end; i += 1) total += frequency[i];
            return Math.max(0.06, Math.min(1, total / Math.max(1, end - start) / 255));
          });
          setFftBars(bars);
        } else {
          setFftBars((bars) => bars.map((_, index) => 0.08 + Math.abs(Math.sin(now / 480 + index * 0.46)) * (playing ? 0.62 : 0.18)));
        }
      }
      raf = window.requestAnimationFrame(sample);
    };
    raf = window.requestAnimationFrame(sample);
    return () => window.cancelAnimationFrame(raf);
  }, [playing]);

  const notify = useCallback((message: string) => {
    setNotice(message);
    if (noticeTimer.current) window.clearTimeout(noticeTimer.current);
    noticeTimer.current = window.setTimeout(() => setNotice(''), 3600);
  }, []);

  const selectProfile = useCallback((profile: ObjectProfile, action?: ObjectAction) => {
    setSelectedObject(profile);
    setSelectedActionId(action?.id || profile.actions[0].id);
  }, []);

  const switchMode = useCallback((nextMode: StudioMode) => {
    if (nextMode === mode) return;
    stopStudioAudio();
    setPlaying(false);
    setMicState('idle');
    setMicMessage('Microphone is off');
    setMode(nextMode);
  }, [mode]);

  const handleClassification = useCallback((classes: YamnetClass[], status: string) => {
    if (classes.length) {
      setDetections(classes);
      const top = classes[0];
      audioBridge.detectedClass = top.className;
      audioBridge.confidence = top.score;
      const match = matchCatalogPrompt(top.className);
      if (match && top.score > 0.08 && match.object.id !== selectedObject.id) {
        setSelectedObject(match.object);
        setSelectedActionId(match.action.id);
      }
    }
    setModelStatus(status);
    setMicMessage(classes[0] ? `Listening · ${classes[0].className}` : 'Listening for environmental sound');
  }, [selectedObject.id]);

  const startCurrentMode = useCallback(async () => {
    if (mode === 'live') {
      setMicState('starting');
      setMicMessage('Requesting microphone access…');
      setModelStatus('Loading local YAMNet model…');
      try {
        await startMicrophone(handleClassification);
        setMicState('active');
        setPlaying(true);
        setMicMessage('Microphone active · classification runs on this device');
        notify('Microphone is live. Audio stays on this device.');
      } catch (error) {
        setMicState('error');
        setPlaying(false);
        const message = error instanceof Error ? error.message : 'Microphone could not start.';
        setMicMessage(message);
        setModelStatus('Classifier idle');
        notify(message);
      }
      return;
    }
    try {
      if (mode === 'music') await startMusic({ bpm, seed, intensity });
      else await startAmbient(activePreset, intensity);
      setPlaying(true);
      setMicState('idle');
      notify(mode === 'music' ? 'Beat engine running.' : `${activePreset} soundscape running.`);
    } catch (error) {
      notify(error instanceof Error ? error.message : 'Audio could not start.');
    }
  }, [activePreset, bpm, handleClassification, intensity, mode, notify, seed]);

  const stopPlayback = useCallback(() => {
    stopStudioAudio();
    setPlaying(false);
    setMicState('idle');
    setMicMessage('Microphone is off');
    setModelStatus('YAMNet model loads locally when microphone starts');
  }, []);

  const playObjectAction = useCallback(async (profile: ObjectProfile, action: ObjectAction) => {
    selectProfile(profile, action);
    try {
      await triggerObjectAction(profile, action);
      if (mode !== 'live') setPlaying(true);
      notify(`${profile.name} · ${action.label}`);
    } catch (error) {
      notify(error instanceof Error ? error.message : 'Could not synthesize this action.');
    }
  }, [mode, notify, selectProfile]);

  const randomAction = useCallback(() => {
    const pick = Math.floor(Math.random() * actionCount);
    let cursor = pick;
    for (const profile of OBJECTS_CATALOG) {
      if (cursor < profile.actions.length) {
        setActiveCategory(profile.category);
        setLibrarySearch('');
        void playObjectAction(profile, profile.actions[cursor]);
        notify(`Random ${pick + 1} of ${actionCount} · ${profile.name} / ${profile.actions[cursor].label}`);
        return;
      }
      cursor -= profile.actions.length;
    }
  }, [actionCount, notify, playObjectAction]);

  const runPrompt = useCallback(() => {
    const parsed = parsePrompt(prompt);
    if (parsed.mode !== 'objects') switchMode(parsed.mode);
    if (parsed.bpm) setBpm(parsed.bpm);
    if (parsed.preset) setActivePreset(parsed.preset);
    const match = matchCatalogPrompt(prompt);
    if (match) {
      setActiveCategory(match.object.category);
      setLibrarySearch('');
      void playObjectAction(match.object, match.action);
      notify(`Matched ${match.object.name} · ${match.action.label}`);
      return;
    }
    if (parsed.mode === 'nature') {
      notify(`Scene set to ${parsed.preset || 'Rain'} · press Play to generate.`);
      return;
    }
    if (parsed.mode === 'music') {
      notify(`Beat preset set to ${parsed.mood}${parsed.bpm ? ` · ${parsed.bpm} BPM` : ''}. Press Play to generate.`);
      return;
    }
    notify('No exact match yet. Try an object, action, material or scene such as “metal rain” or “stormy ocean”.');
  }, [notify, playObjectAction, prompt, switchMode]);

  const exportVideo = useCallback(async () => {
    if (!canvasRef.current) {
      notify('3D canvas is not ready yet. Wait for the preview to render, then export.');
      return;
    }
    setExportBusy(true);
    setExportProgress(0);
    setExportStage('Preparing local recorder');
    try {
      const blob = await exportStudioClip(canvasRef.current, exportSeconds, (progress, stage) => {
        setExportProgress(progress);
        setExportStage(stage);
      });
      const filename = `dependency-ghost-${mode}-${Date.now()}.mp4`;
      const file = new File([blob], filename, { type: 'video/mp4' });
      if (navigator.canShare?.({ files: [file] }) && navigator.share) {
        await navigator.share({ files: [file], title: 'Dependency Ghost studio export' });
      } else {
        const url = URL.createObjectURL(blob);
        const anchor = document.createElement('a');
        anchor.href = url;
        anchor.download = filename;
        document.body.appendChild(anchor);
        anchor.click();
        anchor.remove();
        window.setTimeout(() => URL.revokeObjectURL(url), 15_000);
      }
      notify('MP4 export ready.');
    } catch (error) {
      notify(error instanceof Error ? error.message : 'MP4 export failed.');
    } finally {
      setExportBusy(false);
      setExportStage('');
    }
  }, [exportSeconds, mode, notify]);

  function signOut() {
    localStorage.removeItem('dg-local-user');
    setLocalUser('');
    stopPlayback();
  }

  if (isAndroidNative && !localUser) {
    return <LocalAuth onLogin={(email) => { localStorage.setItem('dg-local-user', email); setLocalUser(email); }} />;
  }

  return (
    <div className="studio-shell">
      <aside className="studio-sidebar">
        <div className="studio-brand">
          <div className="studio-mark"><AudioLines size={17}/></div>
          <div className="studio-brand-name"><strong>DEPENDENCY GHOST</strong><span>SONIC WORLDS</span></div>
          <button className="ghost-icon collapse-side" aria-label="Collapse sidebar" title="Collapse sidebar"><ChevronDown size={14}/></button>
        </div>
        <button className="workspace-switch"><span className="workspace-avatar">S</span><span><b>Personal workspace</b><small>Audio Visual Studio</small></span><ChevronDown size={14}/></button>
        <div className="side-section-label">WORKSPACE</div>
        <nav className="side-nav" aria-label="Main navigation">
          <button className="side-nav-item active"><Activity size={15}/><span>Studio</span><kbd>⌘ 1</kbd></button>
          <button className="side-nav-item" onClick={() => libraryRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })}><Library size={15}/><span>Object library</span><small>{OBJECTS_CATALOG.length}</small></button>
          <button className="side-nav-item" onClick={() => setTelemetryOpen((value) => !value)}><Grid3X3 size={15}/><span>Telemetry</span></button>
        </nav>
        <div className="sidebar-spacer"/>
        <div className="sidebar-engine-card">
          <div className="engine-state"><span className={`engine-dot ${playing ? 'on' : ''}`}/><b>{playing ? (mode === 'live' ? 'Microphone live' : 'Audio engine live') : 'Engine ready'}</b><span className="engine-state-text">{playing ? 'RUNNING' : 'IDLE'}</span></div>
          <p>{playing ? (mode === 'live' ? 'Classification and visuals are running locally.' : 'Procedural audio is routed through the shared master bus.') : 'Choose a mode and press play to begin.'}</p>
          <span className="local-badge"><span/> LOCAL PROCESSING</span>
        </div>
        <div className="profile-row">
          <div className="profile-avatar">{isAndroidNative && localUser ? localUser.slice(0, 2).toUpperCase() : 'DG'}</div>
          <div className="profile-copy"><b>{isAndroidNative && localUser ? localUser.split('@')[0] : 'Studio user'}</b><small>{isAndroidNative ? 'Local phone profile' : 'Personal workspace'}</small></div>
          {isAndroidNative && <button className="ghost-icon sign-out" onClick={signOut} title="Sign out" aria-label="Sign out"><LogOut size={14}/></button>}
        </div>
      </aside>

      <main className="studio-main">
        <header className="studio-topbar">
          <div className="breadcrumbs"><span>Workspace</span><i>/</i><b>Audio Visual Studio</b></div>
          <div className="topbar-actions">
            <label className="top-search"><Search size={14}/><input aria-label="Search objects" placeholder="Search sounds and objects" value={librarySearch} onChange={(event) => { setLibrarySearch(event.target.value); libraryRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }); }}/><kbd>⌘ K</kbd></label>
            <button className="ghost-icon top-help" title="About this studio" onClick={() => notify('Three procedural modes · 100 object profiles · 500 tailored sound actions')}><CircleHelp size={15}/></button>
            <span className="top-online"><i/> SYSTEM READY</span>
          </div>
        </header>

        <div className="studio-content">
          <section className="studio-heading">
            <div><div className="eyebrow">AUDIO VISUAL STUDIO / LOCAL ENGINE</div><h1>Make sound <em>visible.</em></h1><p>Procedural audio, live sound worlds and tactile object simulations in one workspace.</p></div>
            <button className="button secondary random-button" onClick={randomAction}><Shuffle size={14}/> Random 1 of {actionCount}</button>
          </section>

          <div className="mode-row">
            {(Object.keys(MODE_COPY) as StudioMode[]).map((key) => <button key={key} className={`mode-tab ${mode === key ? 'selected' : ''}`} onClick={() => switchMode(key)}>{modeIcon(key)}<span>{MODE_COPY[key].label}</span>{mode === key && <i/>}</button>)}
            <span className="mode-tip"><Sparkles size={13}/> Seeded · offline-ready · no audio samples</span>
          </div>

          <section className="workspace-grid">
            <div className="preview-column">
              <div className="preview-card">
                <div className="preview-head">
                  <div className="preview-label"><span className="preview-live-dot"/><span>LIVE PREVIEW</span><span className="slash">/</span><b>{selectedObject.name}</b></div>
                  <div className="preview-tools"><span className="aspect-label">ASPECT</span><button className={aspect === 'landscape' ? 'selected' : ''} onClick={() => setAspect('landscape')}>16:9</button><button className={aspect === 'portrait' ? 'selected' : ''} onClick={() => setAspect('portrait')}>9:16</button><button className="preview-fullscreen" title="Preview uses the selected export aspect" onClick={() => notify('Change 16:9 / 9:16 above to set the export frame.')}>⛶</button></div>
                </div>
                <div className="canvas-well">
                  <CanvasViewport mode={mode} profile={selectedObject} aspect={aspect} onCanvas={(canvas) => { canvasRef.current = canvas; }}/>
                  <div className="canvas-overlay-top"><span className="scene-pill">{mode === 'live' ? (audioBridge.detectedClass || 'LISTENING') : mode === 'nature' ? activePreset.toUpperCase() : audioBridge.isDrop ? 'DROP' : 'STUDIO SCENE'}</span><span className="scene-coordinate">{selectedObject.archetype.replaceAll('_', ' ')}</span></div>
                  <div className="canvas-overlay-bottom"><span><i/> {mode === 'live' ? micState === 'active' ? 'MIC INPUT' : 'MIC STANDBY' : playing ? 'AUDIO ACTIVE' : 'PREVIEW'}</span><span>{fps} FPS <i className="overlay-divider"/> {aspect === 'landscape' ? '1920 × 1080' : '1080 × 1920'}</span></div>
                </div>
                <div className="fft-strip"><div className="fft-title"><AudioLines size={13}/><span>MASTER BUS / FFT</span></div><div className="fft-bars" aria-label="Live FFT frequency visualization">{fftBars.map((height, index) => <i key={index} style={{ height: `${Math.max(8, height * 100)}%`, opacity: 0.4 + height * 0.6 }}/>)}</div><div className="fft-readout"><span>LOW <b>{Math.round(audioBridge.bass * 100)}%</b></span><span>MID <b>{Math.round(audioBridge.mid * 100)}%</b></span><span>HIGH <b>{Math.round(audioBridge.treble * 100)}%</b></span></div></div>
              </div>

              <section className="object-library" ref={libraryRef}>
                <div className="library-heading"><div><div className="eyebrow">DATA-DRIVEN SOUND OBJECTS</div><h2>Object library <small>{OBJECTS_CATALOG.length} objects · {actionCount} actions</small></h2></div><div className="library-search"><Search size={14}/><input aria-label="Filter object catalog" placeholder="Search 100+ objects…" value={librarySearch} onChange={(event) => setLibrarySearch(event.target.value)}/>{librarySearch && <button onClick={() => setLibrarySearch('')} aria-label="Clear search"><X size={13}/></button>}</div></div>
                <div className="category-strip"><button className={activeCategory === 'all' ? 'active' : ''} onClick={() => setActiveCategory('all')}>All <span>{OBJECTS_CATALOG.length}</span></button>{OBJECT_CATEGORIES.map((category) => <button key={category.id} className={activeCategory === category.id ? 'active' : ''} onClick={() => setActiveCategory(category.id)}>{category.name}</button>)}</div>
                <div className="object-results"><div className="object-list">{filteredObjects.length ? filteredObjects.map((object) => <button key={object.id} className={`object-row ${selectedObject.id === object.id ? 'active' : ''}`} onClick={() => selectProfile(object)}><span className="object-swatch" style={{ background: object.color, boxShadow: `0 0 12px ${object.color}55` }}/><span className="object-row-copy"><b>{object.name}</b><small>{object.category.replaceAll('-', ' ')}</small></span><span className="object-action-count">{object.actions.length} actions</span></button>) : <div className="library-empty">No matching objects. Try a material, sound or action.</div>}</div>
                  <div className="action-panel"><div className="action-panel-head"><div><span className="object-swatch large" style={{ background: selectedObject.color }}/><div><b>{selectedObject.name}</b><small>{selectedObject.description}</small></div></div><button className="icon-button" onClick={() => void playObjectAction(selectedObject, selectedAction)} title="Play selected action"><Play size={14}/></button></div><div className="action-buttons">{selectedObject.actions.map((action, index) => <button key={action.id} className={`action-card ${selectedActionId === action.id ? 'chosen' : ''}`} onClick={() => { setSelectedActionId(action.id); void playObjectAction(selectedObject, action); }}><span className="action-index">0{index + 1}</span><span className="action-copy"><b>{action.label}</b><small>{action.driver}</small></span><span className="action-play"><Play size={12} fill="currentColor"/></span></button>)}</div><div className="kernel-note"><span className="kernel-icon">⌘</span><span><b>{selectedObject.archetype.replaceAll('_', ' ')}</b><small>PARAMETER PROFILE · {selectedObject.baseFreqs[0]} Hz base resonance</small></span></div></div>
                </div>
              </section>
            </div>

            <aside className="controls-column">
              <section className="control-card mode-control-card">
                <div className="control-card-head"><div><div className="eyebrow">ACTIVE MODE</div><h2>{MODE_COPY[mode].title}</h2></div><span className="mode-icon-box">{modeIcon(mode)}</span></div><p className="control-description">{MODE_COPY[mode].description}</p>
                {mode === 'music' && <div className="mode-settings"><div className="setting-line"><label htmlFor="bpm-range">TEMPO <b>{bpm} <small>BPM</small></b></label><input id="bpm-range" type="range" min="60" max="170" value={bpm} onChange={(event) => setBpm(Number(event.target.value))}/><div className="range-ends"><span>60</span><span>170</span></div></div><div className="seed-row"><div><b>Random seed</b><small>{lockedSeed ? 'Locked · repeatable variation' : 'New pattern on every seed'}</small></div><span className="seed-value">{seed}</span><button className={`lock-button ${lockedSeed ? 'locked' : ''}`} title={lockedSeed ? 'Unlock seed' : 'Lock seed'} onClick={() => setLockedSeed((value) => !value)}>{lockedSeed ? <Check size={13}/> : <span>◇</span>}</button><button className="seed-shuffle" title="Create new seed" disabled={lockedSeed} onClick={() => setSeed(shortSeed())}><Shuffle size={13}/></button></div></div>}
                {mode === 'nature' && <div className="preset-grid">{NATURE_PRESETS.map((preset) => <button key={preset} className={activePreset === preset ? 'active' : ''} onClick={() => setActivePreset(preset)}><span className={`preset-icon ${preset.toLowerCase()}`}>{preset === 'Rain' ? '▦' : preset === 'Ocean' ? '≈' : preset === 'Wind' ? '≋' : preset === 'Thunderstorm' ? 'ϟ' : '♨'}</span>{preset}</button>)}</div>}
                {mode === 'live' && <div className={`mic-status ${micState}`}><span className="mic-status-icon"><Mic size={14}/></span><div><b>{micState === 'active' ? 'Microphone active' : micState === 'starting' ? 'Connecting…' : micState === 'error' ? 'Microphone unavailable' : 'Microphone is off'}</b><small>{micMessage}</small></div><span className="privacy-chip">ON DEVICE</span></div>}
                <div className="level-row"><div className="level-label"><span>Intensity</span><b>{Math.round(intensity * 100)}%</b></div><input type="range" min="0.15" max="1" step="0.01" value={intensity} onChange={(event) => setIntensity(Number(event.target.value))}/></div>
                <div className="transport-row"><button className="transport-main" onClick={() => playing ? stopPlayback() : void startCurrentMode()} disabled={micState === 'starting'}>{micState === 'starting' ? <LoaderCircle size={15} className="spin"/> : playing ? mode === 'live' ? <Square size={13} fill="currentColor"/> : <Pause size={15} fill="currentColor"/> : <Play size={15} fill="currentColor"/>}<span>{micState === 'starting' ? 'Starting…' : playing ? mode === 'live' ? 'Stop listening' : 'Stop engine' : mode === 'live' ? 'Start listening' : 'Generate sound'}</span></button><button className="transport-stop" title="Stop all audio" onClick={stopPlayback}><Square size={13}/></button></div>
                <div className="volume-row"><Volume2 size={14}/><span>Master volume</span><input aria-label="Master volume" type="range" min="0" max="1" step="0.01" value={volume} onChange={(event) => { const next = Number(event.target.value); setVolume(next); setMasterVolume(next); }}/><b>{Math.round(volume * 100)}%</b></div>
              </section>

              {mode === 'live' && <section className="control-card classifier-card"><div className="mini-card-head"><span><Activity size={14}/> LIVE CLASSIFIER</span><span className={`classifier-live ${micState === 'active' ? 'active' : ''}`}><i/>{micState === 'active' ? 'LISTENING' : 'IDLE'}</span></div><div className="classifier-status">{modelStatus}</div>{detections.length ? <div className="detection-list">{detections.slice(0, 4).map((item, index) => <div className="detection-row" key={item.className}><span>{item.className}</span><div className="detection-track"><i style={{ width: `${Math.max(3, Math.min(100, item.score * 100))}%` }}/></div><b>{Math.round(item.score * 100)}%</b><small>{index === 0 ? 'TOP' : ''}</small></div>)}</div> : <div className="classifier-empty">Start listening to see the highest-probability AudioSet classes here.</div>}<div className="privacy-note"><span>◉</span> Microphone audio is not uploaded. Local analysis only.</div></section>}

              <section className="control-card prompt-card"><div className="mini-card-head"><span><Sparkles size={14}/> PROMPT TO SCENE</span><span className="optional-chip">KEYWORD MATCH</span></div><p>Describe a sound world or object action. The parser sets a mode and matches a local profile.</p><div className="prompt-input-wrap"><textarea value={prompt} onChange={(event) => setPrompt(event.target.value)} placeholder={'Try “calm ocean sunset”, “dark phonk at 128 BPM” or “metal rain on a roof”'} rows={3} onKeyDown={(event) => { if ((event.metaKey || event.ctrlKey) && event.key === 'Enter') runPrompt(); }}/><button onClick={runPrompt} title="Match prompt"><Sparkles size={14}/></button></div><div className="prompt-examples"><button onClick={() => setPrompt('stormy ocean at night')}>stormy ocean</button><button onClick={() => setPrompt('dark phonk at 128 BPM')}>dark phonk</button><button onClick={() => setPrompt('rain on metal')}>rain on metal</button></div></section>

              <section className="control-card export-card"><div className="mini-card-head"><span><Download size={14}/> OFFLINE EXPORT</span><span className="offline-ready"><i/> LOCAL WASM</span></div><p>Record the current canvas and master bus, then encode MP4 on this device.</p><div className="export-options"><label>Duration<select value={exportSeconds} onChange={(event) => setExportSeconds(Number(event.target.value))}><option value={3}>3 seconds</option><option value={5}>5 seconds</option><option value={8}>8 seconds</option><option value={12}>12 seconds</option><option value={20}>20 seconds</option></select></label><span>{aspect === 'landscape' ? '16:9' : '9:16'} · 30 FPS</span></div><button className="export-button" onClick={() => void exportVideo()} disabled={exportBusy}>{exportBusy ? <><LoaderCircle size={14} className="spin"/> {exportStage || 'Preparing…'}</> : <><Download size={14}/> Export MP4</>}</button>{exportBusy && <div className="export-progress"><i style={{ width: `${Math.round(exportProgress * 100)}%` }}/><span>{Math.round(exportProgress * 100)}%</span></div>}</section>
            </aside>
          </section>

          {telemetryOpen && <section className="telemetry-card"><div className="telemetry-head"><div><span className="telemetry-icon"><Activity size={14}/></span><div><b>System telemetry</b><small>Live engine diagnostics</small></div></div><button className="ghost-icon" onClick={() => setTelemetryOpen(false)} title="Hide telemetry"><X size={14}/></button></div><div className="telemetry-grid"><div><small>ENGINE MODE</small><b><i className={`telemetry-dot ${playing ? 'active' : ''}`}/>{mode.toUpperCase()}</b></div><div><small>RENDER LOOP</small><b>{fps || '—'} <em>FPS</em></b></div><div><small>DETECTED CLASS</small><b className="telemetry-detected">{mode === 'live' ? audioBridge.detectedClass : audioBridge.isDrop ? 'Drop section' : playing ? 'Audio generated' : 'Idle'}</b></div><div><small>CONFIDENCE / PULSE</small><b>{mode === 'live' ? `${Math.round(audioBridge.confidence * 100)}%` : `${Math.round(audioBridge.pulse * 100)}%`}</b></div></div><div className="telemetry-tags"><span>THREE.JS WEBGL</span><span>SHARED FFT BUS</span><span>{modelStatus.includes('fallback') ? 'DSP FALLBACK' : 'YAMNET READY'}</span><span>GPU CLEANUP ENABLED</span></div></section>}
          {!telemetryOpen && <button className="telemetry-show" onClick={() => setTelemetryOpen(true)}><Activity size={14}/> Show telemetry</button>}
          <footer className="studio-footer"><span><Headphones size={13}/> Build sound into a world.</span><span>React · Web Audio · Three.js · TensorFlow Lite · FFmpeg WASM</span></footer>
        </div>
      </main>
      {notice && <div className="studio-toast" role="status"><Check size={14}/>{notice}<button onClick={() => setNotice('')} aria-label="Dismiss"><X size={13}/></button></div>}
    </div>
  );
}
