# Hush for Android

Hush is an Expo / React Native app with an Android MediaStore scanner and a Kotlin Media3 playback service. The app starts at music access and opens a searchable library. The design reference and later milestones live in [HUSH-SPEC.md](../HUSH-SPEC.md).

## Build

Run from this directory with Node 22 or 24, JDK 17, and an Android SDK containing platform 36, build tools 36.0.0, NDK 28.2.13676358 and CMake 3.22.1. Set ANDROID_HOME to the SDK and JAVA_HOME to the JDK. Keep the sibling source/android/hush-library directory in place. Expo autolinking and Metro use it directly.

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

6. Open Queue from Now Playing, search for a song, jump to it and remove another entry. Enable shuffle and repeat, note the visible order and pause midway. Force-stop Hush and relaunch. Confirm that the current track, order, settings and position return paused. Test Stop and clear queue separately and confirm it stays empty after relaunch.
7. Start the sleep timer. Check that playback pauses after the chosen interval with the screen off. Timer state is scoped to the service and ends if Android kills the process.

## Storage and recovery

Hush indexes MediaStore metadata per volume in SQLite. The service saves an ordered URI list, shuffle permutation, repeat mode, track index and playhead in private app preferences. Position updates on transport changes and every five seconds during playback. A sudden process kill may lose the most recent few seconds. Recovery resolves available tracks against the library scan and skips missing items. If none are available, the saved session waits for a later scan. Restore is paused. A queue from a version before 0.3.0 cannot be recovered.

Run `npm test` for the library sorting, grouping and filtering checks and `npm run typecheck` for TypeScript validation.

## Appearance

Tap the palette icon beside the Hush wordmark. Pick Original, Hybrid or Print, then Light, Dark or AMOLED. Follow album colours samples up to six distinct hues from the embedded cover. The chosen fallback applies to missing or neutral covers. Switch adaptation off to keep that colour across tracks. Changes save immediately, including previous edition and brightness choices migrated from 0.3.0.

Run `npm test` to check preference migration, display modes and foreground contrast. On Android, compare a colourful cover with one without artwork, switch tracks rapidly and restart Hush to verify the appearance and paused queue together.

## Home and navigation (0.5.0)

Home is the first destination after media access. The five tabs share the Media3 session. With a current song, tap the miniplayer or swipe up to open Now Playing. Swipe left or right to skip. The dock is hidden during setup and full-screen playback.

Home shows the current queue in playback order. Scrolling In rotation only browses the covers. Fair Shuffle creates a new ordered queue from visible tracks, prioritizing lower playback counts and alternating artists within each count when possible. The percentage shows library coverage since 0.5.0, not progress through the queue.

Playlists are local URI lists. Removing a playlist leaves media files alone. Almanac counts playback starts from this version, including service transitions while the screen is off. Pausing and resuming the same item does not add another start.

To verify navigation, switch tabs during playback, return to a filtered Library and reopen Now Playing from Search. Check that the same queue and position remain. Create a playlist, relaunch and confirm its membership, then check that hiding a track excludes it from the visible list.
