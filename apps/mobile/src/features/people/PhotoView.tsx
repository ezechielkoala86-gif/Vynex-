import { MessageCircle, Phone, UserRound, Video, X } from '../../core/icones';
import { StatusBar } from 'expo-status-bar';
import { useEffect, type ReactNode } from 'react';
import { Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { create } from 'zustand';
import { usePicture } from '../../core/db';
import { attempt } from '../../core/dialog';
import { Layer } from '../../core/layer';
import { nav } from '../../core/nav';
import { Pic } from '../../core/pic';
import type { Profile } from '../../core/profiles';
import { Ico, Txt } from '../../core/ui';
import { useCalls } from '../calls/CallProvider';
import { openDirect } from '../messages/data';

/** Photo en grand. « who » ajoute les raccourcis message, appels et profil. « path » : photo de groupe ou de communauté. */
type Shot = { name: string; uri?: string | null; path?: string | null; who?: Profile };
const useShot = create<{ shot: Shot | null }>(() => ({ shot: null }));
export const openPhoto = (shot: Shot) => useShot.setState({ shot });
const close = () => useShot.setState({ shot: null });

/** Rend une photo de profil cliquable. Sans photo, rien ne change : le toucher va à la ligne ou à la page. */
export function Zoom({ shot, children }: { shot: Shot; children: ReactNode }) {
  if (!shot.uri && !shot.path) return <>{children}</>;
  return <Pressable accessibilityRole="imagebutton" accessibilityLabel={`Voir la photo de ${shot.name}`} onPress={() => openPhoto(shot)} style={({ pressed }) => ({ opacity: pressed ? 0.7 : 1 })}>{children}</Pressable>;
}
export function PhotoView() {
  const shot = useShot((s) => s.shot), { me, start, call } = useCalls(), at = useSafeAreaInsets(), q = usePicture('avatars', shot?.path, !shot?.uri), url = shot?.uri ?? q.data, who = shot?.who?.id === me ? undefined : shot?.who;
  useEffect(() => { if (call.phase !== 'idle') close(); }, [call.phase]); // un appel qui arrive passe devant
  const go = (f: () => void) => () => { close(); f(); };
  if (!shot) return null;
  return (
    <Layer close={close}>
      <StatusBar style="light" />
      <View style={{ flex: 1, backgroundColor: '#000' }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingTop: at.top + 14, paddingHorizontal: 16 }}><Ico icon={X} label="Fermer la photo" on={close} color="#fff" bg="rgba(60,60,70,0.85)" /><Txt bold n={1} style={{ color: '#fff', fontSize: 18, flex: 1 }}>{shot.name}</Txt></View>
        <Pressable accessible={false} onPress={close} style={{ flex: 1, justifyContent: 'center' }}>{!!url && <Pic key={url} uri={url} style={{ width: '100%', height: '100%' }} fit="contain" label={`Photo de ${shot.name}`} instead={<Txt style={{ color: '#fff', textAlign: 'center' }}>Photo indisponible.</Txt>} />}</Pressable>
        {who ? <View style={{ flexDirection: 'row', justifyContent: 'space-evenly', paddingTop: 12, paddingBottom: at.bottom + 20 }}>
          {([[MessageCircle, 'Message', go(() => void attempt(async () => nav.navigate('Chat', { id: await openDirect(who.id) })))], [Phone, 'Audio', go(() => start([who], false))], [Video, 'Vidéo', go(() => start([who], true))], [UserRound, 'Profil', go(() => nav.navigate('Person', { id: who.id }))]] as const).map(([I, label, on]) => <Pressable key={label} accessibilityRole="button" accessibilityLabel={`${label}, ${who.name}`} onPress={on} style={({ pressed }) => ({ minWidth: 72, minHeight: 60, alignItems: 'center', justifyContent: 'center', gap: 5, opacity: pressed ? 0.6 : 1 })}><I size={25} color="#D9B8FF" strokeWidth={1.8} /><Txt style={{ color: '#fff', fontSize: 13 }}>{label}</Txt></Pressable>)}
        </View> : <View style={{ height: at.bottom + 20 }} />}
      </View>
    </Layer>
  );
}
