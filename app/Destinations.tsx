import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Alert, BackHandler, FlatList, Image, Pressable, ScrollView, StyleSheet, Text,
  TextInput, View, type TextStyle } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { LinearGradient } from 'expo-linear-gradient';
import { playback, type Song } from '../source/android/hush-library';
import { browse, displayArtist, displayTitle, fairQueue, type Counts } from './library';
import type { palette, Edition } from './theme';

export const pages = ['Home','Library','Playlists','Almanac','Search'] as const;
export type Page = typeof pages[number];
type List = { name: string; ids: string[] };
type Props = {
  page: Page; go: (page: Page) => void; tracks: Song[]; current?: Song;
  colors: ReturnType<typeof palette>; edition: Edition; title: TextStyle;
  revision: number; orderKey: string; open: () => void;
  play: (songs: Song[], uri: string, ordered?: boolean) => void;
  toggle: () => void; playing: boolean;
};

const artCache = new Map<string,string | null>();
function Sleeve({song, size, radius}: {song: Song; size: number; radius: number}) {
  const key = [song.uri, song.modified, song.size].join('|');
  const [, setLoaded] = useState('');
  useEffect(() => {
    let active = true;
    if (!artCache.has(key)) playback.artwork(song.uri).then(value => {
      if (artCache.size >= 64) artCache.delete(artCache.keys().next().value!);
      artCache.set(key, value?.uri ?? null);
      if (active) setLoaded(key);
    }).catch(() => {});
    return () => {active = false;};
  }, [key]);
  const uri = artCache.get(key);
  const hue = [...song.title].reduce((n, c) => (n * 31 + c.charCodeAt(0)) % 360, 0);
  return <View style={{width:size,height:size,borderRadius:radius,overflow:'hidden'}}>
    {uri ? <Image source={{uri}} style={StyleSheet.absoluteFill}/> :
      <LinearGradient colors={[`hsl(${hue},55%,65%)`,`hsl(${(hue+55)%360},52%,27%)`]}
        style={[StyleSheet.absoluteFill, s.center]}>
        <View style={[s.center,{width:size*.87,height:size*.87,borderRadius:size,backgroundColor:'#161618'}]}>
          {[.74,.62,.50].map(d => <View key={d} style={{position:'absolute',width:size*d,height:size*d,
            borderRadius:size,borderWidth:1,borderColor:'#ffffff21'}}/>)}
          <View style={[s.center,{width:size*.36,height:size*.36,borderRadius:size,backgroundColor:`hsl(${hue},70%,76%)`}]}>
            <Text style={{fontSize:size*.2,fontFamily:'serif',fontWeight:'900',fontStyle:'italic',color:'#171717'}}>h.</Text>
          </View>
        </View>
      </LinearGradient>}
  </View>;
}

export const Destinations = React.memo(function Destinations({page,go,tracks,current,colors:c,edition,title,revision,orderKey,open,play,toggle,playing}: Props) {
  const [counts, setCounts] = useState<Counts>({});
  const [order, setOrder] = useState<string[]>([]);
  const [tab, setTab] = useState('Rediscover');
  const [query, search] = useState('');
  const [lists, setLists] = useState<List[]>(() => JSON.parse(playback.playlists()));
  const [selected, select] = useState<number | null>(null);
  const [draft, edit] = useState<List | null>(null);
  const [needle, find] = useState('');
  const rail = useRef<FlatList<Song>>(null);
  const offset = useRef(0);
  const byId = useMemo(() => new Map(tracks.map(t => [t.uri,t])),[tracks]);
  useEffect(() => {
    let live = true;
    playback.counts().then(data => {if (live) setCounts(data);}).catch(() => {});
    return () => {live = false;};
  }, [revision]);
  useEffect(() => {
    let live = true;
    if (current) playback.queue().then(data => {if (live) setOrder(data);}).catch(() => {});
    else setOrder([]);
    return () => {live = false;};
  }, [orderKey, current?.uri]);
  const resolve = (ids: string[]) => ids.map(id => byId.get(id)).filter((song): song is Song => !!song);
  const rotation = useMemo(() => {
    const index = current ? order.indexOf(current.uri) : -1;
    if (index >= 0) return resolve([...order.slice(index), ...order.slice(0,index)]);
    return current ? [current, ...tracks.filter(t => t.uri !== current.uri)] : tracks;
  },[order,byId,current]);
  useEffect(() => {rail.current?.scrollToOffset({offset:0,animated:false}); offset.current=0;}, [current?.uri]);
  const ranked = useMemo(() => [...tracks].sort((a,b) =>
    (counts[b.uri] || 0) - (counts[a.uri] || 0) || b.added - a.added), [tracks,counts]);
  const heard = useMemo(() => ranked.filter(t => counts[t.uri]), [ranked]);
  const total = heard.reduce((sum,t) => sum + counts[t.uri],0);
  const pct = Math.round(heard.length * 100 / Math.max(1,tracks.length));
  const results = useMemo(() => browse(tracks,'Songs','',query,query ? 'Title':'Newest').songs,[tracks,query]);
  const choices = useMemo(() => browse(tracks,'Songs','',needle,'Title').songs,[tracks,needle]);
  const active = selected === null ? null : lists[selected];
  const listSongs = active ? resolve(active.ids) : [];
  const featured = current ?? rotation[0];
  const print = edition === 'Print';
  const radius = print ? 0 : edition === 'Hybrid' ? 20 : 5;
  const frame = {borderRadius:radius,borderWidth:print ? 2 : 0,borderColor:c.ink};
  const ink = {color:c.ink}, muted = {color:c.muted};
  const heading = [title,ink,{fontSize:30}];
  const block = [frame,{padding:15,backgroundColor:c.surface}];
  const hidden = {display:'none' as const};
  function back() {
    if (page === 'Playlists' && draft) {edit(null); find('');}
    else if (page === 'Playlists' && active) select(null);
    else if (page === 'Search' && query) search('');
    else return false;
    return true;
  }
  useEffect(() => {
    if (page !== 'Playlists' && page !== 'Search') return;
    const sub = BackHandler.addEventListener('hardwareBackPress',back);
    return () => sub.remove();
  },[page,draft,active,query]);
  function persist(next: List[]) {
    playback.savePlaylists(JSON.stringify(next));
    setLists(next);
    edit(null); find('');
  }
  function save() {
    if (!draft) return;
    const name = draft.name.trim();
    if (!name || lists.some((l,i) => i !== selected && l.name.toLowerCase() === name.toLowerCase())) {
      Alert.alert('Choose a unique playlist name'); return;
    }
    const next = [...lists], i = selected ?? lists.length;
    next[i] = {...draft,name};
    persist(next); select(i);
  }
  const button = (label:string, press:()=>void) => <Pressable accessibilityRole="button" onPress={press}
    style={[s.center,frame,{backgroundColor:c.key,minHeight:44,paddingHorizontal:13}]}>
    <Text style={{color:c.deck,fontWeight:'800'}}>{label}</Text></Pressable>;
  const input = (label:string,value:string,set:(q:string)=>void) => <View style={[s.row,frame,{backgroundColor:c.surface,paddingHorizontal:12,marginVertical:9}]}>
    <TextInput value={value} placeholder={label} accessibilityLabel={label} onChangeText={set}
      placeholderTextColor={c.muted} style={[ink,{flex:1,fontSize:16,minHeight:50}]}/>
    {!!value && <Pressable accessibilityLabel={'Clear '+label} onPress={()=>set('')} style={[s.center,{width:40,height:44}]}>
      <Ionicons name="close" size={20} color={c.ink}/></Pressable>}
  </View>;
  const songRow = (t:Song, pool:Song[], choose=false) => {
    const checked = choose && draft?.ids.includes(t.uri);
    return <Pressable key={t.uri} accessibilityRole={choose?'checkbox':'button'}
      accessibilityState={choose?{checked}:undefined}
      onPress={() => {
        if (choose && draft) edit({...draft,ids:checked ? draft.ids.filter(id=>id!==t.uri) : [...draft.ids,t.uri]});
        else play(pool,t.uri);
      }} style={[s.row,s.item,{borderColor:c.rule}]}>
      <Sleeve song={t} size={42} radius={Math.min(10,radius)}/>
      <View style={s.grow}><Text numberOfLines={1} style={[s.bold,ink]}>{displayTitle(t)}</Text>
        <Text numberOfLines={1} style={muted}>{displayArtist(t)}</Text></View>
      {choose ? <Ionicons name={checked?'checkmark-circle':'ellipse-outline'} color={c.accent} size={23}/> :
        <Text style={muted}>{counts[t.uri] ? counts[t.uri]+' plays' : '↗'}</Text>}
    </Pressable>;
  };
  const listRow = (l:List,i:number) => <Pressable key={l.name} style={[s.row,s.item,{borderColor:c.rule}]}
    onPress={() => {edit(null); find(''); select(i); go('Playlists');}}>
    <Ionicons name="albums-outline" size={23} color={c.accent}/>
    <Text numberOfLines={1} style={[s.grow,s.bold,ink]}>{l.name}</Text>
    <Text style={muted}>{resolve(l.ids).length} tracks  ›</Text></Pressable>;
  const slide = (by:number) => rail.current?.scrollToOffset({offset:Math.max(0,offset.current+by*112),animated:true});
  const picks = (tab==='Rediscover' ? [...ranked].reverse() : heard.filter(t=>counts[t.uri]>1))
    .filter(t=>t.uri!==current?.uri).slice(0,4);
  return <>
    <ScrollView style={page==='Home'?s.grow:hidden} contentContainerStyle={{gap:15,paddingVertical:8}} showsVerticalScrollIndicator={false}>
      {featured ? <>
        <Pressable accessibilityRole="button" accessibilityLabel={current?'View current track':'Play featured song'}
          onPress={()=>current?open():play(tracks,featured.uri)} style={[frame,{overflow:'hidden',backgroundColor:c.deck,height:174}]}>
          <View style={{position:'absolute',right:0,top:-9}}><Sleeve song={featured} size={192} radius={0}/></View>
          <LinearGradient colors={[c.deck,c.deck+'ee',c.deck+'21']} locations={[0,.49,1]} start={{x:0,y:0}} end={{x:1,y:.2}}
            style={[StyleSheet.absoluteFill,{padding:17,justifyContent:'space-between'}]}>
            <Text style={[s.label,{color:c.key}]}>{current ? playing ? 'NOW PLAYING' : 'RESUME' : 'FROM YOUR LIBRARY'}</Text>
            <Text numberOfLines={2} style={[title,{fontSize:displayTitle(featured).length > 25 ? 22 : 27,lineHeight:30,color:'white',width:'70%'}]}>{displayTitle(featured)}</Text>
            <Text numberOfLines={1} style={{color:'white',width:'70%'}}>{displayArtist(featured)}</Text>
          </LinearGradient>
          <Pressable accessibilityRole="button" accessibilityLabel="Play or pause featured song"
            onPress={()=>current?toggle():play(tracks,featured.uri)} style={[s.center,{position:'absolute',right:12,bottom:12,width:50,height:50,borderRadius:print?0:25,backgroundColor:c.key}]}>
            <Ionicons name={playing?'pause':'play'} size={24} color={c.deck}/>
          </Pressable>
        </Pressable>
        <View>
          <View style={[s.row,{marginBottom:6}]}>
            <Text style={[title,ink,s.grow,{fontSize:23}]}>In rotation</Text>
            {[-1,1].map(n=><Pressable key={n} accessibilityLabel={n<0?'Earlier':'Later'} onPress={()=>slide(n)}
              style={[s.center,{width:42,height:44}]}><Ionicons name={n<0?'chevron-back':'chevron-forward'} color={c.ink} size={21}/></Pressable>)}
          </View>
          <FlatList ref={rail} horizontal data={rotation} keyExtractor={t=>t.uri} initialNumToRender={4} windowSize={3}
            onScroll={e=>{offset.current=e.nativeEvent.contentOffset.x;}} scrollEventThrottle={120}
            showsHorizontalScrollIndicator={false} snapToInterval={112} decelerationRate="fast"
            renderItem={({item})=><Pressable style={{width:112}} onPress={()=>{
              if (item.uri===current?.uri) open();
              else if (order.includes(item.uri)) playback.editQueue('play',item.uri).catch(()=>Alert.alert('Queue changed'));
              else play(rotation,item.uri);
            }}><Sleeve song={item} size={102} radius={radius}/>
              <Text numberOfLines={1} style={[ink,{fontSize:13,fontWeight:'700',marginTop:6,width:102}]}>{displayTitle(item)}</Text>
            </Pressable>}/>
        </View>
        <Pressable accessibilityLabel="Fair Shuffle" accessibilityRole="button" onPress={()=>{
          const pool=fairQueue(tracks,counts,current?.artist);
          if (pool.length) play(pool,pool[0].uri,true);
        }} style={[block,s.row]}>
          <Text style={[title,{fontSize:24,color:c.accent}]}>{pct}%</Text>
          <View style={s.grow}><Text style={[ink,s.bold]}>Fair Shuffle</Text>
            <Text style={[muted,{fontSize:12}]}>{heard.length} of {tracks.length} played</Text></View>
          <Ionicons name="shuffle" size={26} color={c.ink}/>
        </Pressable>
        <View style={[s.row,{justifyContent:'space-between'}]}>
          {['Rediscover','On repeat','Playlists'].map(name=><Pressable key={name} onPress={()=>setTab(name)}
            accessibilityRole="tab" accessibilityState={{selected:tab===name}} style={[s.center,{minHeight:44,borderBottomWidth:3,borderColor:tab===name?c.accent:'transparent'}]}>
            <Text style={[s.bold,tab===name?ink:muted]}>{name}</Text></Pressable>)}
        </View>
        {tab==='Playlists' ? <>{lists.map(listRow)}{button('Open playlists',()=>go('Playlists'))}</> :
          picks.length ? <View>{picks.map(t=>songRow(t,picks))}</View> : <Text style={muted}>Songs you return to will appear here.</Text>}
      </> : <View style={block}><Text style={heading}>Your library starts here.</Text>
        {button('Open Library',()=>go('Library'))}</View>}
    </ScrollView>
    <View style={page==='Search'?s.grow:hidden}>
      <Text style={heading}>Search</Text>
      {input('Songs, artists, albums, folders',query,search)}
      <FlatList keyboardShouldPersistTaps="handled" data={results} keyExtractor={t=>t.uri}
        ListHeaderComponent={<>
          {query ? lists.map((l,i)=>l.name.toLowerCase().includes(query.trim().toLowerCase())?listRow(l,i):null) : null}
          <Text style={[muted,s.label,{marginVertical:12}]}>{query ? results.length+' TRACKS' : 'RECENTLY ADDED'}</Text>
        </>}
        ListEmptyComponent={<Text style={muted}>No songs found. Try another title or artist.</Text>}
        renderItem={({item})=>songRow(item,results)}/>
    </View>
    <View style={page==='Playlists'?s.grow:hidden}>
      <View style={s.row}>
        {(draft || active) && <Pressable accessibilityLabel="Back to playlists" onPress={back} style={[s.center,{height:48,width:36}]}>
          <Ionicons name="arrow-back" size={23} color={c.ink}/></Pressable>}
        <Text numberOfLines={1} style={[heading,s.grow]}>{draft ? active?'Edit playlist':'New playlist' : active?.name ?? 'Playlists'}</Text>
        {draft ? button('Save',save) : active ? button('Edit',()=>edit(active)) : button('+ New',()=>edit({name:'',ids:[]}))}
      </View>
      {draft ? <>
        {input('Playlist name',draft.name,name=>edit({...draft,name}))}
        {input('Find songs',needle,find)}
        <Text style={muted}>{draft.ids.length} selected</Text>
        <FlatList data={choices} keyboardShouldPersistTaps="handled" keyExtractor={t=>t.uri}
          renderItem={({item})=>songRow(item,choices,true)}/>
      </> : active ? <>
        <View style={[s.row,{marginVertical:10}]}>
          {!!listSongs.length && button('Play all',()=>play(listSongs,listSongs[0].uri,true))}
          {button('Delete playlist',()=>Alert.alert('Delete playlist?', 'Your music files will stay on this device.',[
            {text:'Cancel'}, {text:'Delete',onPress:()=>{persist(lists.filter(l=>l!==active));select(null);}}
          ]))}
        </View>
        <FlatList data={listSongs} keyExtractor={t=>t.uri} renderItem={({item})=>songRow(item,listSongs)}
          ListEmptyComponent={<Text style={muted}>No available songs. Tap Edit to add music.</Text>}/>
      </> : <ScrollView>{lists.length ? lists.map(listRow) :
        <View style={[block,{gap:15,marginTop:22}]}>
          <Ionicons name="albums-outline" color={c.accent} size={48}/>
          <Text style={[title,ink,{fontSize:24}]}>Your first playlist</Text>
          <Text style={muted}>Tap + New to name a playlist and pick songs from your phone.</Text>
        </View>}</ScrollView>}
    </View>
    <ScrollView style={page==='Almanac'?s.grow:hidden} contentContainerStyle={{gap:16}}>
      <Text style={heading}>Almanac</Text>
      <View style={[block,{gap:9}]}>
        <Text style={[s.label,muted]}>LIBRARY COVERAGE</Text>
        <Text style={[title,ink,{fontSize:54}]}>{pct}%</Text>
        <View style={{height:8, backgroundColor:c.rule}}><View style={{height:8,width:`${pct}%`,backgroundColor:c.accent}}/></View>
        <Text style={ink}>{heard.length} of {tracks.length} tracks · {total} playback starts</Text>
      </View>
      <Text style={[title,ink,{fontSize:24}]}>Most played</Text>
      {heard.length ? <View>{heard.slice(0,10).map(t=>songRow(t,heard))}</View> :
        <Text style={muted}>Play a song to start your listening history on this device.</Text>}
      {button('Search your music',()=>{search('');go('Search');})}
    </ScrollView>
  </>;
});

const s=StyleSheet.create({
  grow:{flex:1}, row:{flexDirection:'row',alignItems:'center',gap:10},
  center:{alignItems:'center',justifyContent:'center'},
  bold:{fontSize:15,fontWeight:'700'}, label:{fontSize:11,fontWeight:'800',letterSpacing:1.5},
  item:{minHeight:64,borderBottomWidth:StyleSheet.hairlineWidth,paddingVertical:7},
});
