import { AudioSession, useLocalParticipant } from '@livekit/react-native';
import { Bluetooth, Ear, Headphones, MessageSquareText, MonitorUp, UserPlus, Volume2, type LucideIcon } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { Alert, Modal, Platform, Pressable, ScrollView, StyleSheet, Switch, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { fetchFriends, type Profile } from '../../core/profiles';
import { useCalls } from './CallProvider';
import { Avatar, C, T } from './ui';

export type Quality = 'low' | 'auto' | 'high';
const OUT: Record<string, [string, LucideIcon]> = {
  speaker: ['Haut-parleur', Volume2], earpiece: ['Téléphone', Ear], headset: ['Écouteurs', Headphones], bluetooth: ['Bluetooth', Bluetooth],
  default: ['Automatique', Ear], force_speaker: ['Haut-parleur', Volume2],
};
type Props = { visible: boolean; onClose: () => void; noise: boolean; setNoise: (v: boolean) => void; eco: boolean; setEco: (v: boolean) => void; quality: Quality; setQuality: (q: Quality) => void };

export function CallOptions({ visible, onClose, noise, setNoise, eco, setEco, quality, setQuality }: Props) {
  const { call, me, add, openChat } = useCalls();
  const { localParticipant, isScreenShareEnabled } = useLocalParticipant();
  const ins = useSafeAreaInsets();
  const [outs, setOuts] = useState<string[]>([]), [out, setOut] = useState(''), [people, setPeople] = useState<Profile[] | null>(null);
  useEffect(() => {
    if (!visible) return setPeople(null);
    AudioSession.getAudioOutputs().then(setOuts).catch(() => setOuts([]));
  }, [visible]);

  const pickOut = async (id: string) => { try { await AudioSession.selectAudioOutput(id); setOut(id); } catch { Alert.alert('Sortie indisponible'); } };
  const share = async () => { try { await localParticipant.setScreenShareEnabled(!isScreenShareEnabled); onClose(); } catch { Alert.alert("Partage d'écran annulé"); } };
  const loadPeople = async () => {
    try { setPeople((await fetchFriends(me)).filter((p) => !call.people.some((x) => x.id === p.id))); } catch { Alert.alert('Contacts indisponibles'); }
  };
  const invite = async (p: Profile) => { try { await add([p]); onClose(); } catch (e) { Alert.alert((e as Error).message); } };

  const Row = ({ icon: I, t, on }: { icon: LucideIcon; t: string; on: () => void }) => <Pressable onPress={on} accessibilityRole="button" style={s.row}><I size={22} color="#fff" /><T style={{ flex: 1 }}>{t}</T></Pressable>;
  const Sw = ({ t, d, v, on }: { t: string; d: string; v: boolean; on: (v: boolean) => void }) => (
    <View style={s.row}><View style={{ flex: 1 }}><T>{t}</T><T style={s.dim}>{d}</T></View><Switch value={v} onValueChange={on} accessibilityLabel={t} trackColor={{ true: C.accent }} /></View>
  );
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose} supportedOrientations={['portrait', 'landscape']}>
      <Pressable style={{ flex: 1 }} onPress={onClose} accessibilityLabel="Fermer les options" />
      <View style={[s.sheet, { paddingBottom: ins.bottom + 16 }]}>
        <ScrollView>
          {people ? (
            <>
              <T w={600} style={s.h}>Ajouter à l'appel</T>
              {people.length ? people.map((p) => <Pressable key={p.id} onPress={() => void invite(p)} style={s.row}><Avatar p={p} size={42} /><T style={{ flex: 1 }}>{p.name}</T></Pressable>) : <T style={s.dim}>Aucun autre contact.</T>}
            </>
          ) : (
            <>
              <T w={600} style={s.h}>Options de l'appel</T>
              {outs.length > 0 && <View style={s.chips}>{outs.map((o) => { const [t, I] = OUT[o] ?? [o, Volume2]; return <Pressable key={o} onPress={() => void pickOut(o)} accessibilityRole="button" accessibilityState={{ selected: out === o }} style={[s.chip, out === o && { backgroundColor: C.accent }]}><I size={18} color={out === o ? '#17161C' : '#fff'} /><T style={{ fontSize: 14, color: out === o ? '#17161C' : '#fff' }}>{t}</T></Pressable>; })}</View>}
              {Platform.OS === 'ios' && <Row icon={Bluetooth} t="Choisir des écouteurs Bluetooth" on={() => void AudioSession.showAudioRoutePicker()} />}
              {Platform.OS === 'android' && <Row icon={MonitorUp} t={isScreenShareEnabled ? "Arrêter le partage d'écran" : 'Partager mon écran'} on={() => void share()} />}
              <Row icon={MessageSquareText} t="Ouvrir la conversation" on={() => { onClose(); openChat(); }} />
              {call.phase === 'live' && <Row icon={UserPlus} t="Ajouter des participants" on={() => void loadPeople()} />}
              <Sw t="Réduction du bruit" d="Filtre les bruits autour de vous" v={noise} on={setNoise} />
              <Sw t="Économie de données" d="Vidéo en basse qualité, envoyée et reçue" v={eco} on={setEco} />
              <T style={{ marginTop: 14, marginBottom: 8 }}>Qualité vidéo</T>
              <View style={s.chips}>{([['low', '360p'], ['auto', 'Auto, 720p'], ['high', '1080p']] as [Quality, string][]).map(([q, t]) => <Pressable key={q} disabled={eco} onPress={() => setQuality(q)} accessibilityRole="button" accessibilityState={{ selected: quality === q, disabled: eco }} style={[s.chip, quality === q && { backgroundColor: C.accent }, eco && { opacity: 0.4 }]}><T style={{ fontSize: 14, color: quality === q ? '#17161C' : '#fff' }}>{t}</T></Pressable>)}</View>
            </>
          )}
        </ScrollView>
      </View>
    </Modal>
  );
}

const s = StyleSheet.create({
  sheet: { backgroundColor: '#191A21', borderTopLeftRadius: 16, borderTopRightRadius: 16, padding: 20, maxHeight: '78%', width: '100%', maxWidth: 560, alignSelf: 'center' },
  h: { fontSize: 19, marginBottom: 10 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 56, paddingVertical: 6 },
  dim: { color: 'rgba(255,255,255,0.65)', fontSize: 14 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 6 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 7, minHeight: 44, borderRadius: 14, paddingHorizontal: 16, backgroundColor: 'rgba(255,255,255,0.12)' },
});
