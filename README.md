# Canvas 2D Studio

Canvas 2D Studio is a local, browser-side still-life illustration editor. It presents a deterministic 2576×1449 canvas in a Linear-inspired dark interface, with a sign-in-style local demo gate (not real authentication). No account, backend, upload, or network service is required for the editor.

## The studio

After entering the local demo, the overview guides you through the workspace: inspect the still life, tune its seed and texture, toggle the eight artwork layers, play through the numbered drawing steps, and export the result. The artwork is generated deterministically from its controls, so the same settings reproduce the same illustration. Step playback can be controlled with the on-screen controls and keyboard shortcuts. Export creates one standalone HTML file that opens the finished illustration in a browser.

The interface adapts to smaller screens, supports keyboard access and reduced-motion preferences, and keeps the artwork and controls in the browser.

## Requirements

- Node.js 22 or later and pnpm 11.25.0 (the version is pinned in `package.json`).
- For Android builds: JDK 21, Android SDK platform 36, and Android build-tools 36.0.0.

## Web development

Install dependencies and start the local development server:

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

The output is `android/app/build/outputs/apk/debug/app-debug.apk`. It is a debug-signed APK for testing and sideloading, not a Play Store release.

## Tests

```bash
pnpm test
pnpm build
```

GitHub Actions builds the static web app and Android debug APK on pushes and pull requests to `main`, then stores both as downloadable workflow artifacts for 30 days.
