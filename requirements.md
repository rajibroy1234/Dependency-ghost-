# Product Requirements — Canvas 2D Studio

## Core experience

Canvas 2D Studio is a local, browser-side still-life illustration editor built around a 2576×1449 Canvas 2D artwork. Use a Linear-inspired dark interface that keeps the illustration central and gives users clear access to its controls. The generated still life must be deterministic: the same seed, texture settings, and layer visibility produce the same artwork.

Provide a sign-in-style entrance to the demo, but make clear that it is a local demo gate rather than real authentication. It must not collect credentials or imply that an account is created. After entry, an overview explains the main workflow: inspect the illustration, adjust the seed and texture, toggle layers, play through the drawing steps, and export.

The editor must provide:

- Eight independently toggleable artwork layers.
- A seed control and texture controls that affect the deterministic illustration.
- Step-by-step playback of the drawing process, with playback controls and documented keyboard shortcuts.
- A single standalone HTML export containing the rendered illustration; it should work independently when opened in a browser.

## Accessibility, privacy and layout

Keep the app usable with keyboard navigation and accessible names, labels, focus indicators, and status feedback. Adapt the interface to narrow screens without making the artwork or essential controls unusable. Respect reduced-motion preferences for playback and interface transitions. Keep illustration generation and editing in the browser. No backend, authentication, account, AI service, upload, or other remote service is needed.

## Packaging and checks

Keep the app buildable for web and Capacitor Android under Node.js 22 / pnpm 11.25.0. Android builds require JDK 21, Android SDK platform 36, and Android build-tools 36.0.0. Verify tests with `pnpm test` and run `pnpm build`; synchronize the Android project with `pnpm cap:sync` and build the debug APK with `pnpm android:debug`.
