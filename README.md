# Dependency Ghost — Audio/Visual Studio

Dependency Ghost is a React, TypeScript, Vite, Three.js, Web Audio, TensorFlow.js Lite, FFmpeg.wasm, Capacitor, and FastAPI project. Its Linear-inspired dark studio provides three local modes: seeded procedural music, synthesized nature/Foley soundscapes, and live microphone classification with YAMNet. Sound drives a WebGL scene, and the data-driven sound catalog contains 100 objects with five tailored actions each (500 object/action combinations), category and text search, random selection, and optional prompt matching.

The phone-local email/password profile gate is retained. The profile and salted password hash remain in that app/browser's local storage; this is not a hosted account. Audio generation, microphone inference, visual rendering, and MP4 encoding run in the client. Export uses bundled FFmpeg.wasm and does not upload the recording. Microphone inference uses the locally bundled YAMNet TFLite model and class map after the web app has loaded.

## Project layout

- `frontend/` — React/Vite studio, local model/runtime assets, and Capacitor Android project.
- `backend/` — FastAPI health/session API, SQLAlchemy persistence, and tests.
- `render.yaml` — Render Blueprint for a free API service, static site, and PostgreSQL resource.
- `.github/workflows/android-apk.yml` — frontend/backend checks and downloadable Android debug APK.
- `app/` and `agent/` — earlier inspection-app source retained in the repository; the new studio does not require the old Browser Agent.

## Web and backend development

Use Node.js 24 or later. From the repository root:

```bash
cd frontend
npm ci
npm run dev
```

For a production build:

```bash
cd frontend
npm ci
npm run build
```

To run the API locally in another terminal:

```bash
cd backend
python -m venv .venv
source .venv/bin/activate
pip install -r requirements-dev.txt
uvicorn app:app --reload --host 0.0.0.0 --port 8000
```

The audio/visual studio works without the API. API health and session routes remain available for existing integrations; `VITE_API_URL` is set at build time by Render.

## Android APK

The Capacitor project is initialized under `frontend/android/`:

```bash
cd frontend
npm ci
npm run build
npm run cap:sync
cd android
./gradlew testDebugUnitTest assembleDebug
```

The debug APK is written to `frontend/android/app/build/outputs/apk/debug/app-debug.apk`. The package is `com.dependencyghost.app`, version 8.8 / versionCode 20261222, supports Android API 26+, and declares microphone permission. Debug APKs are test builds, not Play Store release packages.

GitHub Actions runs the web build and backend tests, builds the Android debug APK, and uploads the web dist and APK as artifacts retained for 30 days. Push to `main` or run **Build Dependency Ghost Web and Android APK** manually in GitHub Actions. A newer APK can update an installed app only when it has the same package ID and signing key; if a debug install is signed differently, Android requires uninstalling the old app first.

## Free Render deployment

`render.yaml` provisions a free FastAPI web service, free static site, and free Render Postgres database. The API database connection is wired using the Blueprint's generated database connection string; Render generates the agent/workspace tokens. Apply the Blueprint from the Render Dashboard after linking this GitHub repository. See [DEPLOYMENT.md](DEPLOYMENT.md) for checks and limitations.

Render's free API service sleeps after 15 minutes without inbound traffic and may take about a minute to wake. The free Postgres database is limited to 1 GB and expires after 30 days; after expiry there is a 14-day grace period to upgrade before Render deletes it. It has no backups. This is suitable only for a temporary demo, not durable production data. Static sites are free but count toward included bandwidth and build minutes.
