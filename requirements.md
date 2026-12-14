# Product requirements — SFX Studio

## Product outcome

Transform the previous dark-precision, landing-page-led app into a browser-based procedural sound-effects generator for UI/UX, game, and animation work. Retain the recognizable visual style and smooth landing-to-Studio transition; do not keep the former Foley-only product behavior.

## Must have

1. Three primary modes: UI/UX, Game, and Animation, with preset selection and immediate preview.
2. UI/UX mode includes practical interface sounds (click, toggle, success, error, pop, swipe) and a small interactive testboard.
3. Game mode includes impact, metal, glass, laser, footstep, and coin-like sounds with easy trigger/variation controls.
4. Animation mode includes whoosh, elastic, and liquid sounds, a draggable cubic-Bezier easing curve that shapes the audible motion envelope/timing, and a playback action.
5. Sound is synthesized procedurally with Web Audio; seeded variation is deterministic for the same settings.
6. Four visible macro controls at most: Material/Tone, Energy/Force, Pitch, Duration/Decay. Include a seed control, live waveform/level, and a compact inspector.
7. Export locally as WAV and MP3, a ZIP with eight seeded variations, and copyable JavaScript for UI sounds.
8. Search presets/actions through Ctrl/Cmd+K; palette includes preset selection, random seed, and export actions.
9. Persistent Three.js stage reacts to preview audio, transitions between modes, and responds to pointer input on desktop/mobile. Audio remains usable if WebGL is unavailable.
10. Responsive desktop/mobile layout and reduced-motion support; no backend, uploads, sample files, or microphone requirement.

## Retired behavior

Remove old Foley-specific 15-action catalog, drag/drop Foley rigs, Rec Live, Foley MP3 capture, prior music/nature/microphone modes, YAMNet, old object catalog, authentication/profile gates, video/MP4 export, and old prompt-to-scene behavior. None should appear in the new UI or be required by the app.

## Packaging and delivery

- Keep the app usable as a static web build and package the production files into a downloadable ZIP suitable for static hosting.
- Provide an Android app using Capacitor 8, with the web assets bundled locally and no required backend connection. Deliver a debug-signed APK for testing and sideloading, not a Play Store release.
- Keep the source and Android wrapper buildable with Node.js 22, Java 21, and the Android SDK toolchain required by Capacitor 8. A signed iOS IPA is not part of the requested deliverables and cannot be produced on this Linux build host.

## Quality expectations

- The same pure sound recipe serves live preview and offline export.
- Prevent clicks/pops with short attack/release ramps and a compressor.
- Export filenames should use the selected preset and format; failures surface as an inline status/toast.
- Browser audio starts only after a user gesture. Export generation and data stay local.
- Verify the app builds and route manifest is served as JSON.
