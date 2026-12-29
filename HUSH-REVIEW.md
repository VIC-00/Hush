# Hush pre-development review

**Baseline** — [Integrated prototype](UIs/Hush-Final.html) · [Master specification](HUSH-SPEC.md)

The browser prototype is ready for native implementation planning. The checks below used an isolated Chromium profile on Linux. Viewport dimensions are CSS pixels. Android hardware and system behaviour remain to be verified.

## Results

| Check | Observed result |
|---|---|
| First run | Completed the six-song simulated scan, selected Hybrid and Fair Shuffle, chose Blush, and opened Now Playing. Silent demo preserved the selected track. |
| Layout matrix | Checked 320×568, 390×844 and 430×932 across Original, Hybrid and Print in light, dark and AMOLED. The final pass found zero out-of-bounds results for main navigation, miniplayer, full lyrics pane and play button across all five layouts after transitions settled. |
| Visual inspection | Inspected Home, Now Playing, full lyrics, EQ and Almanac at 360×740 and Library at compact and large sizes. Print's inactive Search icon and Library Tools control needed stronger contrast in AMOLED. Verified the corrected foreground colours at 320×568. |
| Navigation | Home, Library, Playlists, Almanac and Search retained the player and selected the correct destination. Stories and Cards hide the dock. Back collapsed full lyrics to split, dismissed Search filters and returned from an artist to the artist list. |
| Gestures | Browser touch events expanded the miniplayer on upward swipe, advanced one song on a left artwork swipe and minimized the player on a downward swipe. |
| Library scale | Loaded six sample entries plus 800 synthetic metadata rows in memory. Library rendered 806, alphabetical jumping changed the scroll position, and Library filtering and Search both found the last entry, ID 805. This establishes functional coverage. Native scan speed, frame rate, memory and startup time require measurement. |
| Playback UI | Switched all five layouts, selected Line, Segments and Waveform, sought to 30 seconds and checked the slider. Opened all three queue heights. Original theme, segmented progress and track selection survived reload. |
| Lyrics and audio | Verified four timed sample lines and the selected song header. Opened all six Audio Studio sections and checked ten parametric sliders. The separate Audio Studio test used a muted WAV test signal and confirmed playback clock movement. Listening quality, DSP accuracy and Bluetooth remain unverified. |
| Almanac | Opened the sample year, charts, calendar, habits, library, recap, stories and cards. Verified a 1080-pixel-wide card canvas. Native sharing and saved file handling need device checks. |
| Empty states | All eleven previews displayed a primary action. Exercised the missing-results action through Settings into Search. The separate onboarding walkthrough exercised the remaining recovery buttons. |
| Android previews | Notifications and Android surfaces opened from Settings inside the integrated HTML. They are interactive simulations with separate sample state. |
| Colour | Tested 1,000 grayscale and mixed palettes in three display modes, seven foreground and background pairs each. All 21,000 comparisons reached at least 4.60:1. Pairs were ink, muted, accent and secondary on paper, pale and key on deck, and deep on key. This checks palette generation only. |
| Accessibility | Checked reduced-motion rendering and inspected layout after motion completed. A complete focus-order, large-text, screen-reader and contrast audit remains open. |
| Runtime | The final matrix and touch runs reported no uncaught JavaScript exceptions. |

## Corrections made

- Guarded the onboarding dialog against reopening during a scan and stopped scan timers when the progress view disappears.
- Corrected Print's dark-mode Search and Tools foreground colours.
- Tightened the compact player, kept the bottom dock outside scrolling content, and preserved independent scrolling in full lyrics.
- Added explicit focus outlines and browser reduced-motion rules. Consolidated the 4×1 single-row widget choice.
- Kept sample Almanac history in memory, separate from personal listening records.

## Android follow-up

Test permission denial and revocation, moved files, unmounted storage, system Back and edge gestures, persistent playback, audio focus, process recreation, notification actions, widget resizing and overlay behaviour. Exercise offline and empty flows with real data. Run TalkBack and font scaling, inspect light and dark artwork under real display settings, and benchmark the 800-song library on target hardware. See the [implementation sequence](HUSH-SPEC.md#delivery-sequence-and-acceptance).
