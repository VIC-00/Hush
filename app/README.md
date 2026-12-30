# Hush for Android

Phase 1 is an Expo / React Native app with an Android MediaStore scanner and a Kotlin Media3 playback service. The app starts at music access and opens a searchable library. The design reference and later milestones live in [HUSH-SPEC.md](../HUSH-SPEC.md).

## Build

Run from this directory with Node 22 or 24, JDK 21, and an Android SDK containing platform 36, build tools 36.0.0, NDK 28.2.13676358 and CMake 3.22.1. Set ANDROID_HOME to the SDK and JAVA_HOME to the JDK. Keep the sibling source/android/hush-library directory in place. Expo autolinking and Metro use it directly.

```sh
npm ci
npm run typecheck
npm run prebuild
npm run android
```

The development command uses a connected Android device or emulator and Metro. Expo Go lacks the local module. To build a self-contained ARM64 test APK after prebuild, run the following from app/android.

```sh
NODE_ENV=production ./gradlew :app:assembleRelease -PreactNativeArchitectures=arm64-v8a
```

The output is app/build/outputs/apk/release/app-release.apk relative to the generated Android directory. The Expo template signs this test build with the local debug key. Retain that key for in-place test upgrades. Use a dedicated signing configuration for distribution.

## Device walkthrough

1. Place a few audio files in Music and Downloads, including one with embedded artwork. Open Hush, deny access, then retry and grant it. A permanent denial should offer app settings.
2. Search by title, artist and album. Tap a song. The visible results form the play queue. Try seek, pause, repeat, shuffle, previous and next.
3. Minimize the player and reopen it from the bottom bar. Check the artwork, edition switcher and dark mode. Reopen the app and verify appearance is retained.
4. Lock the screen, try system media controls, then reopen Hush. Check track identity and position. Disconnect headphones and test audio interruption. Remove or move a track and rescan.
5. Check the empty state on a device without indexed audio. Repeat on a large library and removable storage. Record the Android version, device model and failed step for any issue.

This milestone uses Android's indexed local audio and a live session queue. Persistent library indexing, Fair Shuffle and the other screens in the design prototype belong to subsequent milestones.
