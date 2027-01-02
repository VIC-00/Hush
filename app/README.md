# Hush for Android

Hush is an Expo / React Native app with an Android MediaStore scanner and a Kotlin Media3 playback service. The app starts at music access and opens Home. The design reference and later milestones live in [HUSH-SPEC.md](../HUSH-SPEC.md).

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

Use the edition switcher on Home or open Settings → Appearance. Pick Original, Hybrid or Print, then Light, Dark or AMOLED. Follow album colours samples the cover. Switch adaptation off to set a fixed hue. Changes save immediately, including previous edition and brightness choices migrated from 0.3.0.

Run `npm test` to check preference migration, display modes and foreground contrast. On Android, compare a colourful cover with one without artwork, switch tracks rapidly and restart Hush to verify the appearance and paused queue together.

## Previous native shell (0.5.0 fallback)

Home is the first destination after media access. The five tabs share the Media3 session. With a current song, tap the miniplayer or swipe up to open Now Playing. Swipe left or right to skip. The dock is hidden during setup and full-screen playback.

Home shows the current queue in playback order. Scrolling In rotation only browses the covers. Fair Shuffle creates a new ordered queue from visible tracks, prioritizing lower playback counts and alternating artists within each count when possible. The percentage tracks the active queue’s heard set.

Playlists are local URI lists. Removing a playlist leaves media files alone. Almanac counts playback starts from this version, including service transitions while the screen is off. Pausing and resuming the same item does not add another start.

To verify navigation, switch tabs during playback, return to a filtered Library and reopen Now Playing from Search. Check that the same queue and position remain. Create a playlist, relaunch and confirm its membership, then check that hiding a track excludes it from the visible list.

## Approved interface (0.6.0)

The Android asset build consumes ../UIs/Hush-Final.html directly. Keep the file and its font licence intact. Changes to the design belong in that approved reference only after review. Run npm test to regenerate the test copy and check the stylesheet and native integration anchors.

- build-ui.cjs removes the demo catalogue, browser playback loop and review launcher, substitutes Android media access and consumes insets in the React Native safe area.
- Surface.tsx sends MediaStore metadata and Media3 snapshots into HushSurface.kt. The WebView only serves the packaged document and the indexed cover endpoint. Network, direct file and content access are disabled. No JavaScript interface is injected.
- native-ui.js maps stable local URIs to presentation IDs. Media3 handles audio and persists the current queue. A private WebView origin holds edition settings, playlists, favourite and hidden song IDs, and presentation state. The 0.5.0 settings and lists are imported on first use.
- The previous React Native view remains an emergency fallback if the WebView fails to initialise. Its settings and playlist storage do not mirror later changes in the web renderer.
- The design includes controls beyond the current native engine. Visualizations, browser audio effects, file import/export, online features and Android integration previews are not evidence of native support. Verify those separately before release.

## Android launch and artwork (0.7.0)

HushLaunch.kt is installed into the generated app by configure-window.cjs via the Expo config plugin. Run the offline prebuild again after editing these window sources. Android owns the launch animation. HushSurface releases it on the WebView visual-state callback after the first catalogue is rendered. Android system bars stay hidden in Hush and can be summoned by an edge swipe. The display cutout keeps its safe area.

Covers load on demand. Hush checks embedded artwork, Android track thumbnails, then album artwork, caching local JPEGs by track revision. In Library → Tools → Tags & artwork, Find local artwork scans remaining tracks. When no picture is present, assign artwork through the song menu. Images chosen through Android’s local document picker are stored in Hush. No files are retagged and no online artwork service is used.

To check startup, compare a recorded cold launch before and after upgrading. Confirm that Sound Check fills the screen while the catalogue loads and that the first visible Home frame has the saved edition. Verify that the queue, paused state and position survive, the camera inset matches Home and the navigation buttons can be revealed temporarily.

## Hush 0.8.0

Home keeps theme selection in Settings. Single-choice lists open in a themed sheet. Long presses leave text selection available in editable fields.

To find a missing cover, use Library → Sort & filter → Show → Missing artwork. Open one song’s menu → Change artwork → Search artwork online. Edit the search terms, then tap Search online. This sends those words to Apple’s iTunes Search and requests up to six artwork thumbnails from Apple. Tap a thumbnail for a larger preview and Use this cover to save a local copy. No background lookup runs during library scans. This uses the existing custom artwork store and leaves audio files unchanged.

Test on Android with a long list, Back, a filter change, seeking and input selection. Verify a saved cover after restart. Live search requires a connection.

## Lyrics in 0.9.0

Open Now Playing → Lyrics → Find or add lyrics. Search LRCLIB by title and optional artist. Choose a synced or plain result to save it in Hush for the current track. Automatic lookup is optional and saves only missing lyrics with matching title, artist and duration within four seconds. The native gateway sends search words to LRCLIB over HTTPS, with redirects disabled and a 2 MB response limit. Audio stays on the device.

## Bulk artwork in 0.10.0

Library → Tools → Tags & artwork → Download missing covers → Search & download starts a foreground scan. Keep the panel open. Stop or leave the panel to end the run. Run it again to check tracks still missing covers. Saved covers stay in Hush.

For tracks without local art, Hush sends artist and title to Apple’s iTunes Search over Wi-Fi or mobile data. Searches are spaced by at least 3.2 seconds. A download requires matching title and artist and duration within ten seconds. Version 0.11.0 recognizes artist and title pairs and music download naming patterns when artist tags are absent. Matching albums, singles and close durations rank higher. Recording names, ambiguous matches and failed searches remain for review. Three consecutive request failures end the run.

In 0.11.1, collaborations with a matching lead artist and title require duration agreement within four seconds when the artist credits differ. Review missing covers shows the latest session’s search notes. Opening a song’s manual artwork search uses the same filename cleanup. You can still edit the suggested terms before searching.

Version 0.11.2 also checks the original filename for music download patterns if display formatting removed the artist or download markers. It leaves the displayed track name unchanged.

## Playback views and navigation in 0.12.1

Run `npm test` and then `node tests/layout-check.cjs` from app with Chrome installed. Set CHROME_BIN to override the executable. The offline layout check uses 719 synthetic tracks, three portrait widths and all three editions. It checks player controls, action sheets, lyrics form sizing and queue search indices.

On Android, `adb logcat -s HushTiming:D` shows a tab index or queue, time from click to the first and second animation frame callbacks in milliseconds. These timings describe WebView work and exclude physical display latency.

## Play and Pause in 0.12.3

For the current Media3 queue, the play button sends a single toggle command and updates the transport icons without rebuilding the list. First play still sends the playlist when no native queue is attached. Hush ignores a repeat Play tap for up to 280 ms while waiting for confirmation. A confirmed start can be paused immediately. Buffering keeps the Pause control available while the native player intends to play. The bottom tabs and Queue report elapsed times to the first and second animation callbacks without including track names.

To verify on device, restore a paused queue, tap Play once and check the media session for a playing state and advancing position. Pause, reopen Library, scroll through a long Queue and check the half-height lyrics controls. No online lookup is needed for these checks.

## Offline performance checks in 0.12.14

Run `npm test`, `npm run typecheck` and `node tests/layout-check.cjs` from this directory with local dependencies. The browser test opens Search on a synthetic library, verifies no lyric storage reads during discovery, and checks a lyric-only result and repeat query.

The entry point starts a non-interactive permission check, scan and Media3 connection before mounting React. The first player hook consumes the pending result once. The normal post-scan poll still resolves saved queue URIs before Home is revealed. Later scans and permission requests remain explicit.

For comparable measurements, keep the same library, selected track, paused queue, screen state and theme. Separate the first launch after installation from three subsequent process starts. On each run, record the current PID's `HushTiming` entries for Scan, Home ready and tab1 through tab4. Wait three seconds after Home ready, then tap Library, Playlists, Almanac, Search and Home one second apart. Report medians. Scan time overlaps other work. Home ready is measured from process start. Tab values are elapsed milliseconds to two successive WebView animation callbacks and do not measure the physical display or audio.

## Home, shuffle and artwork in 0.12.15

Home draws on recorded personal Almanac events. Rediscover takes up to four songs last heard seven or more days ago, oldest first. On repeat takes up to four songs with at least two qualifying plays over the last 30 days, sorted by count then recency. A qualifying play is at least one recorded second and either completed, 30 seconds long or half a shorter song. Unavailable songs, excluded artists, sample activity and events before the Rankings reset stay out. Background history gaps can still make the lists incomplete.

Tap a transport shuffle button to cycle Off, Classic, Fair, Discovery, Favourites, Balanced and back to Off. Hold for half a second for descriptions. The queue's named mode button opens detailed options. Deferring recent tracks puts them last. Favourites weights position in the round. Fair skips seen tracks until a new round.

Open Now Playing settings or More options, then Album artwork. Single-song Library actions also offer Search artwork online. Searches use data only on request. For several songs, use Library selection and Actions → Remove artwork. Removal deletes Hush's local cover copy and hides the original. Restore device artwork retries embedded or device art. Replacing a deleted custom copy requires choosing it again. Automatic cover searches skip deliberately removed images.

## Queue management and reshuffling in 0.12.17

Queue → queue title → Listening queues lists the saved song, position, mode and remaining count. Deleting requires confirmation. An inactive deletion preserves playback. Deleting the active queue opens another available session paused. With no other playable session, only the current track remains. Locked queues must first be unlocked. Queue deletion never deletes songs or playlists.

New installs share the automatic startup queue with Library playback. Editing its name or making a copy protects the named session from later Library replacements. Existing same-name queues are preserved because their playback history, position and remaining order can differ.

Each shuffled mode draws fresh priorities on selection. The queue remembers the previous next song per mode to avoid repeating it when another candidate respects the same recent and artist constraints. Discovery uses weighted recency. Balanced alternates recency and familiarity. Fair keeps the heard set across changes, skipping heard songs until exhaustion or an explicit new round. Off follows the original order. Reopening the app restores the active order without reshuffling.

The 0.12.16 transport path updates only the upcoming Media3 items when history and the active item match. A mismatched player position requests the latest native queue rather than seeking backwards.

## Original Android startup in 0.12.18

MainActivity now mounts the existing local Hush document directly through HushHost and HushPage. HushEngine shares the MediaStore scan, cover resolver, Media3 controller, queue recovery and playback snapshot logic with the Expo fallback. Metadata collection and JSON encoding run on a worker. On API 28 and up, provider class loading starts in parallel. WebView construction, Media3 commands and view updates stay on the main thread. The approved launch artwork, document origin, IDs, preferences and IndexedDB database remain unchanged.

The normal launch no longer needs the React tree, the JavaScript catalogue mapping in Surface.tsx or a return trip through Expo. The React activity remains an unexported fallback for explicit startup failure or a 16-second load timeout. The generated project is derived from MainActivity.kt, HushLaunch.kt and configure-window.cjs. From app, apply window changes with `node -e "require('./configure-window.cjs')('android')"` before rebuilding an existing Android tree.

Record logcat with the new process ID on each cold start. HushTiming timestamps relative to process start include Page create, Page attached, Catalogue encoded, Catalogue handed off, and Home ready. The scan entry is elapsed scan time. Catalogue handoff means the data reached the page host and can precede the document becoming ready. Home ready remains the WebView visual state callback. Compare against Android frame statistics separately because Choreographer only warns about large gaps. Record the post-install launch separately and keep the queue, screen and other device conditions comparable.

## Launch measurements in 0.12.19

Use the Gradle property `-PreactNativeArchitectures=arm64-v8a` to package only ARM64 libraries for the TECNO. The launch wordmark animates in a bounded view. The cover is removed directly when the page is ready. Offscreen artwork, Library and Queue warmup yield to the initial Home render.

On hardware-accelerated Android 10+ devices, compare the HushTiming messages for Home ready and Home frame committed. The latter tracks the window frame submission after the cover is removed. Neither measures physical display latency. Measure launches immediately after installing separately from subsequent process restarts.

## Phase 1, first increment · 0.12.20

Library settings exposes the same long-press preference as Interactions. New profiles default to Select. Hold one song, tap others, then open Actions. The three-dot menu remains available.

Library settings → Backup & restore offers separate library, settings and Almanac files. Keep the JSON private. Library JSON contains identifiers, filenames, folder names, sizes, tags, favourites, hidden flags, exclusions, playlist membership and smart rules. It does not include audio, lyrics, covers, queue sessions, removed status or Studio presets. Scan the device before import. Review matches before applying. Matching uses Android IDs with size and filename checks, then filename and size with folder disambiguation. These are heuristics. Existing playlists with missing members in the import are preserved. A local rollback record protects the three library preference writes during restore.

Offline TECNO verification saved and reopened a 719-record library file. Restore stopped at review. Only synthetic data exercised Apply and simulated quota failure.

## Unified backup · 0.12.22

Pause playback, then use Library → Settings → Backup & restore → Full backup & restore. Enter a unique password of 10 or more characters twice and choose a local destination. Keep the password separately. A forgotten password cannot be reset for an existing archive. Copy the backup off the phone before uninstalling or replacing the device.

To restore, first scan your music, enter the password once and select Review a backup. Use only archives you created. Check the date and counts, then confirm replacement. This replaces app data instead of merging it. An active queue resumes paused. Files must match by ID and file properties or by unambiguous filename, folder and size. Unavailable songs cannot be played. Re-scan and re-apply the backup if music was missing during the original restore.

HUSH1 contains a password-protected manifest of Hush preferences and track mappings, playlists, tags, removed and hidden status, listening history, queues, saved lyrics, audio profiles and preferences. Custom song covers, playlist covers, imported fonts and wallpapers are stored as separate authenticated records. Embedded/device covers are read again from the phone. Audio files, system permissions, temporary cache, external folders and Android system settings are outside the archive. Limits are 512 MiB per file and 32 MiB of manifest data. Leave free space for temporary storage and the restored assets. Use a different filename for each generation.

Run npm test, npm run typecheck, node tests/layout-check.cjs and node tests/unified-check.cjs from app/. The unified test uses a disposable Chromium profile and synthetic tracks on loopback. It exercises wrong passwords, incomplete or extra data, preview, confirmation, storage failure, asset replacement, restored presets/history and a paused queue after a track URI changes.
