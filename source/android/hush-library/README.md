# Hush Android library

Place this local module at modules/hush-library in an Expo Android app and rebuild the native development client. The HTML prototype and Expo Go cannot load this module.

Call scanPhone(true) from the music access button. Use scanPhone() on resume and refresh to avoid repeat permission prompts. Handle denial, permanent denial and unreadable volumes without wiping saved playlists. On success, use tracks as the library and uri as the playback key. The music field is a hint for filtering. Files misclassified by Android are included alongside recordings.

Call hideTrack(song) to exclude a URI from future scans. After a successful change refresh the library and filter the active queue, playlists and search by the visible URIs. Use hiddenTracks() and restoreTrack(uri) in settings. Hiding preserves the original file. A rebuilt media database or a moved file may change its URI.

This module queries indexed shared audio across mounted shared volumes. It does not crawl private folders, request write access or transfer music off the device.

Device checks should cover permission denial, Music and Downloads, removable storage, hidden track persistence across restart, restoring, and permission revocation during a scan.
