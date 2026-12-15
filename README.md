# Canvas 2D Studio — Photo to Code Art

Canvas 2D Studio converts a real photo selected from a phone gallery into a code-generated image. The photo is rendered locally on the device with Canvas 2D—there is no sign-in, server upload, or cloud image service.

## Convert a photo

On Android, tap **Choose from gallery** to select a photo using the phone's image picker. In a desktop browser, the same control opens the local file picker; drag-and-drop is also supported. Common browser-readable image types are accepted, with a 40 MB file-size limit.

Choose **Pixel art**, **Stipple**, or **ASCII**, then tune cell size and color levels. Pixel and stipple styles can use dithering to create additional tonal detail. The editor keeps the original beside the generated result for comparison. **Download code art PNG** saves the converted image to the Android Downloads folder in the APK, or downloads it through the browser elsewhere. The generated PNG is capped at a 1600-pixel longest edge to keep conversion responsive on phones.

All conversion happens in the app's Canvas 2D renderer. The source photo stays on the device and is not sent to an account, backend, or image-generation service.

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
