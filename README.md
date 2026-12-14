# SFX Studio

SFX Studio is a local-first procedural sound-effects workbench for UI/UX designers, game developers, and animators. It preserves the previous dark studio visual language while replacing the former product with three focused sound-design modes: UI/UX, Game, and Animation.

The React, TypeScript, Vite, Three.js, and Web Audio app generates sounds on the device. It provides 15 presets, seeded variation, four sound macros, an animation easing curve that shapes the audible motion envelope, instant playback, and local WAV, MP3, ZIP, and JavaScript exports. The core experience needs no backend, account, microphone permission, uploaded samples, or external audio service.

## Requirements

- Node.js 22 or later and pnpm 11.25.0 (the version is pinned in `package.json`).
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

The output is `android/app/build/outputs/apk/debug/app-debug.apk`. The app uses package ID `com.rajibroy.sfxstudio` and supports Android API 24 or newer. This debug-signed APK is for testing and sideloading, not a Play Store release. Android may require enabling installation from the file manager or browser used to open it.

Capacitor provides a shared web app with a native Android container. The repository does not currently include a built iOS IPA; compiling and signing an iOS app requires macOS with Xcode.

## Tests

```bash
pnpm test
pnpm build
```

GitHub Actions builds the static web app and Android debug APK on pushes and pull requests to `main`, then stores both as downloadable workflow artifacts for 30 days.
