# Ghost Canvas — Photo-to-Animated-Scene Studio

Ghost Canvas is a React/TypeScript + Three.js client backed by a FastAPI service. It supports account registration/login, JWT access and rotating refresh tokens, per-user project isolation, validated private photo uploads, ArUco calibration-board PDF download, a classical multi-view reconstruction job, authenticated GLB download/preview, and animated GLB export from the reconstructed mesh.

This is an early, CPU-bound classical reconstruction prototype—not AI photogrammetry, a production scanning service, or a full keyframe editor. Read [architecture.md](architecture.md) for the implementation boundary and [requirements.md](requirements.md) for the current product requirements.

## Implemented workflow

1. Register or sign in. The API stores Argon2 password hashes; access tokens are short-lived and refresh tokens are stored by digest and rotated on use.
2. Create a project and upload one or more raster photos (up to 30 files, 20 MiB per file). Photo upload does not require a project title, multiple views, or ArUco markers.
3. Optionally start a server reconstruction job. The current classical 3D pipeline still needs at least two views, with at least two readable board markers in each; four or more varied views are recommended. Failed reconstruction does not delete uploaded photos.
4. When the job succeeds, the client downloads the authenticated GLB, displays the reconstructed mesh in Three.js, and can export the same scan with a simple turntable/bounce animation clip.

## Current reconstruction method and limitations

The service detects a 4×4 `DICT_4X4_50` ArUco target with 40 mm markers and 10 mm gaps (190 mm outer square), estimates each camera pose with OpenCV `solvePnP`, obtains a foreground mask with GrabCut seeded by a central rectangle, carves a bounded voxel visual hull, extracts a surface with Marching Cubes, and bakes source colors into a per-triangle UV atlas. Missing markers, excessive pose error, invalid segmentation, empty/inconsistent hulls, uncovered faces, or atlas failures fail the job with a diagnostic; failure is not presented as a successful scan.

- Print the calibration PDF at **100% / actual size**. Do not fit-to-page or resize the 190 mm square.
- ArUco calibration is required only for the optional 3D reconstruction step, not for photo upload. The same rigid board must remain visible in every reconstruction view, with at least two readable markers. The initial camera intrinsics are approximated from image dimensions (square pixels, centered principal point, zero distortion); no separate lens-calibration workflow is implemented.
- Keep the object centered, within the board-sized 190 mm workspace above the board, against a plain/high-contrast background. This fixed bounding-volume assumption is not suitable for arbitrary rooms or large objects.
- GrabCut from a fixed central rectangle can select the wrong foreground. Reflective/transparent objects, thin structures, occlusions, clutter, shadows, changing backgrounds, and poor view overlap can produce a poor scan or a failure.
- Visual-hull carving cannot recover concavities that are not constrained by silhouettes. The default grid is coarse (48³ voxels; configurable within a hard 96³ cap), so fine detail is lost.
- Texture baking assigns each triangle its own small atlas tile and samples its best-facing source view. This creates UV seams and does not blend exposure across views. The server GLB is static. The browser can add a basic turntable/bounce animation clip at export; animation settings/keyframes are not persisted and there is no complete production timeline/rigging editor.
- The worker runs synchronously as a FastAPI background task. Jobs run in the API process and can be interrupted by process restarts; use a durable queue/worker and persistent database/storage for production.

## Requirements

- Node.js 22+ and pnpm 11.25.0 (pinned in `package.json`)
- Python 3.10+ (the tested sandbox uses Python 3.12)
- OpenCV contrib, NumPy, scikit-image, trimesh, Pillow and ReportLab (installed from `backend/requirements-api.txt`)

## Configure and run the API

From the repository root:

```bash
python3 -m venv backend/.venv
backend/.venv/bin/pip install -r backend/requirements-api.txt
cp .env.example .env
# Replace JWT_SECRET with a long random secret before using real accounts.
set -a; . ./.env; set +a
backend/.venv/bin/uvicorn app.main:app --app-dir backend --host 0.0.0.0 --port 8000
```

Set `JWT_SECRET` to a cryptographically random value (for example, generate one with `openssl rand -hex 32`). Never commit the populated `.env`. The default SQLite database and `STORAGE_DIR` paths are local-development defaults. A public deployment needs HTTPS, a production database, persistent/private storage, backups, request/rate limits, and an external durable worker. Configure `CORS_ORIGINS` to include only the exact web-client origins that need access.

Health check: `GET /api/health`. Interactive API docs: `/docs`.

## Run the frontend

```bash
pnpm install --frozen-lockfile
pnpm dev
```

Vite proxies `/api` to `http://127.0.0.1:8000` for local development. Set `VITE_API_BASE_URL` to the API **origin** (for example `https://api.example.com`, without `/api`) for a built web client or Android app:

```bash
VITE_API_BASE_URL=https://api.example.com pnpm build
```

A native Android WebView cannot reach the development API via a relative `/api` path. If `VITE_API_BASE_URL` is absent, authentication will report that the Android API URL must be configured. The API host must be reachable by the device and use HTTPS outside local testing. Set that variable as a GitHub Actions repository variable named `VITE_API_BASE_URL` before producing a connected Android build.

## Tests and build

```bash
pnpm test
pnpm build
JWT_SECRET='test-only-secret-with-enough-entropy' PYTHONPATH=backend backend/.venv/bin/pytest -q backend/tests
```

The Python suite exercises authentication, refresh rotation, user isolation, upload validation/storage, ArUco PDF/pose behavior, segmentation, bounded visual-hull and surface extraction, color projection, UV atlas generation, and GLB export. It uses synthetic images; it does not certify real-world reconstruction quality.

## Android / Capacitor

The repository's GitHub Actions workflow builds the web client and a Capacitor **debug APK** on pushes to `main`, pull requests, or manual dispatch. The artifact is intended for testing/sideloading, not Play Store release. Before a connected APK build, define the Actions variable `VITE_API_BASE_URL` as the reachable HTTPS API origin; the value is embedded at build time. Android packaging requires the Android SDK and Java 21, provisioned by the workflow.

For an already-configured local Android project:

```bash
pnpm install --frozen-lockfile
VITE_API_BASE_URL=https://api.example.com pnpm build
pnpm cap:sync
pnpm android:debug
```

The APK output is `android/app/build/outputs/apk/debug/app-debug.apk`. See [ANDROID_DEVICE_TEST_GUIDE.md](ANDROID_DEVICE_TEST_GUIDE.md).
