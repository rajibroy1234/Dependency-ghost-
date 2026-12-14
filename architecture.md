# SFX Studio — Architecture & Design

## Product and approved direction

A browser-only procedural SFX workbench for UI/UX designers, game developers, and animators. Preserve the previous Dependency Ghost landing-page mood—deep graphite surfaces, restrained indigo, glass-like overlays, the floating sonic object, and a smooth fly-in to Studio—while replacing its prior Foley-only workflow with three focused modes.

## Design system

- **Movement:** Dark precision instrument UI with the cinematic, editorial landing-page character of the previous app.
- **Principles:** (1) Quiet surfaces and thin hairlines; (2) one clear active control at a time; (3) show sound through motion and waveform, not decorative charts; (4) keep synthesis and export local to the browser.
- **Palette:** `#08090A` canvas, `rgba(18,19,22,.76)` glass panel, `rgba(255,255,255,.085)` hairline, `#F2F2F4` primary type, `#858791` metadata, `#7B83E6` focused indigo. Mode accents may shift gently toward blue, teal, and violet, never into a rainbow.
- **Layout:** Landing is a scrollable editorial page with a left-aligned hero and right-side floating acoustic object. Studio is a responsive full-screen instrument: compact top navigation, preset rail, central interactive test/curve stage, and a small parameter/export inspector. Mobile stacks the rail and controls without hiding the primary preview or Play action.
- **Signature elements:** Elliptical orbital rings around a translucent sound object; tabular mono telemetry; translucent, hairline-bordered glass panels.
- **Interaction/motion:** Controls have immediate audio/visual response. Landing-to-Studio uses a brief blur/scale fade and camera dolly; mode changes use a short cross-fade and restrained color shift. Honor reduced motion.
- **Typography:** Manrope/Inter-style sans for interface and headings, DM Mono for seeds, frequency, duration, and status.
- **Brand:** “Sound, made visible.” A tactile, precise tool for sound designers. Personality: restrained, curious, responsive.
- **Voice examples:** “Shape a sound. Keep the take.” / “Preview is instant. Export stays on your device.”
- **Mark:** A compact audio-line glyph inside a rounded, indigo hairline tile.
- **Signature color:** Soft periwinkle indigo `#7B83E6`.

## Architecture

- React + TypeScript + Vite, all synthesis and file rendering on-device.
- One shared `AudioContext` bus (analyser → master gain → speakers), resumed on the first user gesture; offline exports use a compressor before rendering.
- `src/audio.ts` builds sounds against `BaseAudioContext`; live preview and `OfflineAudioContext` exports share the same preset, four macro, easing-curve, and seeded-PRNG recipe.
- `src/exporters.ts` creates PCM 16-bit WAV, MP3 via the tested self-contained browser bundle at `public/lame.min.js`, an 8-seed JSZip variation pack, and a copyable JavaScript snippet for UI sounds.
- React state owns view, mode, active preset, macro values, seed, and overlays. Three.js uses a persistent canvas and reads mutable refs in its animation loop.
- `src/visuals/ThreeStage.tsx` creates and disposes one Three.js stage; analyser levels animate the central object and orbit particles. It is decorative and interactive but never blocks audio export when WebGL is unavailable.
- `public/manus-routes.json` declares the single `/` route before preview startup.

## Capacitor packaging

- Capacitor 8.7.1 core, Android runtime, and CLI wrap the same React/Vite app; `capacitor.config.ts` points `webDir` to the production `dist/` output and uses application ID `com.rajibroy.sfxstudio`.
- `pnpm cap:sync` copies the built web app into the committed `android/` project. Audio synthesis and exports remain on-device; the Android app does not need an API server.
- The Android wrapper uses the Capacitor 8 toolchain, with Android API 24 minimum, API 36 compile/target SDK, Gradle 8.14.3, and Java 21. The requested deliverables are the web build ZIP and a debug-signed APK; publishing an iOS binary requires macOS and Xcode and is outside this build environment.

## Dependencies

React, React DOM, TypeScript, Vite, Three.js, lucide-react and JSZip, plus the local LAME encoder browser bundle. No backend, database, sample library, microphone permission, or external audio service is required.
