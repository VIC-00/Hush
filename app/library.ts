import type { Song } from '../source/android/hush-library';

export const categories = ['Songs', 'Albums', 'Artists', 'Folders', 'Years', 'Hidden'] as const;
export type Category = typeof categories[number];
export const sorts = ['Title', 'Artist', 'Newest', 'Longest'] as const;
export type Sort = typeof sorts[number];

const fold = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
const order = new Intl.Collator(undefined, { sensitivity: 'base' });

export function browse(tracks: Song[], category: Category, detail: string, query: string, sort: Sort) {
  const grouped = category !== 'Songs' && category !== 'Hidden';
  const groups = new Map<string, number>();
  const term = fold(query.trim());
  const songs = tracks.filter(song => {
    const group = category === 'Folders' ?
      (song.volume === 'external_primary' ? 'Phone' : song.volume) + ' · ' + song.folder :
      category === 'Years' ? String(song.year || 'Unknown year') :
      category === 'Albums' ? song.album || 'Unknown album' :
      !song.artist || song.artist === '<unknown>' ? 'Unknown artist' : song.artist;
    if (detail && group !== detail) return false;
    if (term && !fold([song.title, song.artist, song.album, song.folder, song.filename, song.year, group].join(' ')).includes(term)) return false;
    if (grouped) groups.set(group, (groups.get(group) || 0) + 1);
    return true;
  });
  songs.sort((a,b) => (sort === 'Newest' ? b.added - a.added :
    sort === 'Longest' ? b.durationMs - a.durationMs :
    sort === 'Artist' ? order.compare(a.artist,b.artist) : 0) || order.compare(a.title,b.title));
  return { songs, groups: [...groups].sort(([a],[b]) => order.compare(a,b)), overview: grouped && !detail };
}

export type Counts = Record<string, number>;

// Each round contains the least-played tracks first, without replacement.
export function fairQueue(tracks: Song[], counts: Counts, previous = '') {
  const rounds = new Map<number, Song[]>();
  for (const song of tracks) {
    const n = counts[song.uri] ?? 0;
    if (!rounds.has(n)) rounds.set(n, []);
    rounds.get(n)!.push(song);
  }
  const result: Song[] = [];
  for (const n of [...rounds.keys()].sort((a,b) => a-b)) {
    const pool = rounds.get(n)!;
    while (pool.length) {
      let i = Math.floor(Math.random() * pool.length);
      if (pool[i].artist === previous) {
        const other = pool.findIndex(s => s.artist !== previous);
        if (other >= 0) i = other;
      }
      const song = pool[i];
      previous = song.artist;
      result.push(song);
      pool[i] = pool[pool.length-1];
      pool.pop();
    }
  }
  return result;
}

// Format filename-derived labels only. Keep tags, filenames and playback URIs untouched.
export function displayTitle(song: Pick<Song,'title'|'filename'>) {
  const title = song.title.trim() || song.filename;
  if (!title.includes('_') && title !== song.filename) return title;
  const readable = title.replace(/\.(mp3|m4a|ogg|wav|flac|opus|aac)$/i, '')
    .replace(/_+/g, ' ').replace(/\s+/g,' ').trim();
  return readable.replace(/\s+[(\[]?official (music )?(video|audio)\b.*$/i,'').trim() || readable || title;
}

export function displayArtist(song: Pick<Song,'artist'>) {
  return song.artist.trim() && song.artist !== '<unknown>' ? song.artist : 'Unknown artist';
}
