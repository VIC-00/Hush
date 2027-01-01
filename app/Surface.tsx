import React, {useCallback, useEffect, useMemo, useState} from 'react';
import {BackHandler, Linking, type NativeSyntheticEvent, type ViewProps} from 'react-native';
import {SafeAreaView,useSafeAreaInsets} from 'react-native-safe-area-context';
import {StatusBar} from 'expo-status-bar';
import {requireNativeViewManager} from 'expo-modules-core';
import {playback} from '../source/android/hush-library';
import {usePlayer} from './usePlayer';
import {displayArtist, displayTitle} from './library';
import {readAppearance} from './theme';

type Action = {action:string; paper?:string; dark?:boolean};
const NativeSurface = requireNativeViewManager<ViewProps & {
  catalog:string; snapshot:string; backSignal:number;
  onAction:(event:NativeSyntheticEvent<Action>)=>void;
}>('HushLibrary');

export function Surface({fallback}:{fallback:()=>void}) {
  const {top} = useSafeAreaInsets();
  const {tracks,access,scan,state} = usePlayer();
  const [back, signal] = useState(0);
  const [ready, loaded] = useState(false);
  const [theme,setTheme] = useState({paper:'#f5f1e9',dark:false});
  const canRender = access !== 'checking' && (ready || access !== 'granted' || !!state);
  const catalog = useMemo(()=>canRender ? JSON.stringify({
    access,top, appearance:readAppearance(playback.appearance()),
    lists:JSON.parse(playback.playlists()),
    tracks:tracks.map(t=>({
      uri:t.uri,filename:t.filename,title:displayTitle(t),artist:displayArtist(t),
      folder:t.folder,album:t.album,year:t.year,added:t.added,size:t.size,
      modified:t.modified,durationMs:t.durationMs
    })),
  }) : '', [tracks,access,canRender,top]);
  const onAction = useCallback(({nativeEvent:e}:NativeSyntheticEvent<Action>)=>{
    switch(e.action){
      case 'exit': BackHandler.exitApp(); break;
      case 'scan': void scan(); break;
      case 'access': if(access==='settings') void Linking.openSettings(); else void scan(true); break;
      case 'theme': if(e.paper?.startsWith('rgb')) setTheme({paper:e.paper,dark:!!e.dark}); break;
      case 'loaded': loaded(true); break;
      case 'failure': fallback(); break;
    }
  },[access,scan,fallback]);
  useEffect(()=>{
    if(ready || !canRender)return;
    const timeout=setTimeout(fallback,15000);
    return ()=>clearTimeout(timeout);
  },[ready,canRender,fallback]);
  useEffect(()=>{
    const sub=BackHandler.addEventListener('hardwareBackPress',()=>{
      if (!ready) return false;
      signal(n=>n+1);
      return true;
    });
    return ()=>sub.remove();
  },[ready]);
  return <SafeAreaView edges={['left','right']} style={{flex:1,backgroundColor:ready ? theme.paper : '#141414'}}>
    <StatusBar hidden style={theme.dark?'light':'dark'}/>
    <NativeSurface style={{flex:1}} catalog={catalog} snapshot={JSON.stringify(state??{})}
      backSignal={back} onAction={onAction}/>
  </SafeAreaView>;
}
