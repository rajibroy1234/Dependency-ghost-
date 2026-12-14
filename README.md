# Dependency Ghost Local for Android

This repository contains the Android Gradle project recovered from its preserved pre-cleanup source commit. The supplied APK's packaged web UI is included in the Android assets directory, with a persistent in-app Back control and website-name normalization. The minified form includes an embedded fallback normalizer, and the WebView avoids stale cached UI assets.

The APK contains compiled DEX files and a minified JavaScript bundle. It does not contain the original unminified frontend source or the private signing key. The restored Java and Gradle files are source; the extracted JavaScript remains a compiled bundle. A new build can reproduce the app with the supplied APK's packaged web assets, but it cannot reproduce the original APK byte-for-byte or its signature.

## Build with GitHub Actions

Pushing to `main` or manually running **Build Dependency Ghost Local APK** builds the Gradle debug APK. The current artifact name and download instructions are listed below.

The APK is debug-signed for testing. Android may require uninstalling an existing copy before installing it if that copy was signed with a different key. Uninstalling may clear that app's local data.

## Interactive on-device inspection (v8.7)

The inspection field accepts a website name such as `Flipkart`, `Amazon`, `Google`, or `Microsoft`; a bare name is resolved to its `.com` address. Full domains such as `flipkart.in` and complete HTTP(S) URLs are also accepted. The main app screen includes a persistent **Back** control, and Android system Back moves through the app's previous screens and WebView history when available. Start an inspection from the Android app to open the target in an in-app browser. Use the address bar and Back, Forward, and Reload controls to browse; tap **Report** to return to the inspection. Android Back navigates the website history first and returns to the report when there is no further page history.

The completed local session exposes Timeline, Network, DOM, Console, and Graph views. Capture is kept in the app on this device. Network records contain HTTP method and origin only; page snapshots include bounded DOM structure and form metadata but not form values or full page text; Console capture is limited to warning/error level, source origin, and line number; console message text is not stored. Graph tap/request links are short-lived temporal associations, not proof of causation. The browser does not automatically submit forms, click consent controls, fetch policy pages in the background, or clear shared cookies. Only public HTTP(S) destinations are supported; local/private and reserved network addresses are blocked.

Pushes to `main` build the APK with GitHub Actions. Download `app-debug.apk` from the successful run's `dependency-ghost-api36-v87-debug-apk` artifact. The artifact is retained for 30 days.
