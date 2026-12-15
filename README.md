# Ghost Lab Academy — Learn physics by doing

Ghost Lab is a browser-based physics learning platform that pairs short explanations with equations, adjustable virtual experiments, and knowledge checks. Its dark, Linear-inspired interface keeps the course map and free-play simulation in one workspace. Learning progress is saved locally on the device; no account or network service is required for the learning experience.

## Learning experience

- **7 guided chapters and 50 concepts:** mechanics, waves and sound, optics, electricity and magnetism, thermodynamics, modern physics, and astronomy/advanced physics.
- **Topic lessons:** concise, topic-specific explanations and equations, with a recommended sequence beginning with gravity, Newton’s laws, free fall, and projectile motion.
- **Interactive chapter models:** adjust experiment variables and see calculated results update live.
- **Knowledge checks:** answer a multiple-choice question and receive immediate feedback before marking a lesson complete.
- **Concept library:** search the complete 50-concept catalogue.
- **Progress tracking:** lesson completions persist in local storage and roll up by chapter.
- **Free-play sandbox:** Stable Fluids on a fixed 1/60 s timestep, dye emitter and force-stir tools, pressurized jelly, spring lattices and cloth, painted/erasable obstacles, velocity vectors, and simulation telemetry.

## Run locally

Requirements: Node.js 22+ and pnpm 11.25.0.

```sh
pnpm install --frozen-lockfile
pnpm dev
```

## Verify

```sh
pnpm test
pnpm build
```

## Android

The Capacitor wrapper is configured for Ghost Lab. Pushes to `main` run the Android debug build and upload an installable APK artifact. The current app release version is shown in `android/app/build.gradle`.
