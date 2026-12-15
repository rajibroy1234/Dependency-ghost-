# Ghost Canvas — Architecture

## Product flow

`Auth → Workspace → Capture/upload → Reconstruction job → Authenticated GLB preview/download → Animated GLB export`.

The frontend uses React 18, TypeScript, Vite, Three.js and Capacitor 8. The backend is a FastAPI application under `backend/app`, with SQLAlchemy persistence, Argon2 password hashes, JWT access and rotating refresh tokens, private project-scoped image storage, and a synchronous CPU-bound classical reconstruction runner.

## Frontend

- `src/App.tsx` owns register/login, refresh-backed API usage, server project list, file selection/validation, upload, progress polling, error display, authenticated calibration-board download, authenticated result loading, and project result view.
- `src/lib/api.ts` attaches bearer tokens, rotates refresh tokens after 401 responses, handles binary downloads, and reads `VITE_API_BASE_URL`. Vite proxies `/api` to localhost for development. Native Capacitor clients reject requests without a configured API origin rather than targeting the local WebView.
- `src/ThreeStage.tsx` previews downloaded GLB geometry using `GLTFLoader` and can export that scan with a simple four-second turntable/bounce animation clip using `GLTFExporter`. A procedural proxy is only a fallback when no scan is loaded. Animation presets/keyframes are not saved on the server.
- `src/style.css` contains the dark responsive workspace and capture/result layouts.

## Backend API and storage

- `backend/app/main.py` registers authentication, project, and calibration routes under `/api`; creates ORM tables at startup; configures CORS from `CORS_ORIGINS`; and exposes `/api/health`.
- `backend/app/auth` hashes passwords with Argon2, signs typed JWTs, stores only refresh-token digests, rotates refresh tokens, and exposes the current-user dependency.
- `backend/app/db` defines users, projects, photos, jobs, and refresh-token records. SQLite is the development default; `DATABASE_URL` selects the database.
- `backend/app/routes/projects.py` enforces owner-scoped list/read/upload/job/result access, decodes image content independently of MIME labels (normalizing formats as needed), limits each upload request to 30 photos and each file to 20 MiB, writes randomized filenames with private permissions, and accepts a 3D job from one or more uploaded photos.
- `backend/app/routes/pipeline.py` generates an authenticated, temporary ArUco-board PDF and deletes it after response delivery.
- `STORAGE_DIR` contains source photos and output GLBs. Keep it private and persistent in a hosted deployment; never mount it as an unrestricted static directory.

## Classical reconstruction pipeline

`backend/app/pipeline/reconstruction.py` contains separately testable primitives:

1. Generate a printable 4×4 `DICT_4X4_50` ArUco board (40 mm markers, 10 mm gaps; 190 mm outer square).
2. Attempt to detect at least two unique IDs from 0–15 per image, build board/image correspondences, and estimate pose with OpenCV `solvePnP`.
3. Obtain a silhouette using either supplied-background difference or GrabCut seeded by a rectangle. The current runner uses a fixed central rectangle and reports a failure when resulting coverage is implausible.
4. Intersect paired calibrated silhouette masks in a bounded voxel grid (default 48³, hard cap 96³).
5. Extract a triangular surface with scikit-image Marching Cubes, apply limited smoothing, project source colors, bake a per-triangle UV atlas, and export a static textured GLB with trimesh.

The atlas gives every triangle its own small tile and selects the best-facing in-frame source view. It creates visible seams and does not blend colors across views. The runner's coordinate frame assumes the 190 mm board is the object workspace, with the object centered above it and inside a 190 mm vertical range. Camera intrinsics are approximated from image size unless explicit intrinsics are supplied to the primitive. If calibrated reconstruction fails, the runner exports shallow colored relief panels using every uploaded photo and stores a warning; this fallback is a view-based 2.5D artifact, not accurate object geometry. The foreground rectangle is a baseline heuristic, not learned segmentation. A visual hull cannot reconstruct unconstrained concavities.

## Operational limits

The job runner executes synchronously through FastAPI `BackgroundTasks` in the API process. It is suitable for a small prototype, not long-running or concurrent production workloads; process restart can interrupt work, and there is no durable queue, cancellation, progress stream, or automatic stale-job recovery. Use a proper worker queue and persistent production database for deployment. The sample auth client stores bearer/refresh tokens in localStorage; production hardening should consider a secure cookie session, CSP/XSS protections, account throttling, and rate limits. Configure TLS, exact CORS origins, secret rotation, storage/database backups, retention/deletion, and upload abuse controls before exposing an instance publicly.

## Validation

- `pnpm test` and `pnpm build` validate the web package.
- `JWT_SECRET='test-only-secret-with-enough-entropy' PYTHONPATH=backend backend/.venv/bin/pytest -q backend/tests` validates API/auth/storage and synthetic pipeline behavior.
- Synthetic tests do not establish real capture quality; test with multiple supported camera/board/object scenarios before making accuracy claims.
