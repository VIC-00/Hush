import React, { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator, FlatList, Image, Linking, Modal, Pressable, ScrollView,
  StyleSheet, Text, TextInput, View, useWindowDimensions,
} from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import Ionicons from '@expo/vector-icons/Ionicons';
import { playback, type Song } from '../source/android/hush-library';
import { editions, palette, type Edition } from './theme';
import { usePlayer } from './usePlayer';

type Artwork = Awaited<ReturnType<typeof playback.artwork>>;
type IconName = React.ComponentProps<typeof Ionicons>['name'];
type Action = { icon: IconName; label: string; onPress: () => void; color?: string };

function clock(ms: number) {
  const seconds = Math.floor(ms / 1000);
  return Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0');
}

function artist(song: Song) {
  return song.artist && song.artist !== '<unknown>' ? song.artist : 'Unknown artist';
}

function Hush() {
  const { state, tracks, control, start, scan, scanning, access, notice } = usePlayer();
  const [saved] = useState(() => playback.appearance().split('-'));
  const [edition, setEdition] = useState<Edition>(editions.find(name => name === saved[0]) ?? 'Print');
  const [query, setQuery] = useState('');
  const [expanded, setExpanded] = useState(false);
  const [dark, setDark] = useState(saved[1] === 'dark');
  useEffect(() => {
    playback.setAppearance(edition + (dark ? '-dark' : '-light'));
  }, [edition, dark]);
  const [seekWidth, setSeekWidth] = useState(1);
  const [cover, setCover] = useState<Artwork>(null);
  const { width, height } = useWindowDimensions();
  const current = tracks.find(song => song.uri === state?.uri);
  const visible = useMemo(() => {
    const term = query.trim().toLowerCase();
    return term ? tracks.filter(song =>
      [song.title, song.artist, song.album].some(part => part.toLowerCase().includes(term))
    ) : tracks;
  }, [tracks, query]);

  useEffect(() => {
    let active = true;
    setCover(null);
    if (current && access === 'granted') {
      playback.artwork(current.uri).then(value => {
        if (active) setCover(value);
      }).catch(() => {});
    }
    return () => { active = false; };
  }, [current?.uri, current?.modified, current?.size, access]);

  const print = edition === 'Print';
  const hybrid = edition === 'Hybrid';
  const radius = print ? 0 : hybrid ? 22 : 6;
  const colors = palette(cover?.color ?? 0x95bdce, dark);
  const frame = { borderRadius: radius, borderColor: colors.ink, borderWidth: print ? 2 : 0 };
  const title = {
    fontFamily: edition === 'Original' ? 'serif' : 'sans-serif',
    fontStyle: edition === 'Original' ? 'italic' as const : 'normal' as const,
    fontWeight: print ? '900' as const : '700' as const,
    textTransform: print ? 'uppercase' as const : 'none' as const,
    letterSpacing: -1,
  };
  const iconButton = ({ icon, onPress, label, color }: Action) => (
    <Pressable accessibilityRole="button" accessibilityLabel={label}
      onPress={onPress} style={({ pressed }) => [styles.icon, pressed && styles.dim]}>
      <Ionicons name={icon} size={24} color={color ?? colors.ink} />
    </Pressable>
  );
  const playButton = (big: boolean) => {
    const pause = state?.ready && !state.error;
    return <Pressable accessibilityLabel={pause ? 'Pause' : 'Play'} accessibilityRole="button"
      style={[styles.icon, { backgroundColor: colors.key, borderRadius: print ? 0 : 40 },
        big && { width: 68, height: 68 }]} onPress={() => control('toggle')}>
      <Ionicons name={pause ? 'pause' : 'play'} color={colors.deck} size={big ? 32 : 22} />
    </Pressable>;
  };
  const transport = (big: boolean) => {
    const color = big ? colors.ink : 'white';
    return <>
      {iconButton({ icon: 'play-skip-back', label: 'Previous', color, onPress: () => control('previous') })}
      {playButton(big)}
      {iconButton({ icon: 'play-skip-forward', label: 'Next', color, onPress: () => control('next') })}
    </>;
  };
  const artwork = (size: number) => (
    <View style={[styles.center, frame, { width: size, height: size, backgroundColor: colors.deck, overflow: 'hidden' }]}>
      {cover ? <Image source={{ uri: cover.uri }} style={{ width: size, height: size }} /> :
        <Ionicons name="disc" size={size * .82} color={colors.key} />}
    </View>
  );
  const duration = state?.duration || current?.durationMs || 0;
  const position = state?.position ?? 0;
  const fraction = Math.min(1, position / Math.max(1, duration));
  const message = state?.error ? 'This file could not play. Try the next track or refresh.' : notice;
  const background = { backgroundColor: colors.paper };
  const ink = { color: colors.ink };
  const muted = { color: colors.muted };
  const request = () => access === 'settings' ? Linking.openSettings() : scan(true);

  return <SafeAreaView style={[styles.screen, background]}>
    <StatusBar style={dark ? 'light' : 'dark'} />
    <View style={styles.row}>
      <Text style={[styles.brand, ink]}>hush<Text style={{ color: colors.accent }}>.</Text></Text>
      <View style={styles.grow} />
      {iconButton({ icon: dark ? 'sunny-outline' : 'moon-outline', label: 'Switch brightness', onPress: () => setDark(!dark) })}
      {access === 'granted' && iconButton({ icon: 'refresh', label: 'Rescan library', onPress: () => scan() })}
    </View>
    <View style={[styles.row, { gap: 6, marginVertical: 12 }]}>
      {editions.map(name => <Pressable key={name} accessibilityRole="button"
        accessibilityState={{ selected: name === edition }} onPress={() => setEdition(name)}
        style={[styles.grow, styles.center, frame, { minHeight: 44, borderWidth: 1,
          backgroundColor: name === edition ? colors.ink : colors.paper }]}>
        <Text style={{ color: name === edition ? colors.paper : colors.ink, fontWeight: '700' }}>{name}</Text>
      </Pressable>)}
    </View>
    {message !== '' && <Text accessibilityLiveRegion="polite" style={[ink, styles.notice]}>{message}</Text>}
    {access !== 'granted' ? <ScrollView contentContainerStyle={styles.welcome}>
      {artwork(Math.min(205, width * .58))}
      <Text style={[title, ink, styles.headline]}>Your music,{ '\n' }your way.</Text>
      <Text style={[muted, styles.copy]}>Hush needs audio access to find and play music stored on your phone.</Text>
      {scanning ? <ActivityIndicator color={colors.ink} /> :
        <Pressable accessibilityRole="button" style={[styles.action, frame, { backgroundColor: colors.key }]} onPress={request}>
          <Text style={[styles.bold, { color: colors.deck }]}>{access === 'settings' ? 'Open app settings' : 'Find my music'}  ↗</Text>
        </Pressable>}
    </ScrollView> : <>
      <View style={styles.row}>
        <Text style={[title, ink, styles.heading]}>Library</Text>
        <View style={styles.grow} />
        <Text style={muted}>{visible.length} tracks</Text>
      </View>
      <View style={[styles.row, { borderColor: colors.rule, borderWidth: 1, borderRadius: radius, marginVertical: 12, paddingLeft: 12 }]}>
        <Ionicons name="search-outline" size={20} color={colors.accent} />
        <TextInput style={[styles.grow, styles.input, ink]} value={query} onChangeText={setQuery}
          placeholder="Songs, artists, albums" placeholderTextColor={colors.muted} accessibilityLabel="Search library" />
        {!!query && iconButton({ icon: 'close', label: 'Clear search', onPress: () => setQuery('') })}
      </View>
      <FlatList style={styles.grow} data={visible} keyExtractor={item => item.uri}
        onRefresh={() => scan()} refreshing={scanning} keyboardShouldPersistTaps="handled"
        ListEmptyComponent={<Text style={[styles.copy, muted]}>{scanning ? 'Reading music…' : tracks.length ?
          'No matches. Try a shorter title.' : 'No audio found. Add songs to your phone and pull down to refresh.'}</Text>}
        renderItem={({ item, index }) => {
          const selected = current?.uri === item.uri;
          return <Pressable accessibilityRole="button" onPress={() => {
            if (!selected) void start(visible, item.uri);
            setExpanded(true);
          }} style={({ pressed }) => [styles.row, styles.track, { borderColor: colors.rule,
            backgroundColor: selected ? colors.rule : 'transparent', borderRadius: hybrid ? 14 : 0 }, pressed && styles.dim]}>
            <Text style={[styles.number, muted]}>{selected ? '▶' : String(index + 1).padStart(2, '0')}</Text>
            <View style={styles.grow}>
              <Text numberOfLines={1} style={[styles.bold, ink]}>{item.title}</Text>
              <Text numberOfLines={1} style={muted}>{artist(item)} · {item.album}</Text>
            </View>
            <Text style={muted}>{clock(item.durationMs)}</Text>
          </Pressable>;
        }} />
      {current && <View style={[styles.row, frame, styles.mini, { backgroundColor: colors.deck }]}>
        <Pressable style={[styles.row, styles.grow]} accessibilityLabel="Open Now Playing" accessibilityRole="button" onPress={() => setExpanded(true)}>
          {artwork(42)}
          <View style={[styles.grow, { marginLeft: 9 }]}>
            <Text numberOfLines={1} style={[styles.bold, { color: 'white' }]}>{current.title}</Text>
            <Text numberOfLines={1} style={{ color: colors.key }}>{artist(current)}</Text>
          </View>
        </Pressable>
        {transport(false)}
      </View>}
      <Modal visible={expanded && !!current} animationType="slide" onRequestClose={() => setExpanded(false)}>
        {current && <SafeAreaView style={[styles.screen, background]}>
          <View style={[styles.row, styles.between]}>
            {iconButton({ icon: 'chevron-down', label: 'Minimize', onPress: () => setExpanded(false) })}
            <Text style={[styles.bold, ink]}>Now Playing</Text>
            {iconButton({ icon: 'stop-outline', label: 'Stop playback', onPress: () => { setExpanded(false); void control('stop'); } })}
          </View>
          <ScrollView contentContainerStyle={[{ flexGrow: 1, justifyContent: 'space-evenly', gap: 16 }]}>
            <View style={styles.center}>{artwork(Math.min(width - 48, height * .42))}</View>
            <View>
              <Text style={[title, ink, styles.heading]}>{current.title}</Text>
              <Text style={[muted, styles.copy]}>{artist(current)}</Text>
              {!!message && <Text style={ink}>{message}</Text>}
            </View>
            <View>
              <Pressable accessibilityRole="adjustable" accessibilityLabel="Playback position"
                accessibilityValue={{ min: 0, max: duration, now: Math.min(duration, position) }}
                accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
                onAccessibilityAction={event => control('seek', Math.min(duration, position + (event.nativeEvent.actionName === 'increment' ? 10000 : -10000)))}
                style={{ height: 44, justifyContent: 'center' }}
                onLayout={event => setSeekWidth(event.nativeEvent.layout.width)}
                onPress={event => control('seek', duration * event.nativeEvent.locationX / seekWidth)}>
                <View pointerEvents="none" style={{ height: 5, backgroundColor: colors.rule }}>
                  <View style={{ height: 5, width: `${fraction * 100}%`, backgroundColor: colors.accent }} />
                </View>
              </Pressable>
              <View style={[styles.row, styles.between]}><Text style={muted}>{clock(position)}</Text><Text style={muted}>{clock(duration)}</Text></View>
            </View>
            <View style={[styles.row, styles.between]}>
              {iconButton({ icon: 'shuffle', label: 'Shuffle', color: state?.shuffle ? colors.accent : colors.muted, onPress: () => control('shuffle') })}
              {transport(true)}
              {iconButton({ icon: 'repeat', label: 'Cycle repeat mode', color: state?.repeat ? colors.accent : colors.muted, onPress: () => control('repeat') })}
            </View>
            <Text style={[muted, { textAlign: 'center' }]}>{state?.shuffle ? 'Shuffle on' : 'In order'} · {['Repeat off', 'Repeat one', 'Repeat all'][state?.repeat ?? 0]}</Text>
          </ScrollView>
        </SafeAreaView>}
      </Modal>
    </>}
  </SafeAreaView>;
}

export default function App() {
  return <SafeAreaProvider><Hush /></SafeAreaProvider>;
}

const styles = StyleSheet.create({
  screen: { flex: 1, paddingHorizontal: 18, paddingVertical: 8 },
  row: { flexDirection: 'row', alignItems: 'center' },
  center: { alignItems: 'center', justifyContent: 'center' },
  between: { justifyContent: 'space-between' },
  grow: { flex: 1 },
  dim: { opacity: .6 },
  icon: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  brand: { fontFamily: 'serif', fontSize: 40, fontWeight: '900', fontStyle: 'italic', letterSpacing: -3 },
  headline: { fontSize: 42, lineHeight: 46, marginTop: 24 },
  heading: { fontSize: 32 },
  bold: { fontWeight: '700', fontSize: 16 },
  copy: { fontSize: 17, lineHeight: 24, marginVertical: 12 },
  input: { paddingHorizontal: 10, minHeight: 48, fontSize: 16 },
  number: { width: 40, fontVariant: ['tabular-nums'] },
  track: { minHeight: 66, padding: 7, gap: 5, borderBottomWidth: StyleSheet.hairlineWidth },
  mini: { padding: 8, marginTop: 8, minHeight: 70 },
  welcome: { flexGrow: 1, justifyContent: 'center', paddingVertical: 20 },
  action: { minHeight: 56, paddingHorizontal: 18, justifyContent: 'center', marginTop: 16 },
  notice: { paddingVertical: 8 },
});
