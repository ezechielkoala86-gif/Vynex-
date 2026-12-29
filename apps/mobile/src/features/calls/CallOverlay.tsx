import { useKeepAwake } from 'expo-keep-awake';
import { MessageSquareText, Phone, Video } from '../../core/icones';
import { useEffect } from 'react';
import { BackHandler, Pressable, StyleSheet, View } from 'react-native';
import Animated, { FadeIn, FadeInUp, FadeOut } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useCalls } from './CallProvider';
import { CallRoom } from './CallRoom';
import { Avatar, Backdrop, C, clock, names, Pulse, Round, T } from './ui';
/** La petite fenêtre vidéo se place au doigt, en partant de la gauche : l'écran d'appel garde ce sens dans toutes les langues. */
const LTR = { direction: 'ltr' } as const;

const Awake = () => { useKeepAwake('appel', { suppressDeactivateWarnings: true }); return null; };

/** À placer une seule fois, au-dessus de la navigation de Vynex. */
export function CallOverlay() {
  const { call, minimized, setMinimized, dismiss } = useCalls(), full = call.phase !== 'idle' && !minimized;
  // Bouton retour d'Android : réduit l'appel ou ferme l'écran de fin, sans toucher à la page dessous
  useEffect(() => { if (!full) return; const b = BackHandler.addEventListener('hardwareBackPress', () => { if (call.phase === 'ended') dismiss(); else if (call.phase !== 'incoming') setMinimized(true); return true; }); return () => b.remove(); }, [full, call.phase, dismiss, setMinimized]);
  if (call.phase === 'idle') return null;
  return (
    <Animated.View entering={FadeIn.duration(220)} exiting={FadeOut.duration(180)} pointerEvents="box-none" style={[StyleSheet.absoluteFill, LTR, !minimized && { backgroundColor: C.bg }]}>
      <Awake />
      {call.phase === 'incoming' ? <Incoming /> : call.phase === 'ended' ? <Ended /> : <CallRoom />}
      <SecondCall />
    </Animated.View>
  );
}

/** Double appel : la personne qui appelle s'affiche en haut, sans couper la conversation. */
function SecondCall() {
  const { second: s, takeSecond, dropSecond } = useCalls(), top = useSafeAreaInsets().top;
  if (!s) return null;
  return (
    <Animated.View entering={FadeInUp.duration(220)} exiting={FadeOut.duration(150)} accessibilityLiveRegion="polite" style={{ position: 'absolute', top: top + 10, left: 12, right: 12, maxWidth: 520, alignSelf: 'center', flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderRadius: 24, backgroundColor: '#16164C', borderWidth: 1, borderColor: 'rgba(255,255,255,0.16)', elevation: 12 }}>
      <Avatar p={s.people[0]} size={48} />
      <View style={{ flex: 1 }}><T w={600} numberOfLines={1}>{s.people[0]?.name || 'Contact'}</T><T style={{ color: C.dim, fontSize: 13 }} numberOfLines={3}>{s.video ? "Appel vidéo en attente. Répondre termine l'appel en cours." : "Appel audio en attente. Répondre termine l'appel en cours."}</T></View>
      <Round icon={Phone} turn label="Refuser le second appel" onPress={dropSecond} color={C.red} size={48} />
      <Round icon={s.video ? Video : Phone} label="Raccrocher et répondre" onPress={takeSecond} color={C.green} size={48} />
    </Animated.View>
  );
}
function Incoming() {
  const { call, accept, decline, replyByMessage } = useCalls();
  const b = useSafeAreaInsets().bottom;
  return (
    <View style={s.page}>
      <Backdrop />
      <View style={s.mid}>
        <Pulse><Avatar p={call.people[0]} size={148} /></Pulse>
        <T w={600} style={s.name} numberOfLines={2}>{call.people[0]?.name || 'Contact'}</T>
        <T style={s.sub}>{(call.video ? 'Appel vidéo entrant' : 'Appel audio entrant') + (call.group ? ', groupe' : '')}</T>
      </View>
      <View style={[s.row, { paddingBottom: b + 44 }]}>
        <Round icon={Phone} turn label="Refuser" onPress={decline} color={C.red} size={70} />
        <Round icon={MessageSquareText} label="Répondre par message" onPress={replyByMessage} />
        <Round icon={call.video ? Video : Phone} label="Accepter" onPress={accept} color={C.green} size={70} />
      </View>
    </View>
  );
}

function Ended() {
  const { call, again, openChat, dismiss } = useCalls();
  const b = useSafeAreaInsets().bottom;
  const Btn = ({ t, on, bg }: { t: string; on: () => void; bg: string }) => (
    <Pressable onPress={on} accessibilityRole="button" style={({ pressed }) => [s.wide, { backgroundColor: bg, opacity: pressed ? 0.8 : 1 }]}><T w={600}>{t}</T></Pressable>
  );
  return (
    <View style={s.page}>
      <Backdrop />
      <View style={s.mid}>
        <Avatar p={call.people[0]} size={128} />
        <T w={600} style={s.name} numberOfLines={2}>{names(call.people)}</T>
        <T style={[s.sub, call.missed && { color: '#FF7A88' }]}>{call.reason || 'Appel terminé'}</T>{!!call.seconds && <T style={s.sub}>{`Durée : ${clock(call.seconds)}`}</T>}
      </View>
      <View style={{ width: '100%', maxWidth: 380, gap: 10, paddingHorizontal: 24, paddingBottom: b + 28 }}>
        <Btn t="Rappeler" on={again} bg={C.accent} />
        <Btn t="Retourner à la conversation" on={openChat} bg="rgba(255,255,255,0.14)" />
        <Btn t="Fermer" on={dismiss} bg="transparent" />
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  page: { flex: 1, alignItems: 'center' },
  mid: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 24 },
  name: { fontSize: 27, marginTop: 32, textAlign: 'center' },
  sub: { color: C.dim, marginTop: 8, textAlign: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 28 },
  wide: { minHeight: 50, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
});
