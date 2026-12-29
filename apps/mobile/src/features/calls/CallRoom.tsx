import {
  AudioSession, isTrackReference, LiveKitRoom, useConnectionState, useIsSpeaking, useLocalParticipant, useRemoteParticipants, useRoomContext, useTracks, VideoTrack,
  type TrackReference, type TrackReferenceOrPlaceholder,
} from '@livekit/react-native';
import { LinearGradient } from 'expo-linear-gradient';
import {
  ConnectionQuality, ConnectionState, DisconnectReason, LocalAudioTrack, LocalVideoTrack, ParticipantEvent, RemoteTrackPublication, RemoteVideoTrack, RoomEvent, Track, VideoPresets, VideoQuality,
  type Participant, type RoomOptions,
} from 'livekit-client';
import { ChevronDown, Ellipsis, Mic, MicOff, PhoneOff, SwitchCamera, Video, VideoOff, Volume2 } from 'lucide-react-native';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Platform, Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { FadeIn, FadeOut, useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useCalls } from './CallProvider';
import { CallOptions, type Quality } from './CallOptions';
import { useEffectOn, useEnhance } from './image';
import { ImageBar } from './ImageBar';
import { alertes } from '../../core/alertes';
import { usePrefs } from '../../core/theme';
import { Avatar, Backdrop, C, clock, Glass, names, Pulse, Round, T } from './ui';

export const CAPTURE = { low: VideoPresets.h360, auto: VideoPresets.h720, high: VideoPresets.h1080 };
const OPTIONS: RoomOptions = {
  adaptiveStream: { pixelDensity: 'screen' }, // ne reçoit que la taille affichée
  dynacast: true, // n'envoie pas les qualités que personne ne regarde
  audioCaptureDefaults: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
  videoCaptureDefaults: { facingMode: 'user', resolution: CAPTURE.auto.resolution },
  publishDefaults: { simulcast: true, videoSimulcastLayers: [VideoPresets.h180, VideoPresets.h360], dtx: true, red: true, stopMicTrackOnMute: false },
};

/** Appel audio : la tonalité sort par le haut-parleur, puis la voix passe à l'écouteur dès la réponse, sauf si la personne a choisi. */
const out = { ready: Promise.resolve(), auto: false };
export function CallRoom() {
  const { call, connected } = useCalls();
  useEffect(() => {
    out.auto = false; const aloud = Platform.OS === 'android' && !call.video && call.phase === 'outgoing';
    out.ready = (async () => { await AudioSession.configureAudio({
      android: { preferredOutputList: call.video ? ['bluetooth', 'headset', 'speaker'] : ['bluetooth', 'headset', 'earpiece'], audioTypeOptions: { manageAudioFocus: true, audioMode: 'inCommunication' } },
      ios: { defaultOutput: call.video ? 'speaker' : 'earpiece' },
    }); await AudioSession.startAudioSession();
      // Avec des écouteurs, rien ne change : le son reste dedans
      if (aloud) await new Promise((r) => setTimeout(r, 500)); // le temps qu'Android trouve les écouteurs
      if (aloud && !(await AudioSession.getAudioOutputs()).some((x) => x === 'bluetooth' || x === 'headset')) { await AudioSession.selectAudioOutput('speaker'); out.auto = true; } })().catch((e) => console.warn('Audio', e));
    return () => { void AudioSession.stopAudioSession(); };
    // Réglé une seule fois : couper la caméra ne doit pas changer la sortie du son
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => { if (call.phase === 'live') void out.ready.then(async () => { if (out.auto) { out.auto = false; await AudioSession.selectAudioOutput('earpiece'); } }).catch(() => {}); }, [call.phase]);
  if (!call.access) return <Waiting />;
  return (
    <LiveKitRoom serverUrl={call.access.url} token={call.access.token} connect audio={call.mic} video={call.cam} options={{ ...OPTIONS, audioCaptureDefaults: { ...OPTIONS.audioCaptureDefaults, noiseSuppression: usePrefs.getState().noise } }}
      onMediaDeviceFailure={() => Alert.alert('Caméra ou micro indisponible', "Une autre application l'utilise peut-être.")}>
      <Stage onConnected={connected} />
    </LiveKitRoom>
  );
}

function Waiting() {
  const { call, hangUp } = useCalls();
  const ins = useSafeAreaInsets();
  return (
    <View style={{ flex: 1, alignItems: 'center' }}>
      <Backdrop />
      <Center />
      <View style={{ paddingBottom: ins.bottom + 40 }}><Round icon={PhoneOff} label="Annuler" onPress={() => hangUp()} color={C.red} size={68} /></View>
    </View>
  );
}

function Center() {
  const { call } = useCalls();
  return (
    <View style={s.center} pointerEvents="none">
      <Pulse><Avatar p={call.people[0]} size={148} /></Pulse>
      <T w={600} style={{ fontSize: 27, marginTop: 32, textAlign: 'center' }} numberOfLines={2}>{names(call.people)}</T>
      <T style={{ color: C.dim, marginTop: 8 }}>{call.phase === 'connecting' ? 'Connexion…' : call.ringing ? 'Sonnerie…' : 'Appel en cours…'}</T>
    </View>
  );
}

function Stage({ onConnected }: { onConnected: () => void }) {
  const { call, minimized, setMinimized, hangUp } = useCalls();
  const { width, height } = useWindowDimensions();
  const ins = useSafeAreaInsets();
  const room = useRoomContext();
  const state = useConnectionState();
  const remotes = useRemoteParticipants();
  const { localParticipant, isMicrophoneEnabled, isCameraEnabled } = useLocalParticipant();
  const tracks = useTracks([{ source: Track.Source.Camera, withPlaceholder: true }, { source: Track.Source.ScreenShare, withPlaceholder: false }], { onlySubscribed: false });
  const [bars, setBars] = useState(true), [swap, setSwap] = useState(false), [menu, setMenu] = useState(false);
  const [pin, setPin] = useState<{ key: string; full: boolean } | null>(null);
  const [front, setFront] = useState(true), [quality, setQuality] = useState<Quality>('auto'), [eco, setEco] = useState(false), [noise, setNoise] = useState(usePrefs.getState().noise), [loud, setLoud] = useState(call.video);

  const others = tracks.filter((t) => !t.participant.isLocal), mine = tracks.find((t) => t.participant.isLocal && t.source === Track.Source.Camera);
  const [effect, setEffect] = useState(''), [fx, setFx] = useState(false), ai = useEnhance(); useEffectOn(localParticipant, effect, isCameraEnabled);
  const live = call.phase === 'live', solo = others.length <= 1;

  useEffect(() => { if (remotes.length) onConnected(); }, [remotes.length, onConnected]);
  // LiveKit retente seul pendant une coupure ; cet évènement n'arrive que s'il abandonne
  useEffect(() => {
    const off = (r?: DisconnectReason) => { if (r !== DisconnectReason.CLIENT_INITIATED) hangUp(r === DisconnectReason.DUPLICATE_IDENTITY ? 'Appel repris sur un autre appareil' : 'Connexion perdue'); };
    room.on(RoomEvent.Disconnected, off);
    return () => { room.off(RoomEvent.Disconnected, off); };
  }, [room, hangUp]);
  // À deux, si l'autre disparaît sans raccrocher, on lui laisse 20 s pour revenir
  useEffect(() => {
    if (!live || remotes.length || state !== ConnectionState.Connected) return;
    const t = setTimeout(() => hangUp('Appel terminé'), 20_000);
    return () => clearTimeout(t);
  }, [live, remotes.length, state, hangUp]);
  // Économie de données : on demande la plus petite qualité vidéo aux serveurs
  useEffect(() => {
    others.forEach((t) => { if (t.publication instanceof RemoteTrackPublication && t.source === Track.Source.Camera) t.publication.setVideoQuality(eco ? VideoQuality.LOW : VideoQuality.HIGH); });
  }, [eco, others.length]);

  const safe = useCallback(async (f: () => Promise<unknown>, msg: string) => { try { await f(); } catch (e) { console.warn(e); Alert.alert(msg); } }, []);
  const recapture = useCallback(async (isFront: boolean, q: Quality, save: boolean) => {
    const t = localParticipant.getTrackPublication(Track.Source.Camera)?.track;
    if (t instanceof LocalVideoTrack) await t.restartTrack({ facingMode: isFront ? 'user' : 'environment', resolution: (save ? CAPTURE.low : CAPTURE[q]).resolution });
  }, [localParticipant]);
  const camOpts = () => ({ facingMode: front ? 'user' as const : 'environment' as const, resolution: (eco ? CAPTURE.low : CAPTURE[quality]).resolution });

  const toggleMic = () => safe(() => localParticipant.setMicrophoneEnabled(!isMicrophoneEnabled, { noiseSuppression: noise, echoCancellation: true }), 'Micro indisponible');
  const toggleCam = () => safe(() => localParticipant.setCameraEnabled(!isCameraEnabled, camOpts()), 'Caméra indisponible');
  const flip = () => (isCameraEnabled ? safe(async () => { await recapture(!front, quality, eco); setFront(!front); }, "Impossible de changer de caméra") : Alert.alert("Activez d'abord la caméra."));
  const applyNoise = (on: boolean) => safe(async () => {
    const t = localParticipant.getTrackPublication(Track.Source.Microphone)?.track;
    if (t instanceof LocalAudioTrack) await t.restartTrack({ noiseSuppression: on, echoCancellation: true, autoGainControl: true });
    setNoise(on);
  }, 'Réglage indisponible');

  const speaker = () => safe(async () => { await out.ready; out.auto = false; await AudioSession.selectAudioOutput(Platform.OS === 'ios' ? (loud ? 'default' : 'force_speaker') : loud ? 'earpiece' : 'speaker'); setLoud(!loud); }, 'Sortie indisponible');
  const list = pin ? [...others].sort((a, b) => Number(keyOf(b) === pin.key) - Number(keyOf(a) === pin.key)) : others;
  const cols = width > height ? Math.min(list.length, 3) : list.length <= 2 ? 1 : list.length <= 6 ? 2 : 3;
  const tapTile = (k: string) => setPin((p) => (p?.key !== k ? { key: k, full: false } : p.full ? null : { key: k, full: true }));
  const cams = isCameraEnabled || tracks.some((t) => t.source === Track.Source.ScreenShare || (isTrackReference(t) && !t.publication.isMuted && !!t.publication.track)), show = !live || bars || !cams || state !== ConnectionState.Connected;
  // Un appui sur la petite vidéo l'échange avec la grande, aussi pendant la sonnerie. À la réponse, l'autre revient en grand
  const flipped = swap && !!mine && (live ? cams : isCameraEnabled), main = flipped ? mine : others[0];
  useEffect(() => { if (live) { setSwap(false); setFx(false); } }, [live]);
  // Vidéo : les commandes s'effacent seules, un toucher les ramène
  useEffect(() => { if (!live || !cams || !bars || menu || fx) return; const t = setTimeout(() => setBars(false), 5000); return () => clearTimeout(t); }, [live, cams, bars, menu, fx, isMicrophoneEnabled, loud, front]);

  // Quitter l'app pendant un appel vidéo : Android garde l'image dans une petite fenêtre, où seule la vidéo est montrée
  const tiny = Platform.OS !== 'ios' && width < 260 && height < 470;
  useEffect(() => { alertes?.pip?.(live && cams && !minimized); return () => alertes?.pip?.(false); }, [live, cams, minimized]);

  // Toujours après les effets : sinon réduire l'appel ferait planter l'écran
  if (minimized)
    return (
      <Floating bottom>
        <Pressable accessibilityRole="button" accessibilityLabel="Agrandir l'appel" onPress={() => setMinimized(false)} style={{ flex: 1 }}>
          <Tile t={others[0]} fallback={call.people[0]} size={56} />
          <View style={s.miniTime}><Timer /></View>
        </Pressable>
      </Floating>
    );

  return (
    <View style={{ flex: 1 }}>
      <Pressable style={StyleSheet.absoluteFill} onPress={() => live && cams && !fx && setBars((b) => !b)} accessibilityLabel="Afficher ou masquer les commandes">
        {!live ? (flipped ? <Tile t={mine} mirror={front} /> : <><Backdrop /><Center /></>) : solo && !cams ? <Still p={call.people[0]} /> : solo || flipped ? <Tile t={main} fallback={flipped ? { id: room.localParticipant.identity, name: 'Moi' } : call.people[0]} mirror={main?.participant.isLocal && front} pip /> : (
          <View style={[s.grid, { paddingTop: ins.top + 84, paddingBottom: ins.bottom + 126 }, pin?.full && { padding: 0, paddingTop: 0, paddingBottom: 0 }]}>
            {(pin?.full ? list.slice(0, 1) : list).map((t, i) => {
              const big = !!pin && i === 0;
              return (
                <GestureDetector key={keyOf(t)} gesture={Gesture.Tap().numberOfTaps(2).runOnJS(true).onEnd(() => tapTile(keyOf(t)))}>
                  <View style={{ width: pin?.full ? '100%' : big ? '100%' : `${100 / cols}%`, height: pin?.full ? '100%' : big ? '60%' : pin ? '40%' : `${100 / Math.ceil(list.length / cols)}%`, padding: pin?.full ? 0 : 4 }}>
                    <Tile t={t} rounded={!pin?.full} label size={76} />
                  </View>
                </GestureDetector>
              );
            })}
          </View>
        )}
      </Pressable>

      {!tiny && show && cams && <LinearGradient pointerEvents="none" colors={['rgba(0,0,0,0.6)', 'transparent']} style={s.shadeTop} />}
      {!tiny && show && (
        <Animated.View entering={FadeIn} exiting={FadeOut} style={[s.head, { paddingTop: ins.top + 12 }]}>
          <Round icon={ChevronDown} label="Réduire l'appel" onPress={() => setMinimized(true)} size={46} />
          <View style={{ flex: 1, alignItems: 'center' }}>
            {live && cams && <T w={600} style={{ fontSize: 17 }} numberOfLines={1}>{names(call.people)}</T>}
            {!live && flipped && <><T w={600} style={{ fontSize: 17 }} numberOfLines={1}>{names(call.people)}</T><T style={{ color: C.dim, fontSize: 14, marginTop: 3 }}>{call.ringing ? 'Sonnerie…' : 'Appel en cours…'}</T></>}
            {live && !cams && <View style={{ marginTop: 50 }}><Bars p={remotes[0]} local={localParticipant} text /></View>}
            {live && cams && <View style={s.status}><Bars p={remotes[0]} local={localParticipant} /><Timer /><Definition t={others[0]} /></View>}
          </View>
          <Round icon={Ellipsis} label="Options de l'appel" onPress={() => setMenu(true)} size={46} />
        </Animated.View>
      )}

      {!tiny && (isCameraEnabled || (live && cams)) && (
        <Floating onTap={() => setSwap((v) => !v)}>
          <Tile t={flipped ? others[0] : mine} fallback={flipped ? call.people[0] : { id: room.localParticipant.identity, name: 'Moi' }} mirror={!flipped && front} size={52} top />
          {!isMicrophoneEnabled && <View style={s.muted}><MicOff size={14} color="#fff" /></View>}
        </Floating>
      )}

      {!tiny && (state === ConnectionState.Reconnecting || state === ConnectionState.SignalReconnecting || (live && !remotes.length)) && (
        <Glass style={s.note}><ActivityIndicator color="#fff" size="small" /><T style={{ fontSize: 14 }}>{live && !remotes.length && state === ConnectionState.Connected ? 'En attente des autres…' : 'Reconnexion…'}</T></Glass>
      )}

      {!tiny && show && (
        <Animated.View entering={FadeIn} exiting={FadeOut} style={[s.foot, { bottom: ins.bottom + 24 }]} pointerEvents="box-none">
          <ImageBar effect={effect} setEffect={setEffect} open={fx} setOpen={(o) => { setFx(o); setSwap(o); }} mine={isCameraEnabled} theirs={live && others.some(seen)} ai={ai} />
          <View style={s.bar}>
            <Round icon={isMicrophoneEnabled ? Mic : MicOff} active={!isMicrophoneEnabled} label={isMicrophoneEnabled ? 'Couper le micro' : 'Activer le micro'} onPress={toggleMic} size={BTN} />
            <Round icon={Volume2} active={loud} label="Haut-parleur" onPress={() => void speaker()} size={BTN} />
            {cams && <Round icon={SwitchCamera} label="Changer de caméra" onPress={flip} size={BTN} />}
            <Round icon={isCameraEnabled ? Video : VideoOff} label={isCameraEnabled ? 'Couper la vidéo' : 'Activer la vidéo'} onPress={toggleCam} size={BTN} />
            <Round icon={PhoneOff} color={C.red} label={live ? 'Raccrocher' : 'Annuler'} onPress={() => hangUp()} size={BTN} />
          </View>
        </Animated.View>
      )}

      <CallOptions visible={menu} onClose={() => setMenu(false)} noise={noise} setNoise={(v) => void applyNoise(v)}
        eco={eco} setEco={(v) => { setEco(v); void safe(() => recapture(front, quality, v), 'Réglage indisponible'); }}
        quality={quality} setQuality={(q) => { setQuality(q); void safe(() => recapture(front, q, eco), 'Qualité non prise en charge'); }} />
    </View>
  );
}

const BTN = 56;
/** Cette personne envoie une image en ce moment. */
const seen = (t: TrackReferenceOrPlaceholder) => isTrackReference(t) && !t.publication.isMuted && !!t.publication.track;
const keyOf = (t: TrackReferenceOrPlaceholder) => `${t.participant.identity}-${t.source}`;

function useQuality(p?: Participant) {
  const [q, set] = useState(p?.connectionQuality ?? ConnectionQuality.Unknown);
  useEffect(() => {
    if (!p) return;
    set(p.connectionQuality);
    p.on(ParticipantEvent.ConnectionQualityChanged, set);
    return () => { p.off(ParticipantEvent.ConnectionQualityChanged, set); };
  }, [p]);
  return q;
}
const LEVEL: Record<string, number> = { excellent: 4, good: 3, poor: 1, lost: 0 };
/** Réseau : la moins bonne des deux connexions, mesurée par LiveKit. */
function Bars({ p, local, text }: { p?: Participant; local: Participant; text?: boolean }) {
  const a = LEVEL[useQuality(p)], b = LEVEL[useQuality(local)];
  if (a === undefined && b === undefined) return null;
  const n = Math.min(a ?? 4, b ?? 4), col = n >= 3 ? '#66e2a0' : '#ff6b6b';
  const bars = <View accessibilityLabel={`Réseau ${n} sur 4`} style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 2 }}>{[1, 2, 3, 4].map((i) => <View key={i} style={{ width: 3, height: 3 + i * 3, borderRadius: 1, backgroundColor: i <= Math.max(1, n) ? col : 'rgba(255,255,255,0.3)' }} />)}</View>;
  return text ? <View style={s.status}>{bars}<T style={{ color: C.dim, fontSize: 13 }}>{n >= 3 ? 'Bonne connexion' : n ? 'Connexion faible' : 'Connexion perdue'}</T></View> : bars;
}

/** Définition réellement reçue, lue dans les statistiques WebRTC. */
function Definition({ t }: { t?: TrackReferenceOrPlaceholder }) {
  const [h, setH] = useState(0);
  const track = t?.publication?.track;
  useEffect(() => {
    if (!(track instanceof RemoteVideoTrack)) return setH(0);
    const read = async () => { const r = await track.getReceiverStats().catch(() => undefined); setH(Math.min(r?.frameWidth ?? 0, r?.frameHeight ?? 0)); };
    void read();
    const i = setInterval(() => void read(), 4000);
    return () => clearInterval(i);
  }, [track]);
  if (!h) return null;
  return <View style={s.tag}><T style={{ fontSize: 12 }}>{h >= 1080 ? 'Full HD' : h >= 720 ? 'HD' : 'SD'}</T></View>;
}

function Timer() {
  const { call } = useCalls();
  const [, tick] = useState(0);
  useEffect(() => { const i = setInterval(() => tick((n) => n + 1), 1000); return () => clearInterval(i); }, []);
  return <T style={{ fontSize: 15 }}>{clock(call.startedAt ? Math.floor((Date.now() - call.startedAt) / 1000) : 0)}</T>;
}

function Tile({ t, fallback, mirror, rounded, label, size = 128, top, pip }: {
  t?: TrackReferenceOrPlaceholder; fallback?: { id: string; name: string; avatar_url?: string | null }; mirror?: boolean; rounded?: boolean; label?: boolean; size?: number; top?: boolean; pip?: boolean;
}) {
  return t ? <LiveTile {...{ t, fallback, mirror, rounded, label, size, top, pip }} /> : <Face p={fallback} size={size} />;
}
/** Appel audio en cours : grande photo, nom, durée. */
const Still = ({ p }: { p?: { id: string; name: string; avatar_url?: string | null } }) => <><Backdrop /><View style={s.center} pointerEvents="none"><Avatar p={p} size={164} /><T w={600} style={{ fontSize: 26, marginTop: 28, textAlign: 'center' }} numberOfLines={2}>{p?.name ?? 'Contact'}</T><T style={{ color: C.dim, marginTop: 8 }}>En appel</T><View style={{ marginTop: 6 }}><Timer /></View></View></>;
const Face = ({ p, size }: { p?: { id: string; name: string; avatar_url?: string | null }; size: number }) => <View style={[StyleSheet.absoluteFill, s.still]}><Avatar p={p} size={size} /></View>;

function LiveTile({ t, fallback, mirror, rounded, label, size, top, pip }: { t: TrackReferenceOrPlaceholder; fallback?: { id: string; name: string; avatar_url?: string | null }; mirror?: boolean; rounded?: boolean; label?: boolean; size: number; top?: boolean; pip?: boolean }) {
  const { call } = useCalls();
  const speaking = useIsSpeaking(t.participant), id = t.participant.identity;
  const who = call.people.find((p) => p.id === id) ?? fallback ?? { id, name: t.participant.name || 'Invité' };
  const on = isTrackReference(t) && !t.publication.isMuted && !!t.publication.track, quiet = !t.participant.isMicrophoneEnabled;
  return (
    <View style={[StyleSheet.absoluteFill, rounded && { margin: 4, borderRadius: 20, overflow: 'hidden' }, { backgroundColor: '#101A35' }]}>
      {on ? <VideoTrack trackRef={t as TrackReference} style={StyleSheet.absoluteFill as object} objectFit={t.source === Track.Source.ScreenShare ? 'contain' : 'cover'} mirror={!!mirror} zOrder={top ? 1 : 0}
        iosPIP={pip ? { enabled: true, startAutomatically: true, preferredSize: { width: 9, height: 16 } } : undefined} /> : <Face p={who} size={size} />}
      {label && <View style={s.label}><T style={{ fontSize: 14 }} numberOfLines={1}>{(who.name || 'Invité') + (t.source === Track.Source.ScreenShare ? ', écran' : '')}</T></View>}
      {quiet && !t.participant.isLocal && <View style={[s.muted, !label && { bottom: '26%', right: '46%' }]}><MicOff size={14} color="#fff" /></View>}
      {rounded && speaking && <View pointerEvents="none" style={[StyleSheet.absoluteFill, { borderRadius: 20, borderWidth: 3, borderColor: '#4A90FF' }]} />}
    </View>
  );
}

/** Fenêtre flottante : glisser, pincer pour agrandir, toucher pour la mettre en grand écran. */
function Floating({ children, onTap, bottom }: { children: React.ReactNode; onTap?: () => void; bottom?: boolean }) {
  // Deux touchers rapides comptent pour un seul
  const tap = useRef(onTap), last = useRef(0), can = !!onTap; tap.current = onTap;
  const touch = useCallback(() => { if (Date.now() - last.current < 350) return; last.current = Date.now(); tap.current?.(); }, []);
  const { width: W, height: H } = useWindowDimensions();
  const ins = useSafeAreaInsets();
  const w = useSharedValue(112), x = useSharedValue(W - 130), y = useSharedValue(bottom ? H - 300 : ins.top + 92);
  const sx = useSharedValue(0), sy = useSharedValue(0), sw = useSharedValue(0);
  useEffect(() => { x.value = withSpring(Math.min(x.value, W - w.value - 14)); y.value = withSpring(Math.min(y.value, H - w.value * 1.36 - 14)); }, [W, H, w, x, y]);
  const g = useMemo(() => {
    const clamp = (v: number, a: number, b: number) => { 'worklet'; return Math.max(a, Math.min(b, v)); };
    const pan = Gesture.Pan().maxPointers(1).minDistance(6).onStart(() => { sx.value = x.value; sy.value = y.value; })
      .onUpdate((e) => { x.value = clamp(sx.value + e.translationX, 10, W - w.value - 10); y.value = clamp(sy.value + e.translationY, ins.top + 6, H - w.value * 1.36 - ins.bottom - 6); });
    const pinch = Gesture.Pinch().onStart(() => { sw.value = w.value; }).onUpdate((e) => { w.value = clamp(sw.value * e.scale, 84, W * 0.6); x.value = clamp(x.value, 10, W - w.value - 10); });
    const all = [pan, pinch];
    return can ? Gesture.Simultaneous(...all, Gesture.Tap().maxDistance(10).runOnJS(true).onEnd((_, ok) => { if (ok) touch(); })) : Gesture.Simultaneous(...all);
  }, [W, H, ins.top, ins.bottom, can, touch, sx, sy, sw, w, x, y]);
  const st = useAnimatedStyle(() => ({ width: w.value, height: w.value * 1.36, transform: [{ translateX: x.value }, { translateY: y.value }] }));
  return <GestureDetector gesture={g}><Animated.View {...(can && { accessible: true, accessibilityRole: 'button' as const, accessibilityLabel: 'Mettre cette vidéo en grand écran', onAccessibilityTap: touch })} style={[s.float, st]}>{children}</Animated.View></GestureDetector>;
}

const s = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 24, paddingBottom: 90 },
  grid: { flex: 1, flexDirection: 'row', flexWrap: 'wrap', paddingHorizontal: 8 },
  shadeTop: { position: 'absolute', top: 0, left: 0, right: 0, height: 170 },
  head: { position: 'absolute', top: 0, left: 0, right: 0, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 18 },
  status: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 3, minHeight: 22 },
  tag: { backgroundColor: 'rgba(255,255,255,0.18)', borderRadius: 8, paddingHorizontal: 7, paddingVertical: 1 },
  foot: { position: 'absolute', left: 0, right: 0, alignItems: 'center' },
  bar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 14 },
  note: { position: 'absolute', alignSelf: 'center', bottom: 160, flexDirection: 'row', gap: 10, alignItems: 'center', borderRadius: 22, paddingHorizontal: 18, paddingVertical: 10 },
  still: { alignItems: 'center', justifyContent: 'center', backgroundColor: '#101A35' },
  label: { position: 'absolute', left: 10, bottom: 10, maxWidth: '72%', backgroundColor: 'rgba(0,0,0,0.5)', borderRadius: 12, paddingHorizontal: 10, paddingVertical: 4 },
  muted: { position: 'absolute', right: 8, bottom: 8, backgroundColor: '#e33c4c', borderRadius: 20, padding: 6 },
  miniTime: { position: 'absolute', top: 8, alignSelf: 'center', backgroundColor: 'rgba(0,0,0,0.5)', borderRadius: 10, paddingHorizontal: 8 },
  float: { position: 'absolute', left: 0, top: 0, borderRadius: 14, borderWidth: 1, borderColor: 'rgba(255,255,255,0.3)', overflow: 'hidden', backgroundColor: '#101A35' },
});
