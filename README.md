# Ghost Canvas — Photo-to-Hand-Drawn Asset Studio

Ghost Canvas turns a photo into hand-drawn vector paths and ready-to-use assets. The React/TypeScript client processes images locally with HTML Canvas 2D and classical JavaScript algorithms; image processing does not call an external AI service.

## What the studio does

- Upload a raster image or try one of the included cup, doodle, and geometric-object samples. Images are resized to a maximum dimension of 600 pixels before processing.
- Inspect Original, Cel Colors, XDoG Ink, Filled Paths, and Final Art pipeline stages.
- Use edge-preserving bilateral denoising before XDoG ink extraction. A five-color RGB palette creates flat cel-shading, composited under crisp dark ink lines.
- Marching Squares traces closed boundaries from the ink mask; Ramer–Douglas–Peucker then simplifies the contours before filled SVG and game-collider export.
- Tune ink sensitivity and vector detail with debounced previews. Toggle a subtle procedural paper texture and review ink-pixel / vector-point statistics.
- Export filled SVG, copy draw-on CSS, download a four-frame line-boil sprite sheet, export a normalized convex-polygon hitbox as JSON, and record a stroke-by-stroke WebM animation.
- Preview the sprite animation at 8 FPS with a dashed collider overlay.

The front end retains the existing account login and registration flow. Authentication still requires the configured FastAPI API server. Once signed in, image processing and asset exports run in the browser on the current device.

## Requirements

- Node.js 22+ and pnpm 11.25.0 (pinned in `package.json`)
- Python 3.10+ only when running the existing authentication API

## Run the authentication API

```bash
python3 -m venv backend/.venv
backend/.venv/bin/pip install -r backend/requirements-api.txt
cp .env.example .env
# Set JWT_SECRET to a long random value before using real accounts.
set -a; . ./.env; set +a
backend/.venv/bin/uvicorn app.main:app --app-dir backend --host 0.0.0.0 --port 8000
```

## Run the frontend

```bash
pnpm install --frozen-lockfile
pnpm dev
```

For a hosted frontend or Android build, set `VITE_API_BASE_URL` to the authentication API origin (for example `https://api.example.com`, without `/api`). A native Android WebView cannot reach the API through a relative `/api` path. See [ANDROID_DEVICE_TEST_GUIDE.md](ANDROID_DEVICE_TEST_GUIDE.md) for device testing.

## Tests and build

```bash
pnpm test
pnpm build
```

The Node test suite covers the sketch image pipeline and exports as well as the repository's existing utility tests.
