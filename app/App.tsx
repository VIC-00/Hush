import { Surface } from './Surface';
import { Destinations, pages, type Page } from './Destinations';
import { Queue } from './Queue';
import React, { useEffect, useMemo, useState, useCallback } from 'react';
import {
  Alert, BackHandler, ActivityIndicator, FlatList, Image, Keyboard, Linking, PanResponder, Modal, Pressable, ScrollView,
  StyleSheet, Switch, Text, TextInput, View, useWindowDimensions,
} from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import Ionicons from '@expo/vector-icons/Ionicons';
import { browse, displayTitle, categories, sorts, type Category, type Sort } from './library';
import { hiddenTracks, hideTrack, restoreTrack, playback, type Song } from '../source/android/hush-library';
import { editions, palette, modes, tones, hex, readAppearance, serialize, type Tone } from './theme';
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
  const [appearance, update] = useState(() => readAppearance(playback.appearance()));
  const {edition, mode, adaptive, tone} = appearance;
  const [settings, setSettings] = useState(false);
  const dark = mode !== 'Light';
  useEffect(() => { playback.setAppearance(serialize(appearance)); }, [appearance]);
  const [query, setQuery] = useState('');
  const [expanded, setExpanded] = useState(false);
  const [queueOpen, setQueueOpen] = useState(false);
  useEffect(() => {
    if (!state?.uri) {
      setQueueOpen(false);
      setExpanded(false);
    }
  }, [state?.uri]);
  const timer = () => Alert.alert('Sleep timer', 'Pause playback after…', [
    {text:'15 minutes', onPress: () => control('timer', 15)},
    {text:'30 minutes', onPress: () => control('timer', 30)},
    {text:state?.sleepMs ? 'Cancel timer' : '60 minutes', onPress: () => control('timer', state?.sleepMs ? 0 : 60)},
  ], {cancelable:true});
  const [seekWidth, setSeekWidth] = useState(1);
  const [loaded, setLoaded] = useState<{key: string; art: Artwork} | null>(null);
  const { width, height } = useWindowDimensions();
  const current = tracks.find(song => song.uri === state?.uri);
  const [history, navigate] = useState<Page[]>(['Home']);
  const page = history[history.length - 1];
  const go = useCallback((next: Page) => {
    Keyboard.dismiss();
    navigate(old => [...old.filter(p => p !== next), next]);
  }, []);
  const openPlayer = useCallback(() => setExpanded(true), []);
  const togglePlayer = useCallback(() => {void control("toggle");}, []);
  const gestures = useMemo(() => PanResponder.create({
    onMoveShouldSetPanResponder: (_,g) => Math.abs(g.dx)>14 || g.dy < -14,
    onPanResponderRelease: (_,g) => {
      if (g.dy < -32 && -g.dy > Math.abs(g.dx)) setExpanded(true);
      else if (Math.abs(g.dx)>44) void control(g.dx<0?'next':'previous');
    },
  }), []);
  const [category, setCategory] = useState<Category>('Songs');
  const [detail, setDetail] = useState('');
  const [sorting, setSorting] = useState(false);
  const [sort, setSort] = useState<Sort>('Title');
  const [hidden, setHidden] = useState<Awaited<ReturnType<typeof hiddenTracks>>>([]);
  const { songs: visible, groups, overview } = useMemo(
    () => browse(tracks, category, detail, query, sort), [tracks, category, detail, query, sort]);
  const isHidden = category === 'Hidden';
  useEffect(() => {
    if (access === 'granted') hiddenTracks().then(setHidden).catch(() => Alert.alert('Could not read hidden songs'));
  }, [access, tracks]);
  const navigation = React.useRef(history);
  navigation.current = history;
  useEffect(() => {
    const back = BackHandler.addEventListener('hardwareBackPress', () => {
      const history = navigation.current;
      const page = history[history.length-1];
      if (page === 'Library' && detail) setDetail('');
      else if (page === 'Library' && query) setQuery('');
      else if (page === 'Library' && category !== 'Songs') setCategory('Songs');
      else if (history.length > 1) navigate(old => old.slice(0,-1));
      else return false;
      return true;
    });
    return () => back.remove();
  }, [detail, category, query]);

  async function changeVisibility(uri: string, song?: Song) {
    try {
      const ok = song ? await hideTrack(song) : await restoreTrack(uri);
      if (!ok) throw Error();
      await scan();
      setHidden(await hiddenTracks());
    } catch {
      Alert.alert('Could not update library', 'Refresh and try again.');
    }
  }
  function confirmHide(song: Song) {
    Alert.alert('Hide this song?', song.title + '\n\nRemoves it from Hush and the queue. The file stays on your phone. Restore it from Hidden.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Hide', onPress: () => void changeVisibility(song.uri, song) },
    ]);
  }

  const coverKey = JSON.stringify([current?.uri, current?.modified, current?.size, access]);
  const cover = loaded?.key === coverKey ? loaded.art : null;
  useEffect(() => {
    let active = true;
    setLoaded(null);
    if (current && access === 'granted') {
      playback.artwork(current.uri).then(value => {
        if (active) setLoaded({key:coverKey, art:value});
      }).catch(() => {});
    }
    return () => { active = false; };
  }, [current?.uri, current?.modified, current?.size, access]);

  const print = edition === 'Print';
  const hybrid = edition === 'Hybrid';
  const radius = print ? 0 : hybrid ? 22 : 6;
  const colors = useMemo(() => palette(appearance, cover?.colors), [appearance, cover]);
  const shadow = print && <View pointerEvents="none" style={{position:'absolute', top:4, bottom:0,
    left:4, right:0, backgroundColor:colors.ink}}/>;
  const frame = { borderRadius: radius, borderColor: colors.ink, borderWidth: print ? 2 : 0 };
  const title = useMemo(() => ({
    fontFamily: edition === 'Original' ? 'serif' : 'sans-serif',
    fontStyle: edition === 'Original' ? 'italic' as const : 'normal' as const,
    fontWeight: print ? '900' as const : '700' as const,
    textTransform: print ? 'uppercase' as const : 'none' as const,
    letterSpacing: -1,
  }), [edition,print]);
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
      {iconButton({ icon: 'color-palette-outline', label: 'Appearance', onPress: () => setSettings(true) })}
      {access === 'granted' && iconButton({ icon: 'refresh', label: 'Rescan library', onPress: () => scan() })}
    </View>
    <Modal visible={settings} transparent animationType="slide" onRequestClose={() => setSettings(false)}>
      <View style={{flex:1, justifyContent:'flex-end', backgroundColor:'#0008'}}>
        <Pressable style={{flex:1}} accessibilityLabel="Dismiss appearance" onPress={() => setSettings(false)}/>
        <SafeAreaView edges={['bottom']} style={[background, {maxHeight:'90%', borderTopLeftRadius:radius,
          borderTopRightRadius:radius, borderTopWidth:2, borderColor:colors.ink}]}>
          <View style={[styles.row, styles.between, {paddingHorizontal:18, paddingTop:12}]}>
            <Text style={[title, ink, styles.heading]}>Appearance</Text>
            {iconButton({icon:'close', label:'Done', onPress:() => setSettings(false)})}
          </View>
          <ScrollView contentContainerStyle={{padding:18, gap:14}}>
            <View style={[frame, styles.row, {backgroundColor:colors.deck, padding:14, gap:12}]}>
              {artwork(58)}
              <View style={styles.grow}>
                <Text numberOfLines={1} style={[title, {color:'white', fontSize:22}]}>{current ? displayTitle(current) : 'hush.'}</Text>
                <Text style={{color:colors.key}}>{edition} · {mode}</Text>
              </View>
              <Ionicons name="musical-notes" size={24} color={colors.key}/>
            </View>
            <Text style={[styles.bold, ink]}>Edition</Text>
            <View style={[styles.row, {gap:8}]}>
              {editions.map(name => <Pressable key={name} accessibilityRole="radio" accessibilityLabel={name}
                accessibilityState={{checked:name === edition}} onPress={() => update({...appearance, edition:name})}
                style={[styles.grow, styles.center, {minHeight:64, borderWidth:name === edition ? 2 : 1,
                  borderColor:name === edition ? colors.ink : colors.rule, borderRadius:name === 'Hybrid' ? 20 : 0,
                  backgroundColor:name === edition ? colors.key : colors.surface}]}>
                <Text style={{fontFamily:name === 'Original' ? 'serif' : 'sans-serif',
                  fontStyle:name === 'Original' ? 'italic' : 'normal', fontWeight:name === 'Print' ? '900' : '700',
                  fontSize:16, color:name === edition ? colors.deck : colors.ink}}>
                  {name === 'Print' ? 'PRINT' : name}</Text>
              </Pressable>)}
            </View>
            <Text style={[styles.bold, ink]}>Display</Text>
            <View style={[styles.row, {gap:8}]}>
              {modes.map(name => <Pressable key={name} accessibilityRole="radio" accessibilityLabel={name}
                accessibilityState={{checked:name === mode}} onPress={() => update({...appearance, mode:name})}
                style={[styles.grow, styles.center, frame, {minHeight:48, borderWidth:1,
                  backgroundColor:name === mode ? colors.ink : colors.surface}]}>
                <Text style={{color:name === mode ? colors.paper : colors.ink, fontWeight:'700'}}>{name}</Text>
              </Pressable>)}
            </View>
            <View style={[styles.row, {gap:6, paddingTop:8}]}>
              <View style={styles.grow}>
                <Text style={[styles.bold, ink]}>Follow album colours</Text>
                <Text style={[muted, {marginTop:4}]}>{!adaptive ? 'Keep one colour across tracks.' :
                  cover?.colors.length ? 'Sampled from the current cover.' : 'Using your fallback colour.'}</Text>
              </View>
              <Switch accessibilityLabel="Follow album colours" value={adaptive}
                onValueChange={value => update({...appearance, adaptive:value})}
                trackColor={{false:colors.rule,true:colors.accent}} thumbColor={adaptive ? colors.paper : colors.muted}/>
            </View>
            {adaptive && !!cover?.colors.length && <View style={[styles.row, {overflow:'hidden', borderRadius:radius}]}>
              {cover.colors.map(value => <View key={value} style={{flex:1, height:24, backgroundColor:hex(value)}}/>)}
            </View>}
            <Text style={[styles.bold, ink]}>{adaptive ? 'Fallback' : 'Colour'} · {tone}</Text>
            <View style={[styles.row, styles.between]}>
              {(Object.keys(tones) as Tone[]).map(name => <Pressable key={name} accessibilityRole="radio"
                accessibilityState={{checked:tone === name}} accessibilityLabel={name} onPress={() => update({...appearance, tone:name})}
                style={[styles.grow, styles.center, {height:48}]}>
                <View style={[styles.center, {width:36, height:36, backgroundColor:hex(tones[name]),
                  borderRadius:print ? 0 : 18, borderWidth:tone === name ? 3 : 0, borderColor:colors.ink}]}>
                  {tone === name && <Ionicons name="checkmark" size={21} color="#101010"/>}
                </View>
              </Pressable>)}
            </View>
          </ScrollView>
        </SafeAreaView>
      </View>
    </Modal>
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
      <Destinations page={page} go={go} tracks={tracks} current={current} colors={colors} edition={edition}
        title={title} revision={state?.revision ?? 0} orderKey={[state?.count,state?.shuffle].join('-')}
        open={openPlayer} play={start}
        toggle={togglePlayer} playing={!!state?.ready}/>
      <View style={[styles.grow, page !== 'Library' && {display:'none'}]}>
      <View style={styles.row}>
        {!!detail && iconButton({icon: 'arrow-back', label: 'Back to ' + category, onPress: () => setDetail('')})}
        <Text numberOfLines={1} style={[title, ink, styles.heading, styles.grow, detail ? {fontSize: 22} : null]}>{detail || 'Library'}</Text>
        <Text style={muted}>{isHidden ? hidden.length : visible.length} {(isHidden ? hidden.length : visible.length) === 1 ? "track" : "tracks"}</Text>
        {!overview && !isHidden && iconButton({icon: 'swap-vertical', label: 'Sort by ' + sort,
          onPress: () => setSorting(true)})}
      </View>
      <View style={{height: 52}}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{gap: 7, alignItems: 'center'}}>
          {categories.map(name => <Pressable key={name} accessibilityRole="tab" accessibilityState={{selected: category === name}}
            onPress={() => {setCategory(name); setDetail(''); setQuery('');}}
            style={[styles.center, frame, {height: 44, paddingHorizontal: 14, borderWidth: print ? 2 : 1,
              backgroundColor: category === name ? colors.key : colors.paper}]}>
            <Text style={[styles.bold, {color: category === name ? colors.deck : colors.ink}]}>{name}</Text>
          </Pressable>)}
        </ScrollView>
      </View>
      {!isHidden && <View style={[styles.row, { backgroundColor:colors.surface, borderColor: print ? colors.ink : colors.rule, borderWidth: print ? 2 : 1, borderRadius: radius, marginVertical: 8, paddingLeft: 12 }]}>
        <Ionicons name="search-outline" size={20} color={colors.accent} />
        <TextInput style={[styles.grow, styles.input, ink]} value={query} onChangeText={setQuery}
          placeholder="Songs, artists, albums" selectionColor={colors.secondary} placeholderTextColor={colors.muted} accessibilityLabel="Search library" />
        {!!query && iconButton({ icon: 'close', label: 'Clear search', onPress: () => setQuery('') })}
      </View>}
      {isHidden ? <FlatList style={styles.grow} data={hidden} keyExtractor={item => item.uri}
        ListEmptyComponent={<Text style={[styles.copy, muted]}>No hidden songs. Use the eye beside a song to hide it here.</Text>}
        renderItem={({item}) => <View style={[styles.row, styles.track, {borderColor: colors.rule}]}>
          <Text numberOfLines={2} style={[styles.grow, styles.bold, ink]}>{item.label}</Text>
          <Pressable disabled={scanning} accessibilityRole="button" style={[styles.center, frame, {padding: 12, backgroundColor: colors.key}]}
            onPress={() => changeVisibility(item.uri)}><Text style={{color: colors.deck, fontWeight:'700'}}>Restore</Text></Pressable>
        </View>} /> : overview ? <FlatList key={category} style={styles.grow} data={groups} keyExtractor={item => item[0]}
        refreshing={scanning} onRefresh={() => scan()} keyboardShouldPersistTaps="handled"
        ListEmptyComponent={<Text style={[styles.copy, muted]}>{query ? 'No matches. Clear your search.' : 'No music found.'}</Text>}
        renderItem={({item: [label, count]}) => <Pressable accessibilityRole="button" onPress={() => setDetail(label)}
          style={[styles.row, styles.track, {borderColor: colors.rule, gap: 12}]}>
          <View style={[frame, styles.center, {width: 46, height: 46, backgroundColor: colors.key}]}>
            <Ionicons size={23} color={colors.deck} name={category === 'Albums' ? 'albums-outline' :
              category === 'Artists' ? 'mic-outline' : category === 'Years' ? 'calendar-outline' : 'folder-outline'}/>
          </View>
          <Text style={[styles.grow, styles.bold, ink]} numberOfLines={2}>{label}</Text>
          <Text style={muted}>{count}</Text><Ionicons name="chevron-forward" size={18} color={colors.muted}/>
        </Pressable>} /> : <FlatList key={category + detail + sort} style={styles.grow} data={visible} keyExtractor={item => item.uri}
        onRefresh={() => scan()} refreshing={scanning} keyboardShouldPersistTaps="handled"
        ListEmptyComponent={<Text style={[styles.copy, muted]}>{scanning ? 'Reading music…' : tracks.length ?
          'No matches. Try a shorter title.' : 'No audio found. Add songs to your phone and pull down to refresh.'}</Text>}
        renderItem={({ item, index }) => {
          const selected = current?.uri === item.uri;
          return <Pressable accessibilityRole="button" onPress={() => {
            if (!selected) void start(visible, item.uri);
            setExpanded(true);
          }} style={({ pressed }) => [styles.row, styles.track, { borderColor: colors.rule,
            backgroundColor: selected ? colors.selected : hybrid ? colors.surface : 'transparent',
            borderRadius: hybrid ? 14 : 0, marginVertical: hybrid ? 3 : 0,
            borderBottomWidth: print ? 1 : hybrid ? 0 : StyleSheet.hairlineWidth }, pressed && styles.dim]}>
            <Text style={[styles.number, muted]}>{selected ? '▶' : String(index + 1).padStart(2, '0')}</Text>
            <View style={styles.grow}>
              <Text numberOfLines={1} style={[styles.bold, ink]}>{item.title}</Text>
              <Text numberOfLines={1} style={muted}>{artist(item)} · {item.album}</Text>
            </View>
            <Text style={muted}>{clock(item.durationMs)}</Text>
            <Pressable disabled={scanning} accessibilityRole="button" accessibilityLabel={'Hide ' + item.title}
              style={styles.icon} onPress={() => confirmHide(item)}>
              <Ionicons name="eye-off-outline" size={19} color={colors.muted}/>
            </Pressable>
          </Pressable>;
        }} />}
      </View>
      {current && <View {...gestures.panHandlers} style={{marginTop:8}}>
        {shadow}
        <View style={[styles.row, frame, styles.mini, { marginTop:0, backgroundColor: colors.deck, marginRight:print ? 4 : 0, marginBottom:print ? 4 : 0 }]}>
        <Pressable style={[styles.row, styles.grow]} accessibilityLabel="Open Now Playing" accessibilityRole="button" onPress={() => setExpanded(true)}>
          {artwork(42)}
          <View style={[styles.grow, { marginLeft: 9 }]}>
            <Text numberOfLines={1} style={[styles.bold, { color: 'white' }]}>{displayTitle(current)}</Text>
            <Text numberOfLines={1} style={{ color: colors.key }}>{artist(current)}</Text>
          </View>
        </Pressable>
        {transport(false)}
        <View pointerEvents="none" style={{position:'absolute',bottom:3,left:10,right:10,height:3,backgroundColor:'#ffffff33'}}>
          <View style={{height:3,width:`${fraction*100}%`,backgroundColor:colors.key}}/>
        </View>
        </View>
      </View>}
      <View style={[styles.row,{marginTop:6,borderTopWidth:current?0:1,borderColor:colors.rule,paddingTop:3}]}>
        {pages.map((name,i)=>{
          const selected = name === page;
          const icons: IconName[] = ['home','library','albums','stats-chart','search'];
          return <Pressable key={name} accessibilityRole="tab" accessibilityLabel={'Go to '+name}
            accessibilityState={{selected}} onPress={()=>go(name)}
            style={[styles.center,styles.grow,{minHeight:54,gap:4,borderRadius:radius,
              backgroundColor:selected ? colors.key : 'transparent'}]}>
            <Ionicons name={selected ? icons[i] : (icons[i]+'-outline') as IconName} size={22}
              color={selected ? colors.deck : colors.muted}/>
            <Text numberOfLines={1} adjustsFontSizeToFit style={{fontSize:11,fontWeight:selected?'800':'500',
              color:selected?colors.deck:colors.muted}}>{name}</Text>
          </Pressable>;
        })}
      </View>
      <Modal visible={sorting} transparent animationType="fade" onRequestClose={() => setSorting(false)}>
        <Pressable style={{flex:1, justifyContent:'flex-end', backgroundColor:'#0007'}} onPress={() => setSorting(false)}>
          <SafeAreaView edges={['bottom']} style={[frame, background, {padding: 20}]}>
            <Text style={[title, ink, {fontSize: 26}]}>Sort songs</Text>
            {sorts.map(name => <Pressable key={name} accessibilityRole="button" onPress={() => {setSort(name); setSorting(false);}}
              style={[styles.row, styles.between, {minHeight: 52}]}>
              <Text style={[styles.bold, ink]}>{name}</Text>
              {sort === name && <Ionicons name="checkmark" size={24} color={colors.ink}/>}
            </Pressable>)}
          </SafeAreaView>
        </Pressable>
      </Modal>
      <Modal visible={expanded && !!current} animationType="slide" onRequestClose={() => queueOpen ? setQueueOpen(false) : setExpanded(false)}>
        {current && <SafeAreaView style={[styles.screen, background]}>
          {queueOpen && state ? <Queue tracks={tracks} state={state} colors={colors} edition={edition} header={<>
            {iconButton({icon:'arrow-back', label:'Back to player', onPress: () => setQueueOpen(false)})}
            <Text style={[title, ink, styles.heading]}>Queue</Text>
          </>}>
            <View style={[styles.row, frame, styles.mini, {backgroundColor:colors.deck}]}>
              <Text numberOfLines={1} style={[styles.grow, styles.bold, {color:'white'}]}>{displayTitle(current)}</Text>
              {transport(false)}
            </View>
          </Queue> : <>
          <View style={[styles.row, styles.between]}>
            {iconButton({ icon: 'chevron-down', label: 'Minimize', onPress: () => setExpanded(false) })}
            <Text style={[styles.bold, ink]}>Now Playing</Text>
            {iconButton({ icon: 'stop-outline', label: 'Stop and clear queue', onPress: () => Alert.alert('Stop and clear queue?', 'This also clears the saved queue.', [
              {text:'Cancel'}, {text:'Clear queue', onPress: () => control('stop')}
            ]) })}
          </View>
          <ScrollView contentContainerStyle={[{ flexGrow: 1, justifyContent: 'space-evenly', gap: 16 }]}>
            <View style={styles.center}>{artwork(Math.min(width - 48, height * .42))}</View>
            <View>
              <Text style={[title, ink, styles.heading]}>{displayTitle(current)}</Text>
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
              {iconButton({ icon: 'repeat', label: 'Cycle repeat mode', color: state?.repeat ? colors.secondary : colors.muted, onPress: () => control('repeat') })}
            </View>
            <Text style={[muted, { textAlign: 'center' }]}>{state?.shuffle ? 'Shuffle on' : 'In order'} · {['Repeat off', 'Repeat one', 'Repeat all'][state?.repeat ?? 0]}</Text>
            <View style={[styles.row, styles.between, {borderTopWidth: 1, borderColor: colors.rule}]}>
              <Pressable accessibilityRole="button" accessibilityLabel="Open queue" style={[styles.row, {minHeight:52, gap:8}]}
                onPress={() => setQueueOpen(true)}>
                <Ionicons name="list" size={23} color={colors.ink}/>
                <Text style={[styles.bold, ink]}>Queue · {state?.count}</Text>
              </Pressable>
              <Pressable accessibilityRole="button" accessibilityLabel="Sleep timer" style={[styles.row, {minHeight:52, gap:8}]} onPress={timer}>
                <Ionicons name="timer-outline" size={22} color={colors.ink}/>
                <Text style={[styles.bold, ink]}>{state?.sleepMs ? clock(state.sleepMs) : 'Sleep timer'}</Text>
              </Pressable>
            </View>
          </ScrollView>
          </>}
        </SafeAreaView>}
      </Modal>
    </>}
  </SafeAreaView>;
}

export default function App() {
  const [legacy, setLegacy] = useState(false);
  const fallback = useCallback(() => setLegacy(true), []);
  return <SafeAreaProvider>{legacy ? <Hush /> : <Surface fallback={fallback}/>}</SafeAreaProvider>;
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
