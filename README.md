# Dependency Ghost Local for Android

This repository contains the Android Gradle project recovered from its preserved pre-cleanup source commit. The supplied APK's `index.html`, JavaScript bundle, CSS, and route manifest are included byte-for-byte in the Android assets directory.

The APK contains compiled DEX files and a minified JavaScript bundle. It does not contain the original unminified frontend source or the private signing key. The restored Java and Gradle files are source; the extracted JavaScript remains a compiled bundle. A new build can reproduce the app with the supplied APK's packaged web assets, but it cannot reproduce the original APK byte-for-byte or its signature.

## Build with GitHub Actions

Pushing to `main` or manually running **Build Dependency Ghost Local APK** builds the Gradle debug APK. Download `app-debug.apk` from the successful workflow run's `dependency-ghost-local-debug-apk` artifact. The artifact is retained for 30 days.

The APK is debug-signed for testing. Android may require uninstalling an existing copy before installing it if that copy was signed with a different key. Uninstalling may clear that app's local data.
