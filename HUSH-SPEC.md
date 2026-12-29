# Hush Android music player

## Product and design baseline

Hush is an Android player for music stored on the listener’s device. The reference collection is about 800 songs. Browsing, searching local metadata, playing local music and reopening a queue must work offline. Online discovery and external lyric lookup are optional.

Use [Hush Final](UIs/Hush-Final.html) for the integrated flow and [the review record](HUSH-REVIEW.md) for the limits of the prototype. The HTML is a design reference. Native implementation begins with the existing [Android library bridge](source/android/hush-library/README.md).

### How to review

1. Open the HTML in a browser. Choose **Get started → Scan six sample songs** to try the complete setup. **Silent demo** opens Home. Choose local audio for real playback.
2. Use the Home theme switcher or Settings to change editions. Change tracks to compare artwork colours.
3. Open Now Playing from the miniplayer. Use its Settings for layout, artwork, background and progress. Open Audio Studio to adjust sound.
4. Open Almanac and select **Explore a sample year** on the dashboard for fictional listening data. Exit the sample to see personal history.
5. Use **Settings → Prototype previews** for onboarding replay, eleven recovery scenarios and the two embedded Android design previews. The Android previews have their own sample state.

### Decisions to carry forward

| Area | Direction |
|---|---|
| Identity | Mono mark, Sound Check launch with nine animated bars and the hush. wordmark. Respect reduced motion. |
| Original | Editorial layout, serif headings, italic accents, restrained separators. |
| Hybrid | Modular groups, rounded surfaces, distinct icons and grouped controls. |
| Print | Neo-brutalist typography, square edges, strong borders and offset shadows. |
| Colour | Sample up to six colours from the current artwork. Derive paper, ink, muted text, accents, player deck, controls, icons, selections and progress colours. Use a readable fallback while artwork loads, fails or is absent. Reject late results after a track change. |
| Appearance | All three editions support light, dark and AMOLED. Keep edition, display mode and artwork adaptation independently selectable. Apply them to Settings, Library, Search, navigation, player, queue, lyrics, recaps, onboarding and audio controls. |
| Choice | Retain all three editions, five player layouts, three EQ control styles and three onboarding designs. Lyrics, Queue and Almanac have been reviewed. Keep their current variants as the implementation reference. |

### Starting values

These are prototype defaults where the user has not made a separate product decision. Restore saved choices on subsequent launches.

| Setting | First use |
|---|---|
| Appearance | Print, light, adaptive colours on, standard text scale. Use fallback colours until a cover is available. |
| Navigation | Home, Library, Playlists, Almanac, Search. Icons visible, labels optional. Home is the starting page. |
| Playback | Classic layout, square cover, solid background, waveform progress, controls visible, 1× speed, repeat off. Setup preselects Fair Shuffle. |
| Queue | Balanced height. Like, shuffle and repeat pinned beside queue access. |
| Lyrics | Automatic synchronization, original language, left-aligned editorial text. |
| Audio | Reference preset, ten bands, sliders, flat gain, automatic output profile, Spectrum visualizer. |
| Interaction | Larger targets on, theme transitions on, hide with undo, confirm removal. Honour system reduced motion. |
| Privacy | Local playback first. Keep optional online services off until enabled. Sample activity must stay separate from personal metrics. |

## Screen and interaction contract

### Navigation

Keep the miniplayer and active navigation icon visible on Home, Library, Playlists, Almanac and Search. Scroll page content independently. Preserve category, sort, query, selected items and scroll position when returning. Hide the dock during setup, Now Playing, full lyrics, Stories and card previews. Queue and Audio Studio have dedicated transport controls.

Back dismisses the top sheet or editor, then selection or filters, then detail, then the prior destination. Collapse full lyrics to the previous lyrics height before closing the player. Collapse the queue before leaving. A tap on the miniplayer expands the player. Upward swipes expand, horizontal swipes change tracks and downward artwork swipes minimize by default. Keep swipe, double-tap, long-press, haptic intensity and confirmation behaviour configurable. Seek, reorder, text input and system edge gestures take priority over page swipes.

### Setup and recovery

Use the Sound Check animation, welcome sleeve, user-initiated music access, scan progress with cancellation, edition preview, shuffle choice and first song selection. Offer setup later. On Android, first use without permission or tracks opens a recoverable empty library. The six-song demonstration and review shortcuts belong to the prototype.

| Condition | Action |
|---|---|
| Empty library, denied access, empty scan | Explain access, choose files or another folder, retry or continue without music. Preserve existing records on failed scans. |
| Search with no matches | Edit the query or reset filters. |
| No playlists or favourites | Create a playlist or browse songs to like. |
| Missing lyrics | Import, paste or explicitly search for lyrics. |
| Empty queue | Add songs. |
| No listening history | Start listening or explore the labelled example. |
| Offline discovery | Return to local music. |
| File unavailable | Locate the file or skip it without blocking the remaining queue. |

### Library and discovery

- Home combines an artwork banner, rotation carousel, Fair Shuffle progress, rediscovery, repeat listening, playlists and customizable quick actions.
- Library supports songs, albums, artists, album artists, genres, folders, favourites, playlists, recent and frequent plays, unplayed music, decades, years, composers and library health. Provide sorting, filters, alphabetical jumping, multi-select, bulk queue actions, hide and restore. Preserve list, compact, grid, detailed, vinyl shelf and cover flow views.
- Artist pages should link discographies, top songs and all tracks. Playlist actions include creation, naming, custom covers, ordering, adding and removing tracks, smart rules, import and export. Distinguish hidden tracks, playlist removal and device file deletion.
- Search covers songs, artists, albums, playlists, folders and available lyrics. Match case and diacritics flexibly. Support recent searches and clearing, genre, year, mood, duration and format filters, and optional private search. Discovery includes forgotten favourites, rarely played songs, related tracks and genre browsing. Rank from the local collection when offline.

### Playback

- Keep a single authoritative track, progress clock and queue across every surface. Provide previous, play or pause, next, seek, shuffle, repeat, like, queue and sleep timer. Handle interruptions, changes of output and unavailable files.
- Layouts are Classic, Vinyl, Immersive, Minimal and Cassette. Artwork can be square, vinyl or full bleed. Backgrounds can be solid, blurred or moving. Offer line, segments and waveform progress. The browser uses an illustrative waveform. Compute or cache audio peaks for an accurate native waveform.
- Support ordered playback, Classic, Fair, Discovery, Favourites and Balanced shuffle. Fair Shuffle draws from eligible unseen tracks before starting a fresh round. Prefer a different artist when possible. Persist the heard set, order, queue identity and position. Respect manual edits and repeat settings. A fresh shuffle starts a new round. A one-song queue and an exhausted queue must always terminate selection.
- Queue has artwork, balanced and compact heights. Support upcoming and history tabs, search, multi-select, reorder, play next, move last, removal with undo, locking and saved queue sessions.
- Lyrics support split and full height, Cinema, Karaoke, synced line or word display, tap-to-seek, offset adjustment, plain text, timed import, editing, companion translations and romanization. Allow typeface, size, alignment, spacing, highlight and blur adjustments. Samples illustrate English and Swahili companion lines.

### Statistics and Almanac

Record track identity, play time, elapsed listening seconds, completion or skip, repeats and shuffle state. Seeking must not add skipped time. The prototype counts a listen after one second and treats completion or at least 90% heard as finished. Preserve private listening, exclusions, selective resets and history management.

Provide dashboard, charts by song, artist, album and genre, calendar with daily history, peak hours, favourite weekdays, monthly trends, streaks, library coverage, unplayed tracks and forgotten favourites. Include weekly, monthly, seasonal, annual, lifetime, birthday and custom ranges. Support editorial recaps, Stories, journal, milestones, capsules and shareable cards. Cards include Minimal, Polaroid, Vinyl and Artwork in story, square and wallpaper aspect ratios. Sharing starts with a user action.

### Audio Studio

- Simple bass, mid and treble, ten-band graphic and parametric EQ. Offer knobs, sliders and graph controls. Ten-band centres in Hz are 32, 64, 125, 250, 500, 1000, 2000, 4000, 8000 and 16000. Gain spans −12 to +12 dB. Include frequency and Q for parametric bands, preamp, flatten, auto headroom and bypass.
- Effects include sub-bass, bass boost, vocal presence, treble, stereo width, surround, crossfeed, balance, reverb, mono, compression and limiting. Support tempo, pitch, section loops, normalization, fades and playback recovery. Verify signal levels and transitions on device.
- Preserve preset creation, import, export and output-specific profiles. Visualizers are Spectrum, Orbit, Scope, Particles and Grooves. Show file type, codec, bitrate, rate and channel information when available.

### Android surfaces

Keep all six notification designs, all lock-screen design options, floating bubble with collapsed and expanded states, drag and edge snapping, transparency and size. Keep six widget designs with **2×1, 4×1, 4×2 and 4×4** sizes. The 4×1 option is a full-width single row. Support artwork colours and optional vinyl, lyrics and upcoming tracks where appropriate.

Configurable actions include previous, play or pause, next, shuffle, like, repeat, queue and ten-second rewind and forward. Allow ordering and an optional next-two-songs preview. Android and device software control the final system media layout. Verify available action slots, notification colour handling and lock-screen placement on target phones. Use the app-owned player and widgets for richer layouts. Treat overlay permission, launcher resizing and background restrictions as device integration work.

## Proposed implementation

The agreed foundation is React Native, Expo and TypeScript with Kotlin for Android integration. The following dependency choices are implementation proposals. Pin compatible versions when the application is scaffolded.

| Layer | Responsibility |
|---|---|
| Expo development build | App shell, TypeScript, themes, navigation, gestures, accessibility and native module registration. Build a custom development client for the Kotlin bridge. |
| Existing HushLibrary module | Install from `source/android/hush-library` as a local Expo module. Use `scanPhone(true)` after an access action and `scanPhone()` on resume or refresh. Handle permission-required, denied, permanently denied and partial volume results. |
| SQLite repository | Use expo-sqlite with migrations and transactions. Store tracks, folders, artists, albums, playlist entries with order, favourites, hidden references, queues, listening events, journal entries, settings and presets. Index normalized search fields. |
| Native playback | Proposed AndroidX Media3 ExoPlayer and MediaSessionService. The service owns transport, audio focus, queue transitions and background playback. Expose commands and versioned snapshots through a Kotlin bridge. Subscribe from the UI and Android surfaces. |
| Artwork and lists | Cache thumbnails, palettes and waveforms by stable track and artwork revision. Sample off the UI thread. Virtualize long lists. Cancel stale search and artwork work. |
| DSP and system UI | Prototype native audio processors against the playback engine. Test bypass, output changes, headroom and battery cost. Use Android widget and media APIs, with permission-gated floating controls. |
| Optional network features | Isolate online discovery and lyric providers from local browsing. Cancel stale requests, handle unavailable providers and keep local search usable offline. |

Use a stable internal track ID with the current content URI as playback locator. Preserve URI history or sufficient metadata to reconcile moved files. Upsert scan results per volume. Retain data from unreadable volumes and defer missing-file decisions until a complete scan. Reconcile hidden tracks across playback, search and playlist views. Persist queue mutations atomically and periodically checkpoint playback. Restore paused unless an explicit playback action requests otherwise. Keep demo records out of the installed app’s real library and listening history.

## Delivery sequence and acceptance

1. **Foundation** — scaffold, build and launch on an Android device. Establish theme tokens and database migrations.
2. **Library** — integrate HushLibrary, permissions, rescans, folders, indexing, hide and restore. Verify Music, Downloads and removable media.
3. **Playback** — local play, background service, focus, queue, restart recovery, shuffle and repeat. Verify headphone removal, interruptions and locked-screen playback.
4. **Theme engine** — implement the three editions, display modes, artwork extraction and readable fallback colours.
5. **Main destinations** — Home, Library, playlists, Search, persistent player and navigation. Benchmark 800+ tracks on a physical phone.
6. **Listening screens** — all player layouts, lyrics, queue, gestures, timing, captions and recovery.
7. **Android integration** — notifications, lock screen, widgets, floating controls and action synchronization.
8. **Audio** — EQ, profiles, effects, visualizers, file details and real-device audio comparison.
9. **Personalization** — Almanac, journal, cards, preferences, backups, onboarding and recovery states.
10. **Release candidate** — test upgrades, permissions, offline behaviour, process death, large fonts, TalkBack, contrast, reduced motion and battery use. Produce and install a signed test APK.

The first native milestone is an installable development build that requests access, lists real tracks, plays one and keeps playing with the screen locked.
