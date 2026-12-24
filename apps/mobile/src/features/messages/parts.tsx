import { createAudioPlayer, setAudioModeAsync, useAudioPlayer, useAudioPlayerStatus } from 'expo-audio';
import { useVideoPlayer, VideoView } from 'expo-video';
import { Download, FileText, MapPin, Pause, Play, X } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Image, Linking, Modal, Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { rpc, useLink, usePerson } from '../../core/db';
import { attempt } from '../../core/dialog';
import { useNav } from '../../core/nav';
import { usePrefs, useTheme } from '../../core/theme';
import { Ico, Txt } from '../../core/ui';
import { Avatar, clock } from '../calls/ui';
import { sizeText, type Msg } from './data';
import { openFile } from './media';

let playing: { pause: () => void } | null = null; // un seul vocal à la fois
/** Le lecteur précédent a pu être fermé avec sa discussion : le toucher lèverait une erreur et bloquerait tous les vocaux suivants. */
export const hush = () => { const p = playing; playing = null; try { p?.pause(); } catch { /* déjà fermé */ } };
export function Voice({ m, fg, uri }: { m: Msg; fg: string; uri?: string }) {
  const q = useLink('attachments', m.payload.path, !uri), url = uri ?? q.data, p = useAudioPlayer(url ? { uri: url } : null), st = useAudioPlayerStatus(p), [rate, setRate] = useState(1), total = st.duration || m.payload.duration || 0, k = total ? Math.min(1, st.currentTime / total) : 0;
  useEffect(() => { if (st.didJustFinish) { p.pause(); void p.seekTo(0); } }, [st.didJustFinish]);
  useEffect(() => () => { if (playing === p) playing = null; }, [p]);
  const toggle = () => attempt(async () => {
    if (st.playing) return p.pause();
    if (!url) { if ((await q.refetch()).data) return; throw new Error('Vocal introuvable. Vérifie ta connexion et réessaie.'); }
    hush(); await setAudioModeAsync({ playsInSilentMode: true, allowsRecording: false }).catch(() => {}); playing = p; p.play();
  });
  const bars = [...m.id.replace(/-/g, '')].map((x) => 6 + parseInt(x, 16) * 1.2);
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, width: 236 }}>
      <Ico icon={st.playing ? Pause : Play} label={st.playing ? 'Pause' : 'Écouter le vocal'} on={() => void toggle()} size={42} color={fg} bg="rgba(128,128,150,0.22)" off={!url && q.isFetching} />
      <View style={{ flex: 1, gap: 3 }}><Pressable accessibilityLabel="Avancer dans le vocal" onPress={(e) => void p.seekTo((e.nativeEvent.locationX / 120) * total)} style={{ flexDirection: 'row', alignItems: 'center', gap: 1.6, height: 28 }}>{bars.map((h, i) => <View key={i} style={{ flex: 1, height: h, borderRadius: 2, backgroundColor: fg, opacity: i / bars.length <= k && k > 0 ? 1 : 0.4 }} />)}</Pressable><Txt style={{ color: fg, fontSize: 13 }}>{clock(Math.round(st.currentTime || total))}</Txt></View>
      <Pressable accessibilityRole="button" accessibilityLabel={`Vitesse ${rate}`} onPress={() => { const r = rate === 1 ? 1.5 : rate === 1.5 ? 2 : 1; setRate(r); p.setPlaybackRate(r); }} style={{ minWidth: 38, minHeight: 38, alignItems: 'center', justifyContent: 'center' }}><Txt bold style={{ color: fg, fontSize: 14 }}>{`${String(rate).replace('.', ',')}×`}</Txt></Pressable>
    </View>
  );
}
export function Photo({ m, uri, onOpen }: { m: Msg; uri?: string; onOpen: () => void }) {
  const auto = usePrefs((s) => s.autoPhotos && !s.saver), c = useTheme(), [go, setGo] = useState(false), q = useLink('attachments', m.payload.path, !uri && (auto || go)), url = uri ?? q.data, w = 240, h = Math.max(110, Math.min(320, m.payload.w && m.payload.h ? (w * m.payload.h) / m.payload.w : 200));
  return <Pressable accessibilityRole="imagebutton" accessibilityLabel={url ? 'Agrandir la photo' : 'Télécharger la photo'} onPress={() => (url ? onOpen() : setGo(true))} style={{ width: w, height: h, borderRadius: 15, overflow: 'hidden', backgroundColor: c.line, alignItems: 'center', justifyContent: 'center' }}>{url ? <Image source={{ uri: url }} style={{ width: w, height: h }} /> : auto || go ? <ActivityIndicator /> : <><Download size={26} color={c.main} /><Txt style={{ fontSize: 14 }}>{sizeText(m.payload.size)}</Txt></>}</Pressable>;
}
export const Clip = ({ m, onOpen }: { m: Msg; onOpen: () => void }) => <Pressable accessibilityRole="button" accessibilityLabel="Lire la vidéo" onPress={onOpen} style={{ width: 240, height: 150, borderRadius: 15, backgroundColor: '#23222e', alignItems: 'center', justifyContent: 'center', gap: 6 }}><Play size={38} color="#fff" fill="#fff" /><Txt style={{ color: '#fff', fontSize: 14 }}>{[m.payload.duration ? clock(Math.round(m.payload.duration)) : '', sizeText(m.payload.size)].filter(Boolean).join(', ')}</Txt></Pressable>;
export function Doc({ m, fg }: { m: Msg; fg: string }) {
  const [busy, setBusy] = useState(false);
  return <Pressable accessibilityRole="button" accessibilityLabel={`Ouvrir ${m.payload.name}`} onPress={async () => { if (busy || !m.payload.path) return; setBusy(true); await attempt(() => openFile(m.payload.path!, m.payload.name, m.payload.mime)); setBusy(false); }} style={{ flexDirection: 'row', alignItems: 'center', gap: 11, minWidth: 200, maxWidth: 250 }}><View style={{ width: 44, height: 44, borderRadius: 13, backgroundColor: 'rgba(128,128,150,0.22)', alignItems: 'center', justifyContent: 'center' }}>{busy ? <ActivityIndicator color={fg} /> : <FileText size={21} color={fg} />}</View><View style={{ flex: 1 }}><Txt bold n={2} style={{ color: fg, fontSize: 15 }}>{m.payload.name || 'Document'}</Txt><Txt style={{ color: fg, fontSize: 13, opacity: 0.8 }}>{sizeText(m.payload.size)}</Txt></View></Pressable>;
}
export const Place = ({ m, fg }: { m: Msg; fg: string }) => <Pressable accessibilityRole="link" accessibilityLabel="Ouvrir la position sur une carte" onPress={() => void Linking.openURL(`https://www.google.com/maps/search/?api=1&query=${m.payload.lat},${m.payload.lng}`)} style={{ flexDirection: 'row', alignItems: 'center', gap: 11 }}><MapPin size={26} color={fg} /><View><Txt bold style={{ color: fg }}>Position partagée</Txt><Txt style={{ color: fg, fontSize: 14, opacity: 0.85 }}>Ouvrir sur une carte</Txt></View></Pressable>;
export function ContactCard({ m, fg }: { m: Msg; fg: string }) {
  const p = usePerson(m.payload.user), n = useNav();
  return <Pressable accessibilityRole="button" onPress={() => m.payload.user && n.navigate('Person', { id: m.payload.user })} style={{ flexDirection: 'row', alignItems: 'center', gap: 11, minWidth: 190 }}><Avatar p={p} size={44} /><View style={{ flex: 1 }}><Txt bold style={{ color: fg }}>{p?.name ?? m.body}</Txt><Txt style={{ color: fg, fontSize: 14, opacity: 0.85 }}>{p?.username ? `@${p.username}` : 'Voir le contact'}</Txt></View></Pressable>;
}
export function Poll({ m, fg, me }: { m: Msg; fg: string; me: string }) {
  const o = m.payload.options ?? [], n = m.poll_votes.length;
  return <View style={{ gap: 8, width: 244 }}><Txt bold style={{ color: fg }}>{m.body}</Txt>{o.map((t, i) => { const v = m.poll_votes.filter((x) => x.choice === i).length, mine = m.poll_votes.some((x) => x.user_id === me && x.choice === i), k = n ? v / n : 0; return <Pressable key={i} accessibilityRole="radio" accessibilityState={{ checked: mine }} onPress={() => void attempt(() => rpc('vote_poll', { m: m.id, p_choice: i }))} style={{ borderRadius: 13, overflow: 'hidden', backgroundColor: 'rgba(128,128,150,0.18)', minHeight: 44, justifyContent: 'center', paddingHorizontal: 12, borderWidth: mine ? 1.5 : 0, borderColor: fg }}><View style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: `${Math.round(k * 100)}%`, backgroundColor: 'rgba(128,128,150,0.3)' }} /><View style={{ flexDirection: 'row', gap: 8 }}><Txt style={{ color: fg, flex: 1, fontSize: 15 }}>{t}</Txt><Txt bold style={{ color: fg, fontSize: 15 }}>{`${Math.round(k * 100)} %`}</Txt></View></Pressable>; })}<Txt style={{ color: fg, fontSize: 13, opacity: 0.85 }}>{n ? `${n} vote${n > 1 ? 's' : ''}` : 'Aucun vote pour le moment'}</Txt></View>;
}
export function Viewer({ m, uri, onClose }: { m: Msg | null; uri?: string; onClose: () => void }) {
  const t = useSafeAreaInsets().top, q = useLink('attachments', m?.payload.path, !!m && !uri), url = uri ?? q.data;
  return (
    <Modal visible={!!m} transparent animationType="fade" onRequestClose={onClose} statusBarTranslucent>
      <View style={{ flex: 1, backgroundColor: '#000', alignItems: 'center', justifyContent: 'center' }}>
        {!url || !m ? <ActivityIndicator color="#fff" /> : m.kind === 'video' ? <Film url={url} /> : <Image source={{ uri: url }} style={{ width: '100%', height: '100%' }} resizeMode="contain" accessibilityLabel={m.body || 'Photo'} />}
        <View style={{ position: 'absolute', top: t + 14, left: 16, right: 16, flexDirection: 'row', justifyContent: 'space-between' }}><Ico icon={X} label="Fermer" on={onClose} color="#fff" bg="rgba(40,40,50,0.75)" />{!!m?.payload.path && <Ico icon={Download} label="Enregistrer ou partager" on={() => void attempt(() => openFile(m.payload.path!, m.payload.name, m.payload.mime))} color="#fff" bg="rgba(40,40,50,0.75)" />}</View>
      </View>
    </Modal>
  );
}
export function Film({ url, loop, onEnd }: { url: string; loop?: boolean; onEnd?: () => void }) {
  const p = useVideoPlayer(url, (x) => { x.loop = !!loop; x.play(); });
  useEffect(() => { if (!onEnd) return; const s = p.addListener('playToEnd', onEnd); return () => s.remove(); }, [p, onEnd]);
  return <VideoView player={p} style={{ width: '100%', height: '100%' }} contentFit="contain" nativeControls={!onEnd} />;
}
/** Petit son à la réception d'un message, app ouverte. */
export function ding() { const { notif } = usePrefs.getState(); if (!notif.sound || notif.silent) return; const p = createAudioPlayer(require('../../../assets/message.wav')); p.volume = 0.5; p.play(); setTimeout(() => p.remove(), 2500); }
