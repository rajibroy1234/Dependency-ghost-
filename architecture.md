# Ghost Canvas 2D Studio — Architecture

## Product direction

A dark, precise photo-to-animated-scene workspace. The primary user journey is workspace → capture photos → inspect a scene → preview procedural motion → export. The application shell uses a graphite canvas, indigo accents, hairline borders, restrained motion, and responsive layouts.

## Current front-end

- **Runtime:** React 18, TypeScript, Vite, Three.js and lucide-react. The Android wrapper remains Capacitor 8.
- **App surface:** `src/App.tsx` owns workspace navigation, local project metadata, multi-file capture state, progress feedback, command palette, scene inspector controls and timeline presentation.
- **3D viewport:** `src/ThreeStage.tsx` creates a low-poly procedural sample object, studio lights, floor/grid and OrbitControls. Elastic bounce, squash, orbit and turntable presets are deterministic client-side previews. The GLB download exports a static procedural proxy—not the uploaded object, reconstructed geometry, or an animated GLB.
- **Styling:** `src/style.css` contains the Linear-inspired token layer, layout, responsive breakpoints, transitions and reduced-motion fallback.
- **Persistence:** project titles, image counts, and status are written to browser `localStorage`. Uploaded files are object URLs held in memory and revoked when the component state changes/unmounts; source image bytes are not sent to a service.

## Current limitations and security boundary

There is no backend in this build. Login, JWT, account isolation, cloud synchronization, persistent file storage, reconstruction jobs, WebSocket/SSE progress, ArUco pose estimation, silhouette carving, texture baking, and server-side GLB creation are not implemented. The capture progress meter is a local prototype interaction, not a reconstruction job. The user interface labels these boundaries rather than implying otherwise.

## Roadmap for real reconstruction

1. Add a FastAPI service and database models for users, projects, and animation settings; use a maintained password hashing library and signed access/refresh tokens. Keep secrets outside the repository, enforce ownership at every API boundary, and prefer HTTP-only refresh cookies with CSRF protections.
2. Add upload validation, file-size/count limits, private storage, cleanup policy, and job state/events. Generate a printable calibrated ArUco board.
3. Implement and test camera calibration/pose estimation, segmentation, multi-view visual-hull carving, surface extraction/smoothing, and texture projection as separately observable pipeline steps. Surface ambiguous calibration or segmentation as errors, not successful scans.
4. Persist animation parameters and timeline keyframes, then verify animation-capable export. Static GLB export must not be described as a baked animation.

## Quality checks

Run `pnpm test` and `pnpm build`. Legacy DSP tests remain because the audio product modules are retained for compatibility; they do not verify the Ghost Canvas workflow. Add browser interaction and reconstruction-service tests as those systems are implemented.
