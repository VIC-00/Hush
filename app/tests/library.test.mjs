import { test } from 'node:test';
import assert from 'node:assert/strict';
import { browse, fairQueue, displayArtist, displayTitle } from '../.test-build/app/library.js';

const song = {
  artist: 'Céleste', album: 'Blue', filename: 'demo.mp3', folder: 'Music',
  year: 2025, volume: 'external_primary', durationMs: 1500, added: 2, title: 'Alpha'
};
const tracks = [
  song,
  {...song, volume: 'SD', title: 'Bravo', added: 4, year: 0},
  {...song, folder: 'Download', title: 'Charlie', artist: 'A', durationMs: 2000}
];

test('identical folder names on different volumes stay separate', () => {
  const folders = browse(tracks, 'Folders', '', '', 'Title');
  assert.equal(folders.groups.length, 3);
  const detail = browse(tracks, 'Folders', 'SD · Music', '', 'Title');
  assert.deepEqual(detail.songs, [tracks[1]]);
});
test('case and accent insensitive search also scopes group counts', () => {
  assert.deepEqual(browse(tracks, 'Albums', '', 'CELESTE', 'Title').groups, [['Blue', 2]]);
  assert.deepEqual(browse(tracks, 'Songs', '', 'download', 'Title').songs, [tracks[2]]);
  assert.deepEqual(browse(tracks, 'Years', 'Unknown year', '', 'Title').songs, [tracks[1]]);
});
test('queue order follows the selected sort without mutating the scan', () => {
  for (const [sort, first] of [['Newest',1], ['Longest',2], ['Artist',2], ['Title',0]]) {
    assert.equal(browse(tracks, 'Songs', '', '', sort).songs[0], tracks[first]);
  }
  assert.equal(tracks[0], song);
});

test('Fair Shuffle never repeats an entry and respects play counts and artist alternatives', () => {
  const pool = ['X','X','Y','Z'].map((artist,i) => ({artist,uri:String(i)}));
  for(let i=0;i<40;i++){
    const q=fairQueue(pool,{'3':2},'X');
    assert.equal(q[0].artist,'Y');
    assert.equal(q[3].artist,'Z');
    assert.equal(new Set(q).size,4);
  }
  assert.deepEqual(fairQueue([],{}),[]);
  assert.deepEqual(fairQueue([pool[0]],{},'X'),[pool[0]]);
});

test('filename fallback cleans display text without changing tags', () => {
  const song = {title:'bright_sky_official_video_1080p', artist:'<unknown>',filename:'original.mp3'};
  assert.equal(displayTitle(song),'bright sky');
  assert.equal(displayArtist(song),'Unknown artist');
  assert.equal(song.filename,'original.mp3');
  assert.equal(displayTitle({...song,title:'Sky, Blue'}),'Sky, Blue');
});
