import { PermissionsAndroid, Platform } from 'react-native'
import { requireNativeModule } from 'expo-modules-core'

export type Song = {
  uri: string
  filename: string
  volume: string
  folder: string
  year: number
  added: number
  title: string
  artist: string
  album: string
  durationMs: number
  size: number
  modified?: number
  music: boolean
}
type Scan = { tracks: Song[], unreadableVolumes: string[] }
type Scanner = {
  scan(): Promise<Scan>
  hide(uri: string, label: string): Promise<boolean>
  restore(uri: string): Promise<boolean>
  hidden(): Promise<Array<{uri: string, label: string}>>
}
function scanner() {
  if (Platform.OS !== 'android') throw new Error('Android only')
  return requireNativeModule<Scanner>('HushLibrary')
}
export async function scanPhone(requestAccess = false) {
  const module = scanner()
  const api = Number(Platform.Version)
  const permission = api >= 33 ? PermissionsAndroid.PERMISSIONS.READ_MEDIA_AUDIO
    : PermissionsAndroid.PERMISSIONS.READ_EXTERNAL_STORAGE
  if (!(await PermissionsAndroid.check(permission))) {
    if (!requestAccess) return {status: 'permission-required'} as const
    const status = await PermissionsAndroid.request(permission)
    if (status !== PermissionsAndroid.RESULTS.GRANTED) return {status} as const
  }
  return {status: 'ready', ...await module.scan()} as const
}
export const hideTrack = (song: Song) => scanner().hide(song.uri, song.title)
export const hiddenTracks = () => scanner().hidden()
export const restoreTrack = (uri: string) => scanner().restore(uri)

export type Playback = {
  uri: string | null
  count: number
  revision: number
  sleepMs: number
  playing: boolean
  buffering?: boolean
  ready: boolean
  shuffle: boolean
  repeat: number
  position: number
  duration: number
  error: string | null
}

type Command = 'toggle' | 'previous' | 'next' | 'seek' | 'repeat' | 'shuffle' | 'stop' | 'timer'

type Player = {
  playlists(): string
  savePlaylists(json: string): void
  counts(): Promise<Record<string, number>>
  appearance(): string
  setAppearance(value: string): void
  playerState(): Promise<Playback | null>
  queue(): Promise<string[]>
  editQueue(action: 'play' | 'remove', uri: string): Promise<void>
  playQueue(uris: string[], start: string, ordered: boolean): Promise<void>
  control(command: Command, value: number): Promise<void>
  artwork(uri: string): Promise<{ uri: string; colors: number[] } | null>
}

export const playback = requireNativeModule<Player>('HushLibrary')
