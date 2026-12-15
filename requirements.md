# Product Requirements — Ghost Canvas Photo-to-Animated-Scene Studio

## Product goal

A responsive dark workspace for storing photo sets, running transparent classical reconstruction, inspecting the resulting mesh, and exporting a simple animated GLB. The interface must distinguish actual scan output from a proxy and report pipeline failures instead of implying successful reconstruction.

## Implemented client behavior

- Account register/login, access-token refresh, logout, and server-backed project listing.
- Authenticated project creation and multi-file upload with browser validation for JPG/PNG/WEBP, up to 30 files and 20 MiB per file.
- Authenticated ArUco-board PDF download and concise capture instructions.
- Reconstruction job creation, status/progress polling, and surfaced backend diagnostics.
- Authenticated GLB download and Three.js scan preview; procedural sample is labeled as fallback only.
- Animated GLB export for the loaded scan using a simple turntable/bounce animation clip.
- Native Android runtime requires `VITE_API_BASE_URL` to target a reachable API origin; a missing value is shown as a configuration error.

## Implemented API and classical processing

- FastAPI routes for health, auth, private projects, image upload, job state, result download, and calibration PDF.
- SQLAlchemy models with user ownership; Argon2 password hashing; signed access tokens and digest-stored refresh-token rotation.
- Upload count/size/type/signature/decode checks, randomized storage names, restrictive file permissions, and owner checks on project, job, and result access.
- ArUco board detection and PnP camera-pose estimation; central-rectangle GrabCut; bounded multi-view visual hull; Marching Cubes surface; per-triangle UV atlas baking; static textured server GLB.
- Synthetic tests for security/API boundaries and pipeline behavior; no real-world quality guarantee is inferred from synthetic tests.

## Explicit limitations (not implemented)

- This is **not** learned or AI-based photogrammetry and does not guarantee a watertight or photorealistic reconstruction.
- It does not perform a separate camera calibration session; initial intrinsics are approximate. Every view must show the same known board with at least two detectable markers.
- The worker assumes a 190 mm square board workspace and object centered above it within a 190 mm cube. The current segmentation rectangle may fail on difficult scenes. Strong concavities, occlusion, transparent/reflective surfaces, clutter, and insufficient views are unsupported or low quality.
- The simple atlas creates seams and does not blend view exposure. No persisted animation/timeline/keyframe data, skeletal rig, animation editing UI, background task queue, durable job recovery, WebSocket/SSE, billing, or multi-user admin UI is implemented.
- Authentication tokens currently live in browser localStorage; production security requires further hardening.

## Operational and packaging requirements

- Keep JWT secrets out of source control. Provide a secret-free `.env.example`; default local SQLite/private storage must remain ignored.
- Require exact CORS origins for hosted deployments and use HTTPS for internet-facing APIs.
- Android debug APKs need the API origin embedded at build time through `VITE_API_BASE_URL`; debug APKs are for testing/sideloading, not Play Store publication.
- Run `pnpm test`, `pnpm build`, and the Python test command in `README.md` before each release candidate.
