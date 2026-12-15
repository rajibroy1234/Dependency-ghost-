# Mouth to SFX — Architecture

## Product direction

A browser-only, zero-AI voice-to-SFX resynthesizer. It reuses the prior app's dark precision visual language—obsidian canvas, soft indigo light, translucent panels, and a persistent acoustic core—while replacing preset sound design with record-once, switch-modes, and synthesize-from-curves workflow.

## Design system

- **Canvas/surfaces:** `#08090A`, soft central indigo ambient light, translucent glass panels, thin white hairlines.
- **Typography:** clean sans-serif for controls and headings; monospace for pitch, level, ZCR, duration and seed readouts.
- **Studio:** five target modes (Sci-Fi, Droid/NPC, UI Pop, Metal/Impact, Whoosh); central dual signal strip; optional DSP inspector; four macros (Pitch Shift, Texture/Grit, Energy, Space/Reverb); hold-to-record dock and local export menu.
- **Access and privacy:** the mic button and Space key begin capture; release stops it, with an upper limit of six seconds. Capture is mono and in-memory. The user gets no raw-mic monitor by default, preventing feedback. Recording data is discarded after feature extraction; only numeric curves are retained in app state.
- **Motion:** the Three.js canvas remains mounted across landing and studio views. Reduced-motion preferences are respected by CSS.

## Audio architecture

- `src/dsp/micRecorder.ts` requests microphone access with echo cancellation, noise suppression and auto gain disabled; applies an 80 Hz high-pass filter; records mono PCM; trims quiet leading/trailing samples; and closes its capture context.
- `src/dsp/featureExtractor.ts` is pure TypeScript. It analyzes 20 ms frames at 10 ms hops to produce RMS energy, YIN CMNDF pitch estimates (80–900 Hz), zero-crossing rate, transient timestamps and a simple speech-cadence estimate. Pitch tracks are median-smoothed.
- `src/dsp/resynthesizer.ts` maps those curves to a tonal oscillator, a ZCR-driven filtered-noise layer, transient accents, filter automation, mild waveshaping, compressor and adjustable delay/reverb. The same `renderFromCurves` recipe serves OfflineAudioContext preview and export rendering.
- `src/dsp/featureExporters.ts` renders PCM16 WAV, browser-side MP3 using the checked-in LAME bundle, four deterministic WAV variants in a JSZip archive, and a compact JavaScript recipe containing extracted features—not raw microphone audio.
- Mic-free, pre-extracted demo curves are generated in `featureExtractor.ts`, and use the exact same resynthesis/export pipeline.
- The pre-existing preset engine remains in `src/audio.ts` for compatibility and tests, but is not the Mouth-to-SFX product flow.

## Runtime and packaging

React + TypeScript + Vite provide the app shell; Three.js provides one persistent visual stage; native Web Audio performs capture, processing, playback and offline rendering. Capacitor 8 wraps the same locally bundled web app for Android. No server, account, AI inference or audio upload is required. Browser microphone use requires HTTPS (or localhost) and permission.

## Quality checks

Run `pnpm test` and `pnpm build`. Keep audio capture limited to six seconds, ensure permissions and quiet-take errors are surfaced, avoid abrupt gain changes, and verify WAV/MP3/ZIP/JS export from both mic and demo features.
