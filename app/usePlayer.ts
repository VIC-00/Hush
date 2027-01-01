import { readLibrary } from './startup';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { playback, type Playback, type Song } from '../source/android/hush-library';

type Access = 'checking' | 'request' | 'settings' | 'granted';

export function usePlayer() {
  const [tracks, setTracks] = useState<Song[]>([]);
  const [state, setState] = useState<Playback | null>(null);
  const [access, setAccess] = useState<Access>('checking');
  const [scanning, setScanning] = useState(false);
  const [notice, setNotice] = useState('');
  const busy = useRef(false);

  const scan = useCallback(async (request = false) => {
    if (busy.current) return;
    busy.current = true;
    setScanning(true);
    setNotice('');
    try {
      const result = await readLibrary(request);
      if (result.status !== 'ready') {
        setTracks([]);
        setAccess(previous => result.status === 'never_ask_again' ||
          (!request && previous === 'settings') ? 'settings' : 'request');
        return;
      }
      setAccess('granted');
      setTracks(result.tracks);
      if (result.unreadableVolumes.length) {
        setNotice('Some storage is unavailable. Reconnect it and refresh.');
      }
    } catch {
      setAccess(previous => previous === 'granted' ? previous : 'request');
      setNotice('Could not read music. Check your audio access and retry.');
    } finally {
      busy.current = false;
      setScanning(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    let timer: ReturnType<typeof setTimeout>;
    let running = false;
    let connecting = true;
    async function poll() {
      if (!active || running) return;
      running = true;
      try {
        const scanningAtStart = busy.current;
        const next = await playback.playerState();
        // The first scan must resolve saved URIs before exposing a queue.
        if (connecting && (scanningAtStart || busy.current)) return;
        connecting = !next;
        if (active) setState(next);
      } catch {
        if (active) setState(null);
      } finally {
        running = false;
        if (active) timer = setTimeout(poll, connecting ? 50 : 500);
      }
    }
    void scan();
    void poll();
    const subscription = AppState.addEventListener('change', status => {
      // Android can publish an initial active event after the first scan.
      // Only a real return from the background needs another permission check.
      const nextActive = status === 'active';
      if (nextActive === active) return;
      active = nextActive;
      clearTimeout(timer);
      if (active) {
        void scan();
        void poll();
      }
    });
    return () => {
      active = false;
      clearTimeout(timer);
      subscription.remove();
    };
  }, [scan]);

  const send = useCallback(async (operation: Promise<void>) => {
    try {
      setNotice('');
      await operation;
      setState(await playback.playerState());
    } catch {
      setNotice('Could not play this track. Refresh the library and try again.');
    }
  }, []);
  const start = useCallback((songs: Song[], uri: string, ordered = false) => send(playback.playQueue(songs.map(song => song.uri), uri, ordered)), [send]);
  const control = useCallback((action: Parameters<typeof playback.control>[0], value = 0) =>
    send(playback.control(action, value)), [send]);
  return { tracks, access, state, scanning, scan, control, start, notice };
}
