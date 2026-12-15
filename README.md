# Ghost Canvas 2D Studio

Ghost Canvas is a dark, Linear-inspired workspace for turning a photo set into an animated scene workflow. The current web build includes a local project dashboard, a multi-image capture form (up to 30 images), capture guidance, an interactive Three.js viewport with orbit controls, procedural animation presets, an inspector, a timeline preview, and GLB export for the included procedural sample object.

## Important: preview build

This repository currently provides a **front-end studio prototype**, not the complete photogrammetry service described in the roadmap. The capture form validates and previews image files in the current browser session; it does not upload photos, run camera-pose estimation, carve a visual hull, bake a photo texture, or generate a scan-derived GLB. The editor's mesh is a deterministic procedural proxy, and its animation is a live preview rather than baked animated GLB. Workspace project metadata is stored in browser `localStorage`. There is no account system, JWT authentication, shared database, or server-side storage in this build.

The existing Android/Capacitor project and legacy audio DSP modules/tests remain in the repository for compatibility, but are not part of the new studio user flow.

## Requirements

- Node.js 22 or later
- pnpm 11.25.0 (pinned in `package.json`)

## Run locally

```bash
pnpm install --frozen-lockfile
pnpm dev
```

Open the local URL printed by Vite. Add a photo set from **New capture**, then open the generated scene in the editor. Drag the viewport to orbit, use the mouse wheel to zoom, select animation presets in the inspector, and export the procedural proxy with the download icon in the viewport.

```bash
pnpm test
pnpm build
```

## Android

The checked-in Capacitor project can wrap the same front-end. After building the web app, sync the assets and build a debug APK:

```bash
pnpm install --frozen-lockfile
pnpm build
pnpm cap:sync
pnpm android:debug
```

The APK is at `android/app/build/outputs/apk/debug/app-debug.apk` and is intended for testing/sideloading, not Play Store release. See [ANDROID_DEVICE_TEST_GUIDE.md](ANDROID_DEVICE_TEST_GUIDE.md).

## Planned next vertical slices

1. FastAPI service with SQLite/PostgreSQL models, JWT access/refresh tokens, and private project ownership.
2. Secure multi-photo upload, job status/events, and a printable ArUco calibration target.
3. Classical image segmentation, calibrated camera poses and a visual-hull/space-carving mesh pipeline with explicit quality limits.
4. Persisted scene/timeline state and verified animation/texture export.

Do not treat a visual hull from silhouettes as a complete or photorealistic reconstruction; geometry and texture quality depend on calibration, object/background contrast, view coverage, and the reconstruction method.
