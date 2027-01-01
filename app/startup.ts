import { playback, scanPhone } from '../source/android/hush-library';

// Start connecting before the first render. Never request access on launch.
// The normal player poll still resolves saved queue URIs after the scan.
void playback.playerState().catch(() => null);
let initial: Promise<Awaited<ReturnType<typeof scanPhone>> | null> | undefined =
  scanPhone(false).catch(() => null);

export async function readLibrary(request: boolean) {
  const pending = initial;
  initial = undefined;
  if (pending && !request) {
    const result = await pending;
    if (result) return result;
  }
  return scanPhone(request);
}
