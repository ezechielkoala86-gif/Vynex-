import { AudioSession, LiveKitRoom, useConnectionState, useIsSpeaking, useLocalParticipant, useParticipants } from '@livekit/react-native';
import { ConnectionState, type Participant } from 'livekit-client';
import { Mic, MicOff, PhoneOff, Volume2 } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { ActivityIndicator, PermissionsAndroid, Platform, ScrollView, View } from 'react-native';
import { api } from '../../core/api';
import { usePeople } from '../../core/db';
import { toast, why } from '../../core/dialog';
import type { S } from '../../core/nav';
import type { Profile } from '../../core/profiles';
import { usePrefs, useTheme } from '../../core/theme';
import { Button, Screen, Txt } from '../../core/ui';
import type { Access } from '../calls/api';
import { useCalls } from '../calls/CallProvider';
import { Avatar, C, Round } from '../calls/ui';
import { hush } from '../messages/voice';

/** Salon vocal : on entre et on sort librement, sans faire sonner personne. */
export function Salon({ navigation: n, route: { params: p } }: S<'Salon'>) {
  const { call } = useCalls(), noise = usePrefs((s) => s.noise), [a, setA] = useState<Access | null>(null), [bad, setBad] = useState(''), [mic, setMic] = useState(false), [run, setRun] = useState(0), busy = !['idle', 'ended'].includes(call.phase);
  useEffect(() => { if (busy) { toast('Un appel commence, vous quittez le salon.'); n.goBack(); } }, [busy]);
  useEffect(() => {
    let on = true; setBad(''); setA(null); hush();
    void (async () => {
      try {
        const ok = Platform.OS !== 'android' || (await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.RECORD_AUDIO)) === 'granted';
        const x = await api<Access>('POST', `/salon/${p.id}`); if (!on) return;
        await AudioSession.configureAudio({ android: { preferredOutputList: ['bluetooth', 'headset', 'speaker'], audioTypeOptions: { manageAudioFocus: true, audioMode: 'inCommunication' } }, ios: { defaultOutput: 'speaker' } } as never); await AudioSession.startAudioSession();
        if (!on) return; setMic(ok); setA(x);
      } catch (e) { if (on) setBad(why(e)); }
    })();
    return () => { on = false; void AudioSession.stopAudioSession(); };
  }, [p.id, run]);
  return <Screen title={p.name} sub={p.community} onBack={() => n.goBack()}>
    {a ? <LiveKitRoom serverUrl={a.url} token={a.token} connect audio={mic} video={false} options={{ audioCaptureDefaults: { echoCancellation: true, noiseSuppression: noise, autoGainControl: true } }} onError={() => setBad('Connexion au salon impossible.')}><Inside leave={() => n.goBack()} /></LiveKitRoom>
      : <View style={{ flex: 1, justifyContent: 'center', padding: 24, gap: 12 }}>{bad ? <><Txt style={{ textAlign: 'center' }}>{bad}</Txt><Button label="Réessayer" kind="soft" onPress={() => setRun(run + 1)} /></> : <ActivityIndicator accessibilityLabel="Connexion au salon" />}</View>}
  </Screen>;
}
function Inside({ leave }: { leave: () => void }) {
  const c = useTheme(), all = useParticipants(), state = useConnectionState(), { localParticipant: me, isMicrophoneEnabled: on } = useLocalParticipant(), who = usePeople(all.map((x) => x.identity)).data, [loud, setLoud] = useState(true);
  const flip = async () => { if (!on && Platform.OS === 'android' && (await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.RECORD_AUDIO)) !== 'granted') return toast('Autorisez le micro dans les réglages du téléphone.'); await me.setMicrophoneEnabled(!on).catch(() => toast('Micro indisponible')); };
  const speaker = async () => { try { await AudioSession.selectAudioOutput(Platform.OS === 'ios' ? (loud ? 'default' : 'force_speaker') : loud ? 'earpiece' : 'speaker'); setLoud(!loud); } catch { toast('Sortie indisponible'); } };
  return <View style={{ flex: 1 }}><Txt dim style={{ textAlign: 'center', paddingVertical: 12 }}>{state === ConnectionState.Connected ? `${all.length} personne${all.length > 1 ? 's' : ''} dans le salon` : 'Connexion…'}</Txt>
    <ScrollView contentContainerStyle={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 18, padding: 16 }}>{all.map((x) => <Face key={x.identity} x={x} p={who?.get(x.identity)} />)}</ScrollView>
    <View style={{ flexDirection: 'row', justifyContent: 'center', gap: 22, padding: 22, borderTopWidth: 1, borderColor: c.line, backgroundColor: '#0B0C11' }}><Round icon={on ? Mic : MicOff} active={!on} label={on ? 'Couper le micro' : 'Activer le micro'} onPress={() => void flip()} size={58} /><Round icon={Volume2} active={loud} label="Haut-parleur" onPress={() => void speaker()} size={58} /><Round icon={PhoneOff} color={C.red} label="Quitter le salon" onPress={leave} size={58} /></View></View>;
}
function Face({ x, p }: { x: Participant; p?: Profile }) { const c = useTheme(), talk = useIsSpeaking(x); return <View style={{ width: 92, alignItems: 'center', gap: 6 }}><View style={{ padding: 3, borderRadius: 50, borderWidth: 2.5, borderColor: talk ? c.main : 'transparent' }}><Avatar p={p ?? { id: x.identity, name: x.name }} size={74} /></View><View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>{!x.isMicrophoneEnabled && <MicOff size={14} color={c.dim} />}<Txt n={1} style={{ fontSize: 14, flexShrink: 1 }}>{x.isLocal ? 'Vous' : p?.name ?? x.name ?? ''}</Txt></View></View>; }
