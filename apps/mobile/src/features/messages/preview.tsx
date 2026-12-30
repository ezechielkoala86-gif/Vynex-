import { StatusBar } from 'expo-status-bar';
import type { ImagePickerAsset } from 'expo-image-picker';
import { useEffect, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { create } from 'zustand';
import { Play, Send, Trash2, X } from '../../core/icones';
import { Layer } from '../../core/layer';
import { Pic } from '../../core/pic';
import { useTheme } from '../../core/theme';
import { Ico, Txt } from '../../core/ui';
import { useCalls } from '../calls/CallProvider';
import { Film } from './parts';

type Ask = { list: ImagePickerAsset[]; words: string; send: (list: ImagePickerAsset[], words: string) => void };
const useAsk = create<{ ask: Ask | null }>(() => ({ ask: null }));
/** Ce qui vient d'être choisi, montré aux couleurs de Vynex avant de partir. */
export const openPreview = (list: ImagePickerAsset[], words: string, send: Ask['send']) => useAsk.setState({ ask: { list, words, send } });
const close = () => useAsk.setState({ ask: null });
export function Preview() {
  const ask = useAsk((s) => s.ask), { call } = useCalls();
  useEffect(() => { if (call.phase !== 'idle') close(); }, [call.phase]);
  return ask ? <Sheet ask={ask} /> : null;
}
function Sheet({ ask }: { ask: Ask }) {
  const c = useTheme(), edge = useSafeAreaInsets(), [list, setList] = useState(ask.list), [i, setI] = useState(0), [words, setWords] = useState(ask.words);
  const a = list[Math.min(i, list.length - 1)]!, many = list.length > 1;
  const drop = () => { setList(list.filter((x) => x !== a)); setI(Math.max(0, i - 1)); };
  return (
    <Layer close={close}>
      <StatusBar style="light" />
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={{ flex: 1, backgroundColor: '#070D1F' }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingTop: edge.top + 10, paddingBottom: 10, paddingHorizontal: 14 }}>
          <Ico icon={X} label="Annuler l'envoi" on={close} color="#fff" bg="#172444" />
          <Txt bold style={{ flex: 1, color: '#fff', fontSize: 17, textAlign: 'center' }}>{many ? `${list.indexOf(a) + 1} / ${list.length}` : ''}</Txt>
          {many ? <Ico icon={Trash2} label="Retirer" on={drop} color="#fff" bg="#172444" /> : <View style={{ width: 46 }} />}
        </View>
        <View style={{ flex: 1 }}>{a.type === 'video' ? <Film key={a.uri} url={a.uri} low /> : <Pic uri={a.uri} style={{ width: '100%', height: '100%' }} fit="contain" keep={false} label="Photo" />}</View>
        {many && <ScrollView horizontal keyboardShouldPersistTaps="handled" showsHorizontalScrollIndicator={false} style={{ flexGrow: 0 }} contentContainerStyle={{ gap: 8, paddingHorizontal: 14, paddingTop: 10 }}>
          {list.map((x, n) => <Pressable key={x.uri} accessibilityRole="button" accessibilityLabel={`${x.type === 'video' ? 'Vidéo' : 'Photo'} ${n + 1}`} accessibilityState={{ selected: x === a }} onPress={() => setI(n)} style={{ width: 56, height: 56, borderRadius: 12, overflow: 'hidden', borderWidth: 2, borderColor: x === a ? c.fill : 'transparent', backgroundColor: '#172444', alignItems: 'center', justifyContent: 'center' }}>
            {x.type === 'video' ? <Play size={20} color="#fff" /> : <Pic uri={x.uri} style={{ width: 52, height: 52 }} fit="cover" keep={false} label="" />}</Pressable>)}</ScrollView>}
        <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 8, paddingHorizontal: 10, paddingTop: 10, paddingBottom: edge.bottom + 10 }}>
          <TextInput accessibilityLabel="Légende" value={words} onChangeText={setWords} placeholder="Ajouter une légende…" placeholderTextColor="#9FB0D3" multiline maxLength={4000} style={{ flex: 1, minWidth: 0, minHeight: 50, maxHeight: 110, borderRadius: 25, backgroundColor: '#172444', color: '#fff', paddingHorizontal: 18, paddingVertical: 13, fontSize: 16 * c.size, fontFamily: 'Inter_400Regular' }} />
          <Ico icon={Send} label="Envoyer" on={() => { close(); ask.send(list, words.trim()); }} color="#fff" bg={c.fill} size={50} />
        </View>
      </KeyboardAvoidingView>
    </Layer>
  );
}
