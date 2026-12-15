# Mouth to SFX

Mouth to SFX is a local-first voice-to-sound-effects resynthesizer. Record a short vocal gesture, extract RMS energy, YIN pitch, zero-crossing rate and transient curves in the browser, then use those curves to synthesize a new procedural effect. The original microphone recording is processed in memory, never uploaded, and discarded after feature extraction.

The React, TypeScript, Vite, Three.js and Web Audio application includes five target modes (Sci-Fi, Droid/NPC, UI Pop, Metal/Impact and Whoosh), pitch/texture/energy/space controls, instant mode switching, pitch and output signal strips, DSP metrics, three mic-free demo curves, and client-side WAV, MP3, four-variation ZIP and JavaScript recipe exports. Microphone capture is optional; demo curves exercise the same synthesis and export path.

## Requirements

- Node.js 22 or later and pnpm 11.25.0 (the version is pinned in `package.json`).
- Microphone access requires a secure browser context (HTTPS or localhost) and user permission.
- For Android builds: JDK 21, Android SDK platform 36, and Android build-tools 36.0.0.

## Web development

```bash
pnpm install --frozen-lockfile
pnpm dev
```

Create a production web build with:

```bash
pnpm build
```

The static files are written to `dist/`. They can be hosted on any static web host or served locally over HTTP; do not open `index.html` directly from a `file://` URL.

## Android with Capacitor

The Android project is checked in under `android/`. To regenerate its bundled web assets after source changes:

```bash
pnpm install --frozen-lockfile
pnpm build
pnpm cap:sync
```

To build a debug APK locally:

```bash
pnpm android:debug
```

The output is `android/app/build/outputs/apk/debug/app-debug.apk`. It is a debug-signed APK for testing and sideloading, not a Play Store release. Microphone permission may need to be granted in Android settings.

## Tests

```bash
pnpm test
pnpm build
```

GitHub Actions builds the static web app and Android debug APK on pushes and pull requests to `main`, then stores both as downloadable workflow artifacts for 30 days.
