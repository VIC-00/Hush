import { displayTitle, displayArtist } from './library';
import React, { useEffect, useMemo, useState } from 'react';
import { Alert, FlatList, Pressable, Text, TextInput, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { playback, type Playback, type Song } from '../source/android/hush-library';
import type { palette, Edition } from './theme';

type Props = {
  edition: Edition;
  tracks: Song[];
  state: Playback;
  colors: ReturnType<typeof palette>;
  header: React.ReactNode;
  children: React.ReactNode;
};

export function Queue({ edition, tracks, state, colors, header, children }: Props) {
  const [items, setItems] = useState<string[]>([]);
  const [filter, setFilter] = useState('');
  const songs = useMemo(() => new Map(tracks.map(track => [track.uri, track])), [tracks]);
  useEffect(() => {
    let active = true;
    playback.queue().then(list => { if (active) setItems(list); })
      .catch(() => { if (active) Alert.alert('Could not load queue'); });
    return () => { active = false; };
  }, [state.count, state.shuffle]);
  const index = items.indexOf(state.uri ?? '');
  const rows = useMemo(() => items.map((uri, i) => ({ uri, i, song: songs.get(uri) }))
    .filter(({song}) => !filter || [song?.title, song?.artist, song?.album].join(' ').toLowerCase()
      .includes(filter.trim().toLowerCase())), [filter, items, songs]);

  async function edit(action: 'play' | 'remove', uri: string) {
    try {
      await playback.editQueue(action, uri);
      if (action === 'remove') setItems(old => old.filter(id => id !== uri));
    } catch {
      Alert.alert('Queue changed', 'Reopen the queue and try again.');
    }
  }
  const ink = {color: colors.ink};
  const muted = {color: colors.muted};
  return <>
    <View style={{flexDirection:'row', alignItems:'center', justifyContent:'space-between'}}>
      {header}
      <Text style={muted}>{index + 1} / {items.length}</Text>
    </View>
    <TextInput style={[ink, {minHeight: 50, fontSize: 17, borderBottomWidth: 1, borderColor: colors.rule}]}
      value={filter} onChangeText={setFilter} accessibilityLabel="Search queue"
      placeholder="Search queue" placeholderTextColor={colors.muted}/>
    <FlatList style={{flex:1}} key={!items.length ? 'loading' : filter ? 'filtered' : 'all'}
      data={rows} keyExtractor={row => row.uri}
      initialScrollIndex={!filter ? Math.max(0, index - 1) : 0}
      getItemLayout={(_, i) => ({length:70, offset:i * 70, index:i})}
      keyboardShouldPersistTaps="handled"
      ListEmptyComponent={<Text style={muted}>{filter ? 'No matches' : 'Loading queue…'}</Text>}
      renderItem={({item: {uri, song, i}}) =>
        <View style={{height:70, flexDirection:'row', alignItems:'center', borderBottomWidth:1,
          borderColor:colors.rule, borderRadius:edition === "Hybrid" ? 14 : 0, backgroundColor:i === index ? colors.selected : colors.paper}}>
          <Pressable style={{flex:1, flexDirection:'row', alignItems:'center', height:68}}
            accessibilityRole="button" disabled={!song} onPress={() => edit('play', uri)}>
            <Text style={[muted, {width:40}]}>{i === index ? '▶' : i + 1}</Text>
            <View style={{flex:1}}>
              <Text numberOfLines={1} style={[ink, {fontFamily:edition === 'Original' ? 'serif' : 'sans-serif', fontSize:16, fontWeight:'700'}]}>{song ? displayTitle(song) : 'Unavailable'}</Text>
              <Text numberOfLines={1} style={muted}>{song && displayArtist(song)}</Text>
            </View>
          </Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel="Remove from queue"
            onPress={() => edit('remove', uri)} style={{padding:12}}>
            <Ionicons name="remove-circle-outline" size={23} color={colors.muted}/>
          </Pressable>
        </View>}/>
    {children}
  </>;
}
