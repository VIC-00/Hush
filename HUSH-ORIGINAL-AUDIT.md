# Original Hush 0.12.12 · completion audit

Scope covers the original Android player, package `app.hush.player`, against [the approved contract](HUSH-SPEC.md). The separate Kotlin comparison app was left alone. This is a source review plus targeted offline tests. “Gap” means the current implementation shows a mismatch. “Verify” describes a test still needed. An untested control is not counted as broken.

## What changed and what was measured

- **Fixed** Library, Playlists, Almanac and Search now use one heading size, baseline, back-button position and top inset within each edition. Home keeps the wordmark. Almanac and Search were applying the 36 px camera inset again inside the already padded main screen. The old narrow-screen Library title was 21 px. At 360 px wide all four now use about 26 px. The toolbar begins at the safe edge.
- **Verified** All four pages on the TECNO in Print with the player and navigation visible. Layout tests exercised Original, Hybrid and Print at 320×640, 360×784 and 412×850 with 719 synthetic tracks. Seven automated suites, TypeScript and the offline Android build passed. The earlier Settings sweep opened 18 destinations at three sizes in three editions. These checks cannot establish that every setting changes the real device.
- **Observed** One post-install cold launch took 7,877 ms from process start to Home ready. Android reported the activity at 2,451 ms. First and second WebView frame callbacks after tapping Library took 181/192 ms, Playlists 32/36 ms, Almanac 147/159 ms and Search 110/124 ms. These are single observations, not typical performance or physical display latency. No online service was exercised in this pass.

## 1 · Protect the library, queue and listening history first

| Area | Evidence and remaining work | Completion check |
|---|---|---|
| Data ownership | **Gap** The WebView stores URI mappings, preferences, playlists, covers and lyrics across localStorage and IndexedDB. Media3 and Android preferences hold a separate queue and play counts. Define a stable track identity, migration and recovery strategy for reindexed files and partial writes. | Upgrade, rename, move, remove and reinsert storage. Check favourites, hidden songs, covers, lyrics, named queues, notes and settings against a saved inventory. |
| Library and backups | **Gap** Only settings and theme JSON have Android export wiring. Library backups, Almanac backups, playlists, sound presets, LRC and PNG cards use browser downloads. A success message can precede a real save. | Use Android document destinations, cancellation and write acknowledgements. Round-trip each format on a disposable install and report skipped items. Warn about items outside backups, including media and custom artwork. |
| Imports and sharing | **Gap** The chooser rejects M3U/M3U8-only requests. Android audio sharing cannot fetch the synthetic native track URL. Web Share and blob downloads lack a dependable Android fallback. | Import relative paths, non-ASCII names and duplicates. Share selected music and generated cards through Android with temporary read access. Test malformed, oversized, cancelled and unavailable files, including encrypted Almanac restores. |
| Playback failures | **Gap** Queue recovery filters missing items on restore. The service lacks an explicit live player-error recovery policy. | Remove access, corrupt a track or unmount an SD card mid-song. Offer locate, retry or skip. Advance once, stop safely if every item fails and retain recoverable records. |
| Queue identity | **Risk** The UI finds the first matching track for several transitions and restore operations. Repeated occurrences can select the wrong queue position. | Queue A–B–A, play the second A, edit around it, restart and verify position, history, artwork, repeat and next item. Repeat with saved sessions and manual play-next. |
| Shuffle and queue edits | **Verify** Ordered, Classic, Fair, Discovery, Favourites and Balanced, previous, shuffle round reset, repeat one/all, timer, queue lock, saved sessions, reorder, undo, bulk edits and search. | Check empty, single, exhausted, filtered and duplicate queues, artist variety, unseen set across restarts, manual priority and end-of-round behaviour with the screen off. |
| Almanac accuracy | **Gap** Android counts starts. Detailed duration and completion tracking runs in the UI and skips hidden-document ticks. Reconcile these in the playback service, including private mode and exclusions. | Compare a timed screen-off session with the same foreground session. Include seeks, pauses, repeats, speeds, skips, 90% completion, interruptions, midnight and process recreation. Check every chart and Home recommendation against the event log. |
| Privacy and release | **Gap** The release variant references the debug signing config. Android backup is enabled. Review backup inclusions and the upgrade path before changing keys. | Establish protected signing and versioning, test migration before replacing the installed build, verify private searches/listening, selective reset, data deletion, logs and offline defaults. Document exactly what LRCLIB and artwork lookups send. |

## 2 · Finish the features that still depend on prototype behaviour

| Area | Remaining implementation or verification |
|---|---|
| Audio Studio | **Gap** The browser Web Audio graph does not process Media3 audio. Wire simple, ten-band and parametric EQ, frequency/Q, preamp, bypass, headroom and all three control styles to actual output. Verify bass, treble, vocals, stereo width, surround, crossfeed, balance, reverb, mono, compression and limiting with measured output. |
| Playback processing | **Gap** Speed has an Android command. Verify or implement independent pitch, A–B looping, normalization, fades, output profiles, reset and preset persistence. Test speakers, wired and Bluetooth routes. Prevent clipping and volume jumps. |
| Waveform and visualizers | **Gap** Seek bars use a mathematical pattern. The Studio also contains simulated spectrum data. Derive and cache real audio peaks, synchronize Spectrum, Orbit, Scope, Particles and Grooves, stop work off-screen and expose actual codec, bit rate, sample rate and channel data where available. |
| Android controls | **Gap** Basic Media3 controls exist. Android design previews do not install widgets or create an overlay. Implement six widget styles at 2×1, 4×1, 4×2 and 4×4, resize and restore, optional artwork, vinyl, lyrics and upcoming tracks. Add an opt-in draggable bubble, snapping, transparency, expanded state and permission recovery. |
| Notification and lock screen | **Verify and finish** Map available designs and ordered actions to supported system slots. Check artwork, colours, metadata, previous/next, pause, shuffle, like, repeat, queue, ±10 seconds, upcoming preview and return to player. Explain restrictions where Android owns the layout. Test headset buttons, Bluetooth, phone calls, alarms, unplug and audio focus. |
| Setup and scanning | **Gap** Music access primarily triggers a MediaStore scan. Complete explicit file/folder selection, honest progress and cancellation, retry, skip and setup later. Check all three welcome designs, edition choice, shuffle choice and first song on a clean install. Test denied, permanently denied, revoked, zero tracks and failed rescans without wiping the previous library. |
| Metadata | **Gap** The Android scan omits genre, composer and album artist. Enrich metadata off the main thread and handle unknown values. The phone showed an empty Browse by genre heading. Hide empty sections or explain how to populate them. Verify album grouping, compilation artists, multi-disc order, years, decades, folders and library health. |
| Search and discovery | **Gap** Search retains Audius and browser speech paths. The Android WebView intercepts only approved local resources, artwork and lyric endpoints. Decide whether to remove unsupported online promises or build an explicit opt-in route. Use Android speech with availability feedback or hide the mic when unavailable. Verify accent matching, lyrics, recent/private searches, every filter, no results and local ranking. |
| System prompts | **Gap** Journal edits, capsule naming, sound presets, playlist deletion and some resets still call browser prompt or confirm. Move them to the themed sheet system with validation, safe defaults, keyboard handling, Back and undo where appropriate. |

## 3 · Screen-by-screen acceptance list

These features have at least some UI or implementation. Check the entire path from tapping to persistence before signing them off.

- **Launch** — Record repeated fresh installs, cold and warm launches. Measure first useful content, first input and first audible playback separately. Eliminate the long logo hold, theme flash, doubled splash and cutout strip. Respect reduced motion. Profile bundle loading, WebView setup, catalogue serialization, restore and first artwork decode.
- **Home** — Verify banner and quick-action customization, rotation, rediscovery, on-repeat, playlist links and Fair Shuffle progress. The device showed 711 Library songs and 535 in the Fair Shuffle pool. Explain eligibility, queue scope or exclusions before assuming a counting bug. Verify restored choices and genuinely empty states.
- **Navigation and miniplayer** — Preserve per-tab scroll, selection, filters, query and detail position. Check Back order, expanding and minimizing, edge gestures, seek and reorder priority, haptics and rapid double taps. Verify the dock appears only on intended screens. Match spacing below the newly aligned titles and check action sizes in narrow layouts.
- **Library** — Test every category, search, sort, alphabet jump, multi-select, hide/restore and bulk queue action in list, compact, grid, detailed, vinyl and cover flow. Verify artist discography, top songs and album links. Distinguish app-only edits, removing a playlist entry, hiding and deleting a device file. Require explicit confirmation for file changes.
- **Playlists** — Exercise create, rename, duplicate names, add/remove, custom covers, order, smart rules, updates after rescans, missing files and empty playlists. Verify import/export separately. Adapt the shared song/artist search hint on the playlist list.
- **Queue** — Verify artwork, balanced and compact layouts, active-row visibility, upcoming/history, selection after filtering, dragging across recycled rows, stale images, scrub position and controls during fast transitions. Confirm every transport surface agrees after external commands and process death.
- **Now Playing** — Test Classic, Vinyl, Immersive, Minimal and Cassette across square, vinyl and full bleed. Compare solid, blurred and moving backgrounds, including dark artwork, no cover and reduced motion. Verify line, segments and waveform, long metadata, idle mode, timer, controls and swipe conflicts. Only content panes should scroll.
- **Lyrics** — The corrected clock passes synthetic line, seek and delay tests. Normal and Cinema matched on a paused phone sample. Check audible sync across full songs in split, expanded, Cinema and Karaoke, enhanced word timing, manual scroll and return, offset, tap-to-seek, speed changes, Bluetooth and track changes. Verify paste, TXT/LRC import, edits, translations, romanization and local persistence. Test lookup cancellation and no-result handling with fixtures.
- **Artwork** — Verify embedded, album, thumbnail, manual and cached lookup precedence, missing-cover fallback, restart, low storage, replacement and wrong-match correction. Check bulk cancellation, offline errors and retries with fixtures. No additional matching or live downloads were started.
- **Almanac** — Check ranges from weekly through lifetime, custom and birthday, calendar, coverage, streaks, peak times, artist/album/genre rankings, Editorial, Stories, journal, capsules, milestones, sample isolation, exclusions and private mode. Fix visible “1 active days” and “1 DAYS”. Verify all four card designs and three aspect ratios against actual saved PNGs.
- **Settings** — Test Appearance, Typography, Dashboard, Interactions, Navigation, Home banner, Player, Now Playing, Mini-player, Lyrics, Audio Studio, Library, Search, Almanac, Android controls, Profiles, Backup & restore and Welcome to Hush. Change one value, inspect its actual effect, restart, undo/reset and verify the previous value. Use isolated data for destructive operations. Explicitly check imported fonts, wallpapers, profile switching and cancelled pickers.
- **Themes and accessibility** — Cross Original, Hybrid and Print with light, dark and AMOLED, adaptive colours on/off and missing or rapidly changing artwork. Check contrast, focus, TalkBack labels and order, large text, reduced motion, touch targets, keyboard, landscape, split screen, gesture and three-button navigation. Inspect every dialog for clipped labels, equal gutters, reachable actions and correct camera clearance. Preserve Home branding and the special full-screen compositions.

## 4 · Performance and release gates

1. Benchmark comparable cold and warm runs on the TECNO. Record median and slowest samples for time to Home, first tap, first audible sound, switching tracks, queue open and tab switches. Track dropped frames and audio underruns. Measure actual display and sound alongside app logs.
2. Repeat with empty, 800+ and several-thousand-track libraries. Profile full queue serialization, repeat metadata scans, image decoding, WebView storage, hidden animations and memory growth. Test low storage, weak hardware and long screen-off sessions for heat, battery and process eviction.
3. Add Android integration tests for permission changes, external playback actions, file pickers, widgets, upgrades, data restoration and failures. Run offline first. Use controlled fixtures for network errors and optional online verification only when authorized.
4. Review crash and ANR logs by process and version. Check the packaged manifest, dependencies, licenses, privacy notices, app identity, icon, release notes and signed APK or store bundle. Prove rollback or recovery with a disposable copy before distributing upgrades.

## Recommended order

Protect data and establish performance baselines first. Fix playback recovery and background history next. Complete native audio processing, file operations and Android surfaces. Finish screen consistency, accessibility and device coverage. Ship only after the upgrade and release checks pass. Keep the approved design as the comparison reference throughout.

## Evidence map

- [Design contract](HUSH-SPEC.md) and [prototype review](HUSH-REVIEW.md)
- [Android UI adaptation](app/build-ui.cjs), [layout rules](app/android-ui.css), [state synchronization](app/native-ui.js), [player hook](app/usePlayer.ts)
- [WebView and files](source/android/hush-library/android/src/main/java/expo/modules/hushlibrary/HushSurface.kt), [MediaStore scan](source/android/hush-library/android/src/main/java/expo/modules/hushlibrary/HushLibraryModule.kt), [playback](source/android/hush-library/android/src/main/java/expo/modules/hushlibrary/PlaybackService.kt), [queue persistence](source/android/hush-library/android/src/main/java/expo/modules/hushlibrary/QueueRecovery.kt)
- [Packaging](app/android/app/build.gradle), [manifest](app/android/app/src/main/AndroidManifest.xml), [layout tests](app/tests/layout-check.cjs), [settings checks](app/tests/settings-check.cjs)

## Performance follow-up · 0.12.14

Offline on the same TECNO with the queue paused. Three process starts per version, medians in milliseconds. Tab timings use the second animation callback. The first launch after installation is excluded.

| Version | Home ready | Library | Playlists | Almanac | Search | Home tab |
|---|---:|---:|---:|---:|---:|---:|
| 0.12.12 | 1703 | 63 | 35 | 59 | 110 | 36 |
| 0.12.13 | 1780 | 71 | 36 | 63 | 88 | 36 |
| 0.12.14 | 1985 | 53 | 41 | 62 | 90 | 35 |

- Cold Home times were 1912/1306/1703 ms on 0.12.12 and 1540/2146/1985 ms on 0.12.14. Startup remains open. The first installation launch of 0.12.14 took 4222 ms. One Library visit still took 238 ms.
- Two scans appeared on two out of three measured 0.12.13 starts. All three 0.12.14 runs had one scan, taking 145/208/184 ms. Queue item 82 and position 60489 ms survived both upgrades and all restarts.
- Search now defers saved lyrics until a query needs them. The synthetic regression checks a lyric-only result, reuse and empty genre handling. Layout, type and automated checks passed.
- One 0.12.14 start logged 30 skipped frames after the scan and before Home. Profile main-thread queue restoration, controller timeline updates and WebView rendering separately. Compare launch prefetch enabled and disabled with interleaved runs before drawing causal conclusions. No claim of faster cold startup.

## Listening and artwork follow-up · 0.12.15

- Rediscover now requires a qualifying prior listen at least seven days ago with no more recent qualifying play. On repeat requires two qualifying plays in the last 30 days. These use personal Almanac data, so the background listening gaps above remain relevant.
- Transport shuffle buttons cycle six states on tap. Hold opens the descriptions. Tests cover mode priorities, artist separation, recent deferral, single and exhausted queues, the locked queue and the hold gesture. Queue restoration can now distinguish repeated track URIs by queue position in the explicit player order.
- Library song actions and Now Playing settings expose individual artwork lookup. Removing artwork deletes Hush's saved copy, suppresses embedded art for that track and blocks bulk redownload. Device artwork can be restored. Test coverage uses a disposable IndexedDB record and stubbed network calls.
- Outstanding verification includes long background sessions, changing shuffle during external playback, actual online requests with consent, and restoring device art after process death.

## Cold startup · original Hush 0.12.18

Offline USB measurements on the TECNO CI6 with the same paused queue. Each run stopped the app process, opened MainActivity and waited for the WebView visual state callback. The 0.12.18 installation launch took 9,724 ms and is reported separately. Device load, OS caches and the order of runs were uncontrolled, so the measurements describe this phone session.

| Measure | 0.12.17 · 5 runs | 0.12.18 · 10 runs |
|---|---:|---:|
| Median Home ready | 4,796 ms | 1,464 ms |
| Range | 4,445–9,045 ms | 1,397–2,187 ms |
| Runs with a Choreographer skipped-frame warning before Home ready | 5 of 5 | 0 of 10 |
| Median Android janky frame count per startup capture | 25 | 18 |

Home times in milliseconds were 9045, 4445, 4743, 4796 and 5983 before. After the change they were 1839, 2187, 1398, 1573, 1472, 1705, 1397, 1455, 1432 and 1433. Frame statistics include a short settling interval after Home. Fewer warnings do not mean every frame met its deadline.

The direct Kotlin activity feeds the same local web interface from the shared scanner and Media3 service. The saved track resumed paused at 37.821 seconds. Verified the 710-song Library, Queue with 690 upcoming tracks, Back, returning from the background, the saved appearance and artwork. The sampled Library and Queue second animation callbacks were 31 and 86 ms. All 36 automated tests, TypeScript and three widths in each edition passed.

Still open: first-install performance, smaller frame stalls, and device verification of clean-install permissions, system file pickers, denied access and fallback activity after the host change. No library reset, remote searches or Hush Native changes.

## 0.12.19 · TECNO startup follow-up

Offline, existing library retained. Ten ordinary cold launches per version, gfxinfo sampled about 350 ms after Home ready. Median Home ready moved from 1464 to 1408 ms and median janky frames from 18 to 16. Median longest noninitial frame was essentially unchanged (351 vs 352 ms). New window commit marker median 1662 ms, range 1605–1811 ms. No large skipped-frame warnings before Home on those ten new runs.

Two immediate launches after installing over existing data committed Home at 4608 and 4516 ms. Worst noninitial frames were 1725 and 1639 ms, compared to 2277 ms in one previous-version reinstall. The previous build had no window commit marker. The slow graphics work can occur on either side of the page-ready signal. Further graphics tracing needed. Clean onboarding was not measured.
