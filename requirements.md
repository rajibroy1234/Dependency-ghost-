# Product Requirements — Ghost Canvas 2D Studio

## Product goal

Provide a calm, responsive, Linear-inspired desktop/mobile studio for organizing photo-to-scene projects and previewing procedural 3D animation. The first experience should clearly distinguish actual functionality from planned server-side reconstruction.

## Implemented front-end behavior

- Workspace dashboard with local project list, project cards, status and a command palette (Ctrl/Cmd+K).
- New capture form accepts image files, supports drag/drop and browse, validates image MIME types and caps a project at 30 photos. Files are displayed as in-memory thumbnails and removed when the component leaves its capture state.
- Current capture action creates local project metadata and opens an editor preview. The progress display is prototype-only; it does not represent server processing.
- Editor shows a Three.js proxy mesh with orbit controls, object/scene tree, transform fields, animation preset controls, duration slider, timeline/keyframe presentation, and static procedural-proxy GLB download.
- Responsive sidebar/layout and reduced-motion CSS support.
- Project metadata persists in browser `localStorage`; there is no user account or remote storage.

## Explicitly not implemented

The current app does not contain backend/API integration, JWT login, bcrypt/password storage, SQLite/PostgreSQL persistence, photo upload to a server, ArUco board PDF, camera calibration/pose estimation, segmentation, Octree/voxel space carving, Marching Cubes reconstruction, photo-texture baking, WebSocket/SSE reconstruction jobs, saved animation records, or scan-derived/animated GLB export. Do not claim the procedural proxy is a result reconstructed from uploaded photos.

## Planned technical direction

FastAPI + a maintained JWT/password-hashing stack and database; private project/photo storage; validated upload/job lifecycle; classical OpenCV/NumPy/scikit-image/trimesh processing; calibrated multi-view space carving and surface extraction; Three.js editor with persisted animation tracks; tested GLB export. Reconstruction quality and supportable claims must be evaluated with real calibrated multi-view captures.

## Packaging and checks

Keep the application buildable for web and Capacitor Android with Node.js 22 / pnpm 11.25.0. Run `pnpm test` and `pnpm build`. Existing audio/DSP tests cover retained legacy modules, not the new studio; create targeted capture, editor, export, API, and reconstruction tests as those features mature.
