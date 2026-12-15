# Product Requirements — Mouth to SFX

## Core experience

Mouth to SFX is a local-first voice-to-sound-effects resynthesizer. The user records one short vocal gesture (1–6 seconds), releases, and hears a procedural SFX derived from its numerical features. Capture is mono browser PCM, with echo cancellation, noise suppression and automatic gain control disabled where supported, an 80 Hz high-pass filter and quiet-edge trimming. No live microphone monitoring is enabled by default.

The pure TypeScript analysis layer processes 20 ms frames at 10 ms hops and extracts RMS energy, YIN pitch (80–900 Hz), zero-crossing rate, transient times and speech cadence. The source recording is discarded after analysis; only feature curves remain in app state. The five mode pills are Sci-Fi, Droid/NPC, UI Pop, Metal/Impact and Whoosh. Switching modes resynthesizes the same take without requiring another recording.

The feature-driven resynthesizer uses native Web Audio nodes and automation curves. RMS drives amplitude, YIN pitch drives tonal synthesis, ZCR drives filtered noise, and transients trigger impact accents. It applies a compressor and gain ramps to avoid clipping and clicks. The studio presents a persistent Three.js acoustic core, raw voice pitch contour, generated SFX waveform, an optional DSP inspector, and exactly four macros: Pitch Shift, Texture/Grit, Energy and Space/Reverb.

Three pre-extracted demos (“Vwoosh-Boom”, “Tik-Pop”, “Hello Good Morning”) work without a microphone and exercise the same synthesis and export pipeline. Users may export 16-bit WAV, 192 kbps MP3, a ZIP containing four deterministic variations, and a compact standalone JavaScript recipe. Export only synthesized output and numeric features; never raw microphone samples. Keep the dark precision visual system, responsive mobile layout and reduced-motion support. No backend, authentication, AI inference, account, upload or external audio service is needed.

## Privacy, permissions and failure handling

Explain that capture stays in memory and is not uploaded. Request the microphone only after the explicit record gesture. Surface denied permission, unsupported media devices, insecure-context, empty/very quiet capture and rendering/export failures in an accessible status message. Stop input tracks immediately at release or the six-second cap. Do not play raw microphone audio to speakers. Browser mic access requires HTTPS or localhost; Android may also require the user to grant microphone permission.

## Packaging and checks

Keep the app buildable for web and Capacitor Android under Node.js 22 / pnpm 11.25.0. Verify DSP tests with `pnpm test` and run `pnpm build`.
