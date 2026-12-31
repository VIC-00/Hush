# Hush Native

An independent Android comparison build. Install alongside Hush using the separate package `app.hush.nativeplayer`. The UI is Kotlin and Android views. No WebView, JavaScript runtime or React Native is packaged. Gradle copies the two shared Kotlin files PlaybackService and QueueRecovery from the existing project at build time. App storage, permissions, playlists and playback sessions are independent.

## Offline build

Use the Android 36 SDK, Gradle wrapper, a locally installed JDK 17 toolchain and the project's cached dependencies.

```sh
cd native
./gradlew --offline assembleRelease
```

The APK is in `build/outputs/apk/release/HushNative-release.apk`. This comparison release uses the local debug signing key for device testing. Do not distribute it as a production release.

## Comparison scope

Print is the visual reference. Home, the Library list, basic playlists, local search, mini-player, queue, favourites, playback, speed, seeking, album-based colours, and queue recovery run on device. Original and Hybrid styling, Almanac, audio settings and playlist tools are partial. Lyrics accept pasted text. This build does not include the WebView app's stored downloads, online searches, complete studio, synced lyrics, complete settings, all layouts or all onboarding states. Tracks and artwork come from MediaStore. A fresh installation has its own listening counts and queue.

The launch log tag HushNativeTiming reports process start to the second frame callback after the selected artwork becomes available. It is different from Android's activity start time. Test with the same song and same appearance in both apps.
