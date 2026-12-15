import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { CSSProperties, MouseEvent as ReactMouseEvent, PointerEvent as ReactPointerEvent } from 'react';
import { Activity, ArrowLeft, ArrowRight, AudioLines, Check, ChevronDown, Copy, Download, Mic, Pause, Play, Settings2, Sparkles, Square, Waves, X } from 'lucide-react';
import ThreeStage from './ThreeStage';
import { extractFeatures, makeDemoFeatures } from './dsp/featureExtractor';
import { startRecording, type RecordingSession } from './dsp/micRecorder';
import { exportFeatureAudio, exportFeaturePack, featureJsSnippet } from './dsp/featureExporters';
import { playFeatureBuffer, renderFeatureOffline } from './dsp/resynthesizer';
import { DEFAULT_SYNTH_MACROS, SYNTH_MODES, type FeatureCurves, type SynthMacros, type SynthMode } from './dsp/types';
import type { Mode } from './audio';
import { isAndroidApp, requestAndroidMicrophonePermission, saveBlob } from './nativeAndroid';

const BASE_MODE: Record<SynthMode, Mode> = { scifi: 'game', droid: 'game', ui: 'ui', metal: 'game', whoosh: 'animation' };
const SEED_START = 8492;

export default function App() {
  const [view, setView] = useState<'landing' | 'studio'>('landing');
  const [mode, setMode] = useState<SynthMode>('scifi');
  const [macros, setMacros] = useState<SynthMacros>(DEFAULT_SYNTH_MACROS);
  const [features, setFeatures] = useState<FeatureCurves | null>(null);
  const [output, setOutput] = useState<AudioBuffer | null>(null);
  const [recording, setRecording] = useState(false);
  const [rendering, setRendering] = useState(false);
  const [requestingMic, setRequestingMic] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [inspector, setInspector] = useState(false);
  const [showExports, setShowExports] = useState(false);
  const [seed, setSeed] = useState(SEED_START);
  const [notice, setNotice] = useState('');
  const session = useRef<RecordingSession | null>(null);
  const captureIntent = useRef(false);
  const lastPointerType = useRef('');
  const timer = useRef<number | null>(null);
  const playingTimer = useRef<number | null>(null);
  const noticeTimer = useRef<number | null>(null);
  const stagePulse = useRef(0);

  const say = useCallback((message: string) => {
    setNotice(message);
    if (noticeTimer.current) window.clearTimeout(noticeTimer.current);
    noticeTimer.current = window.setTimeout(() => setNotice(''), 3400);
  }, []);

  const audition = useCallback(async (curves: FeatureCurves, selectedMode = mode, selectedMacros = macros, selectedSeed = seed) => {
    setRendering(true);
    try {
      const rendered = await renderFeatureOffline(curves, selectedMode, selectedMacros, selectedSeed);
      setOutput(rendered);
      await playFeatureBuffer(rendered);
      stagePulse.current = 1;
      setPlaying(true);
      if (playingTimer.current) window.clearTimeout(playingTimer.current);
      playingTimer.current = window.setTimeout(() => setPlaying(false), rendered.duration * 1000);
    } catch (error) {
      say(error instanceof Error ? error.message : 'Could not render the sound. Try again.');
    } finally {
      setRendering(false);
    }
  }, [macros, mode, say, seed]);

  const stopCapture = useCallback(async () => {
    captureIntent.current = false;
    if (timer.current) window.clearTimeout(timer.current);
    timer.current = null;
    const active = session.current;
    session.current = null;
    if (!active) return;
    setRecording(false);
    try {
      const samples = await active.stop();
      const extracted = extractFeatures(samples, active.sampleRate, 'Microphone take');
      setFeatures(extracted);
      say(extracted.speechCadence ? `Speech cadence detected · ${extracted.cadenceHz.toFixed(1)} peaks/s` : 'Voice take analyzed · resynthesizing…');
      await audition(extracted);
    } catch (error) {
      say(error instanceof Error ? error.message : 'Recording could not be analyzed.');
    }
  }, [audition, say]);

  const startCapture = useCallback(async () => {
    if (captureIntent.current || recording || rendering) return;
    captureIntent.current = true;
    setFeatures(null);
    setOutput(null);
    setRequestingMic(true);
    try {
      await requestAndroidMicrophonePermission();
      const active = await startRecording();
      if (!captureIntent.current) {
        await active.stop();
        return;
      }
      session.current = active;
      setRecording(true);
      say('Recording · tap again or release to synthesize (up to 6 seconds)');
      timer.current = window.setTimeout(() => void stopCapture(), 6000);
    } catch (error) {
      captureIntent.current = false;
      say(error instanceof Error ? error.message : 'Microphone permission was not granted.');
    } finally {
      setRequestingMic(false);
    }
  }, [recording, rendering, say, stopCapture]);

  const handleCapturePointerDown = (event: ReactPointerEvent<HTMLButtonElement>) => {
    lastPointerType.current = event.pointerType;
    if (event.pointerType !== 'mouse') return;
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    void startCapture();
  };
  const handleCapturePointerUp = (event: ReactPointerEvent<HTMLButtonElement>) => {
    lastPointerType.current = event.pointerType;
    if (event.pointerType === 'mouse') {
      event.preventDefault();
      void stopCapture();
    }
  };
  const handleCaptureClick = (event: ReactMouseEvent<HTMLButtonElement>) => {
    if (event.detail !== 0 && lastPointerType.current === 'mouse') return;
    if (recording || captureIntent.current) void stopCapture();
    else void startCapture();
  };

  const loadDemo = useCallback(async (kind: 'woosh-boom' | 'tik-pop' | 'hello') => {
    const sample = makeDemoFeatures(kind);
    setFeatures(sample);
    say(`${sample.source} · synthesizing…`);
    await audition(sample);
  }, [audition, say]);

  const chooseMode = (next: SynthMode) => {
    setMode(next);
    stagePulse.current = 0.75;
    if (features) void audition(features, next);
  };

  const updateMacro = (key: keyof SynthMacros, value: number) => {
    const next = { ...macros, [key]: value };
    setMacros(next);
    if (features) void audition(features, mode, next);
  };

  const exportCurrent = async (kind: 'wav' | 'mp3' | 'zip' | 'js') => {
    if (!features) { say('Record a voice or choose a demo before exporting.'); return; }
    try {
      if (kind === 'js') {
        const recipe = featureJsSnippet(features, mode, macros);
        if (isAndroidApp()) {
          setRendering(true);
          const path = await saveBlob(new Blob([recipe], { type: 'text/javascript' }), `mouth-to-sfx-${mode}-recipe.js`);
          say(`JavaScript recipe saved to ${path}`);
        } else if (navigator.clipboard?.writeText) {
          await navigator.clipboard.writeText(recipe);
          say('Feature-driven JavaScript copied to clipboard');
        } else {
          throw new Error('Clipboard access is unavailable. Open the app in a secure browser context and try again.');
        }
      } else if (kind === 'zip') {
        setRendering(true);
        const path = await exportFeaturePack(features, mode, macros, seed);
        say(isAndroidApp() ? `ZIP saved to ${path}` : `ZIP download started: ${path}`);
      } else {
        setRendering(true);
        const path = await exportFeatureAudio(features, mode, macros, seed, kind);
        say(isAndroidApp() ? `${kind.toUpperCase()} saved to ${path}` : `${kind.toUpperCase()} download started: ${path}`);
      }
    } catch (error) {
      say(error instanceof Error ? error.message : 'Export failed. Check browser download and clipboard permissions.');
    } finally { setRendering(false); }
  };

  useEffect(() => {
    const keyDown = (event: KeyboardEvent) => {
      if (event.code !== 'Space' || event.repeat || view !== 'studio' || (event.target instanceof HTMLElement && ['INPUT', 'TEXTAREA', 'BUTTON'].includes(event.target.tagName))) return;
      event.preventDefault();
      void startCapture();
    };
    const keyUp = (event: KeyboardEvent) => { if (event.code === 'Space' && captureIntent.current) { event.preventDefault(); void stopCapture(); } };
    window.addEventListener('keydown', keyDown);
    window.addEventListener('keyup', keyUp);
    return () => { window.removeEventListener('keydown', keyDown); window.removeEventListener('keyup', keyUp); };
  }, [startCapture, stopCapture, view]);

  useEffect(() => () => {
    if (timer.current) window.clearTimeout(timer.current);
    if (playingTimer.current) window.clearTimeout(playingTimer.current);
    if (noticeTimer.current) window.clearTimeout(noticeTimer.current);
    if (session.current) void session.current.stop();
  }, []);

  const selected = SYNTH_MODES.find((item) => item.id === mode)!;
  const meanPitch = features ? average(features.pitch.filter((value) => value > 0)) : 0;
  const meanRms = features ? average(features.rms) : 0;
  const meanZcr = features ? average(features.zcr) : 0;
  const bars = useMemo(() => waveform(output), [output]);
  const pitchPoints = useMemo(() => curvePoints(features?.pitch ?? new Float32Array(), 220, 48, true), [features]);

  return <main className={`mouth-app ${view === 'landing' ? 'landing-active' : 'studio-active'}`}>
    <div className="mouth-stage"><ThreeStage mode={BASE_MODE[mode]} pulse={stagePulse.current}/></div>
    {view === 'landing' ? <section className="mouth-landing">
      <header className="mouth-nav"><a className="mouth-brand" href="#home"><span className="brand-icon"><AudioLines size={16}/></span><span><b>MOUTH TO SFX</b><small>ZERO-AI RESYNTHESIZER</small></span></a><span className="local-chip"><i/> 100% LOCAL AUDIO</span></header>
      <div className="landing-content" id="home"><div className="hero-copy"><div className="kicker"><i/> VOICE IN · SOUND OUT</div><h1>Speak it.<br/><em>Synthesize it.</em></h1><p>Shape a sound with your voice. We extract pitch, energy and texture, then rebuild it as a clean procedural effect—without keeping or uploading your recording.</p><button className="primary-cta" onClick={() => setView('studio')}>Open Studio <ArrowRight size={16}/></button><div className="hero-proof"><span><Check size={13}/> No AI models</span><span><Check size={13}/> No audio upload</span><span><Check size={13}/> Browser-side exports</span></div></div>
        <div className="hero-orb-label"><span>ACOUSTIC CORE / 001</span><b>VOICE → MATH → SFX</b><small>RMS · YIN f₀ · ZERO-CROSSING RATE</small></div></div>
      <footer className="mouth-landing-footer"><span>MIC AUDIO IS PROCESSED IN MEMORY AND DISCARDED AFTER ANALYSIS.</span><button onClick={() => setView('studio')}>Try a demo <ArrowRight size={13}/></button></footer>
    </section> : <section className="mouth-studio">
      <header className="studio-header"><button className="home-button" onClick={() => setView('landing')}><ArrowLeft size={15}/> Home</button><div className="studio-brand"><AudioLines size={15}/> MOUTH TO SFX</div><button className={`inspect-toggle ${inspector ? 'active' : ''}`} onClick={() => setInspector((value) => !value)}><Activity size={15}/> Inspector</button></header>
      <nav className="mode-pills" aria-label="Synth modes">{SYNTH_MODES.map((item) => <button key={item.id} className={mode === item.id ? 'active' : ''} onClick={() => chooseMode(item.id)}><span>{item.label}</span><small>{item.subtitle}</small></button>)}</nav>
      <div className="studio-heading"><div><span className="kicker"><i/> {selected.label.toUpperCase()} / CURVE RESYNTHESIS</span><h1>Turn a voice into a sound.</h1><p>Hold the capture button, speak or vocalize, then release to generate.</p></div><div className="readout-pills"><Telemetry label="PITCH" value={meanPitch ? `${meanPitch.toFixed(0)} Hz` : '—'} /><Telemetry label="LEVEL" value={features ? `${(meanRms * 100).toFixed(1)}%` : '—'} /><Telemetry label="ZCR" value={features ? meanZcr.toFixed(2) : '—'} /></div></div>
      <div className={`studio-columns ${inspector ? 'with-inspector' : ''}`}>
        <section className="signal-card panel"><div className="section-label"><span><Waves size={14}/> SIGNAL STRIP</span><span>{features ? `${features.duration.toFixed(2)}s · ${features.source}` : 'WAITING FOR A VOICE'}</span></div><SignalStrip pitch={pitchPoints} waveform={bars} hasFeatures={!!features}/><div className="signal-legend"><span><i className="pitch-dot"/> Raw pitch contour</span><span><i className="wave-dot"/> Resynthesized output</span>{features?.speechCadence && <b className="cadence-tag">SPEECH CADENCE · {features.cadenceHz.toFixed(1)} Hz</b>}</div></section>
        {inspector && <aside className="inspector-card panel"><div className="section-label"><span><Activity size={14}/> DSP INSPECTOR</span><button onClick={() => setInspector(false)} aria-label="Close inspector"><X size={14}/></button></div><div className="metric-grid"><Metric name="YIN PITCH" value={meanPitch ? `${meanPitch.toFixed(1)} Hz` : '—'}/><Metric name="RMS ENERGY" value={features ? `${(meanRms * 100).toFixed(1)}%` : '—'}/><Metric name="ZERO-CROSSING" value={features ? meanZcr.toFixed(3) : '—'}/><Metric name="TRANSIENTS" value={features ? String(features.transients.length) : '—'}/></div><div className="inspector-bars">{features ? Array.from(features.rms.slice(0, 40), (value, index) => <i key={index} style={{ height: `${Math.max(2, value * 140)}%` }}/>) : <span>Capture a voice to inspect the extracted curves.</span>}</div><p>20 ms frame · 10 ms hop · 80 Hz high-pass · YIN CMNDF</p></aside>}
      </div>
      <div className="studio-bottom">
        <section className="demo-panel panel"><div className="section-label"><span><Sparkles size={14}/> MIC-FREE DEMOS</span><span>PRE-EXTRACTED CURVES</span></div><div className="demo-buttons"><button onClick={() => void loadDemo('woosh-boom')}><span>〰</span> Vwoosh-Boom</button><button onClick={() => void loadDemo('tik-pop')}><span>·</span> Tik-Pop</button><button onClick={() => void loadDemo('hello')}><span>◉</span> Hello Good Morning</button></div></section>
        <section className="control-panel panel"><div className="control-topline"><span className="section-label"><span><Settings2 size={14}/> SOUND MACROS</span></span><button className="seed-button" onClick={() => { const next = crypto.getRandomValues(new Uint32Array(1))[0]; setSeed(next); if (features) void audition(features, mode, macros, next); }}>SEED <b>{String(seed).padStart(4, '0')}</b> ↻</button></div><div className="macro-grid"><Macro label="Pitch shift" value={macros.pitchShift} min={-12} max={12} step={1} display={`${macros.pitchShift > 0 ? '+' : ''}${macros.pitchShift} st`} onChange={(value) => updateMacro('pitchShift', value)}/><Macro label="Texture / grit" value={macros.texture} min={0} max={1} step={0.01} display={`${Math.round(macros.texture * 100)}%`} onChange={(value) => updateMacro('texture', value)}/><Macro label="Energy" value={macros.energy} min={0.15} max={1} step={0.01} display={`${Math.round(macros.energy * 100)}%`} onChange={(value) => updateMacro('energy', value)}/><Macro label="Space / reverb" value={macros.space} min={0} max={1} step={0.01} display={`${Math.round(macros.space * 100)}%`} onChange={(value) => updateMacro('space', value)}/></div></section>
      </div>
      <div className="bottom-dock panel"><div className="record-help"><span className={`record-indicator ${recording ? 'on' : ''}`}/><div><b>{requestingMic ? 'MICROPHONE PERMISSION' : recording ? 'RECORDING YOUR VOICE' : rendering ? 'RESYNTHESIZING…' : features ? 'TAKE READY' : 'READY TO CAPTURE'}</b><small>{requestingMic ? 'Confirm the Android permission prompt…' : recording ? 'Tap again to make your SFX' : 'Tap on phone · hold/Space on desktop · max 6 seconds'}</small></div></div><button className={`capture-button ${recording ? 'recording' : ''}`} disabled={rendering || requestingMic} onPointerDown={handleCapturePointerDown} onPointerUp={handleCapturePointerUp} onPointerCancel={(event) => { if (event.pointerType === 'mouse') void stopCapture(); }} onClick={handleCaptureClick}><span className="capture-icon">{recording ? <Square size={15} fill="currentColor"/> : <Mic size={17}/>}</span><span>{requestingMic ? 'Allow mic access…' : recording ? 'Tap to synthesize' : 'Tap or hold to record'}</span></button><div className="play-export"><button className="play-again" disabled={!output || rendering} onClick={() => output && void playFeatureBuffer(output).then(() => { setPlaying(true); window.setTimeout(() => setPlaying(false), output.duration * 1000); })}>{playing ? <Pause size={15}/> : <Play size={15} fill="currentColor"/>}<span>{playing ? 'Playing' : 'Preview'}</span></button><div className="export-wrap"><button className="export-menu-button" disabled={!features || rendering} onClick={() => setShowExports((value) => !value)}><Download size={14}/> Export <ChevronDown size={13}/></button>{showExports && <div className="export-menu"><button onClick={() => { setShowExports(false); void exportCurrent('mp3'); }}>MP3 · 192 kbps</button><button onClick={() => { setShowExports(false); void exportCurrent('wav'); }}>WAV · 16-bit PCM</button><button onClick={() => { setShowExports(false); void exportCurrent('zip'); }}>4× Variations · ZIP</button><button onClick={() => { setShowExports(false); void exportCurrent('js'); }}><Copy size={12}/> Save JS recipe</button></div>}</div></div></div>
      <footer className="studio-footnote"><span>ZERO-AI DSP · RECORDING STAYS IN MEMORY · NOT UPLOADED</span><span>SPACE TO RECORD <i/> MODE SWITCH TO RE-SYNTHESIZE</span></footer>
    </section>}
    {notice && <div className="mouth-toast" role="status">{notice}</div>}
  </main>;
}

function average(values: Float32Array | number[]) { let sum = 0; for (const value of values) sum += value; return values.length ? sum / values.length : 0; }
function waveform(buffer: AudioBuffer | null) {
  if (!buffer) return [];
  const data = buffer.getChannelData(0);
  const size = Math.max(1, Math.floor(data.length / 60));
  return Array.from({ length: 60 }, (_, index) => {
    let peak = 0;
    for (let i = index * size; i < Math.min(data.length, (index + 1) * size); i++) peak = Math.max(peak, Math.abs(data[i]));
    return peak;
  });
}
function curvePoints(values: Float32Array, width: number, height: number, normalized: boolean) {
  if (!values.length) return '';
  const voiced = Array.from(values).filter((value) => value > 0);
  const min = normalized ? Math.min(...voiced, 80) : 0;
  const max = normalized ? Math.max(...voiced, 900) : 1;
  return Array.from(values, (value, index) => `${(index / Math.max(1, values.length - 1) * width).toFixed(1)},${(height - (normalized ? (value - min) / (max - min) : value) * (height - 4) - 2).toFixed(1)}`).join(' ');
}
function SignalStrip({ pitch, waveform, hasFeatures }: { pitch: string; waveform: number[]; hasFeatures: boolean }) {
  return <div className="signal-graphs"><div className="graph-row"><span>PITCH</span><svg viewBox="0 0 220 48" preserveAspectRatio="none"><path className="graph-grid" d="M0 12H220M0 24H220M0 36H220"/><polyline className="pitch-line" points={pitch}/></svg></div><div className="graph-row"><span>SFX</span><div className="wave-bars">{(hasFeatures ? waveform : Array.from({ length: 60 }, () => 0)).map((value, index) => <i key={index} style={{ height: `${Math.max(2, value * 100)}%` }}/>)}</div></div>{!hasFeatures && <div className="empty-signal">Your voice’s pitch trace and generated waveform will appear here.</div>}</div>;
}
function Telemetry({ label, value }: { label: string; value: string }) { return <div className="telemetry"><small>{label}</small><b>{value}</b></div>; }
function Metric({ name, value }: { name: string; value: string }) { return <div className="metric"><small>{name}</small><b>{value}</b></div>; }
function Macro({ label, value, min, max, step, display, onChange }: { label: string; value: number; min: number; max: number; step: number; display: string; onChange: (value: number) => void }) { return <label className="macro"><span><b>{label}</b><code>{display}</code></span><input type="range" min={min} max={max} step={step} value={value} onChange={(event) => onChange(Number(event.target.value))} style={{ '--fill': `${((value - min) / (max - min)) * 100}%` } as CSSProperties}/></label>; }
