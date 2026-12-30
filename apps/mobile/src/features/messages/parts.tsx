import { tallyOf } from '../channels/plan';
import { useQuery } from '@tanstack/react-query';
import { StatusBar } from 'expo-status-bar';
import { useVideoPlayer, VideoView } from 'expo-video';
import { Download, FileText, MapPin, Pause, Play, PlayFull, Share2, Wave, X } from '../../core/icones';
import { useEffect, useState } from 'react';
import { Linking, Platform, Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { create } from 'zustand';
import { client, link, linkNow, rpc, useLink, usePerson, usePicture } from '../../core/db';
import { Layer } from '../../core/layer';
import { Pic } from '../../core/pic';
import { posterOf } from '../../core/video';
import { attempt, confirm } from '../../core/dialog';
import { useNav } from '../../core/nav';
import { level, useNet } from '../../core/reseau';
import { usePrefs, useTheme } from '../../core/theme';
import { Calm, Ico, Txt } from '../../core/ui';
import { useCalls } from '../calls/CallProvider';
import { Avatar, clock } from '../calls/ui';
import { sizeText, type Msg, quickMsg } from './data';
import { openFile } from './media';
import { Controls } from './player';
import { clearFile, copies, holdFilms, keepFile, savedCopy, sentFiles, stopSave, useGet, useSave } from './save';
import { nextRate, pauseVoice, playVoice, resumeVoice, seekVoice, useVoice } from './voice';

export function Voice({ m, fg, uri }: { m: Msg; fg: string; uri?: string }) {
  const mine = useVoice((s) => s.id === m.id), v = useVoice((s) => (s.id === m.id ? s : null)), rate = useVoice((s) => s.rate), total = v?.total || m.payload.duration || 0, at = v?.at ?? 0, k = total ? Math.min(1, at / total) : 0, phase = v?.phase ?? 'off';
  const start = async (from = 0) => { try { await playVoice(m.id, m.payload.path ?? '', m.payload.duration ?? 0, uri, from, m.payload.fk); } catch (e) { confirm('Écoute impossible', (e as Error).message, 'Ouvrir avec une autre app', () => attempt(() => (m.payload.fk ? keepFile({ ...m, kind: 'file', payload: { ...m.payload, name: 'vocal.m4a' } }, 'share') : openFile(m.payload.path!, 'vocal.m4a', 'audio/mp4'))), false); } };
  const toggle = () => { if (uri === '') return; if (phase === 'play') pauseVoice(); else if (phase === 'pause') resumeVoice(); else if (phase === 'off') void start(); };
  // Forme d'onde mesurée à l'enregistrement ; les anciens vocaux n'en ont pas, leur barre est plate
  const wave = m.payload.wave?.length ? m.payload.wave : FLAT;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, width: 236 }}>
      {<Ico icon={phase === 'play' || phase === 'load' ? Pause : Play} label={phase === 'play' || phase === 'load' ? 'Pause' : 'Écouter le vocal'} on={toggle} size={42} color={fg} bg="rgba(128,128,150,0.22)" />}
      <View style={{ flex: 1, gap: 3 }}><Pressable accessibilityLabel="Avancer dans le vocal" onPress={(e) => { const s = Math.max(0, Math.min(0.97, e.nativeEvent.locationX / 128)) * total; if (mine && phase !== 'load') seekVoice(s); else if (!mine) void start(s); }} style={{ height: 28 }}><Wave wave={wave} color={fg} part={k} /></Pressable><Txt style={{ color: fg, fontSize: 13 }}>{clock(Math.round(at || total))}</Txt></View>
      <Pressable accessibilityRole="button" accessibilityLabel={`Vitesse ${rate}`} onPress={nextRate} style={{ minWidth: 38, minHeight: 38, alignItems: 'center', justifyContent: 'center' }}><Txt bold style={{ color: fg, fontSize: 14 }}>{`${String(rate).replace('.', ',')}×`}</Txt></Pressable>
    </View>
  );
}
const FLAT = Array<number>(32).fill(0);
const jpeg = (t?: string) => (t ? `data:image/jpeg;base64,${t}` : undefined), PALE = '#DDD3F3', INK = '#5B2A9A'; // fond clair, jamais noir, tant que l'image n'est pas là
const boxOf = (m: Msg, def: number) => ({ width: 240, height: Math.max(135, Math.min(320, m.payload.w && m.payload.h ? (240 * m.payload.h) / m.payload.w : def)) });
/** Fichier déjà sur ce téléphone, envoyé ou enregistré d'ici. La réponse est retenue : une ligne qui se redessine ne relit pas le disque. */
const mine = (m: Msg): string | undefined => { const now = sentFiles.get(m.id)?.uri ?? copies.get(m.id); if (now) return now; const f = savedCopy(m); if (f) copies.set(m.id, f); return f; };
/** Fichier d'une discussion chiffrée : reçu fermé, ouvert sur ce téléphone. */
export const useClear = (m: Pick<Msg, 'id' | 'kind' | 'created_at' | 'payload' | 'expires_at'>, on = true) => useQuery({ queryKey: ['clair', m.id], enabled: on && !!m.payload.fk && !!m.payload.path, staleTime: Infinity, retry: 2, queryFn: () => clearFile(m) });
/** Connexion très lente : la photo attend qu'on la touche, les messages passent. */
const useAuto = () => { const good = useNet((s) => s.level < 2); return usePrefs((s) => s.autoPhotos && !s.saver) && good; };
export function Photo({ m, uri, onOpen, onHold }: { m: Msg; uri?: string; onOpen: () => void; onHold?: () => void }) {
  const auto = useAuto(), [go, setGo] = useState(false), [kept] = useState(() => mine(m)), own = uri ?? sentFiles.get(m.id)?.uri ?? kept, shut = !!m.payload.fk, plain = usePicture('attachments', m.payload.path, !shut && !own && (auto || go)), clear = useClear(m, !own && (auto || go)), q = shut ? clear : plain, url = own ?? q.data, box = boxOf(m, 200), soft = jpeg((m.thumb ?? m.payload.thumb)), wait = auto || go;
  return <Pressable accessibilityRole="imagebutton" accessibilityLabel={url ? 'Agrandir la photo' : 'Télécharger la photo'} onLongPress={onHold} delayLongPress={280} onPress={() => { if (url) return onOpen(); setGo(true); if (q.isError) void q.refetch(); }} style={{ ...box, borderRadius: 15, overflow: 'hidden', backgroundColor: PALE, alignItems: 'center', justifyContent: 'center' }}>
    {!!soft && <Pic uri={soft} style={{ position: 'absolute', ...box }} blur={6} />}
    {url ? <Pic uri={url} style={box} keep={!m.expires_at} /> : wait && !q.isError ? null : <View style={{ backgroundColor: 'rgba(255,255,255,0.85)', borderRadius: 14, paddingHorizontal: 14, paddingVertical: 8, alignItems: 'center' }}><Download size={24} color={INK} /><Txt style={{ fontSize: 14, color: INK }}>{sizeText(m.payload.size)}</Txt></View>}
  </Pressable>;
}
/** Vidéo : une vraie image de la vidéo, avec le bouton lecture. Les anciennes n'en ont pas, le téléphone la prépare puis l'expéditeur la partage. */
export function Clip({ m, me, uri, onOpen, onHold }: { m: Msg; me: string; uri?: string; onOpen: () => void; onHold?: () => void }) {
  const auto = useAuto(), known = (m.thumb ?? m.payload.thumb) ?? sentFiles.get(m.id)?.thumb, box = boxOf(m, 150), [own] = useState(() => uri ?? mine(m)), near = useNet((s) => s.level < 2);
  // Le lien est demandé d'avance, c'est très léger : quand on touche, la vidéo part tout de suite
  useLink('attachments', m.payload.path, !own && !uri && near && !m.payload.fk);
  const q = useQuery({ queryKey: ['poster', m.id], enabled: !known && (!!uri || (auto && !!m.payload.path && !m.payload.fk)), staleTime: Infinity, gcTime: Infinity, retry: 1, queryFn: async () => { const t = await posterOf(uri ?? mine(m) ?? (await link('attachments', m.payload.path!))); if (t && !uri && m.sender_id === me) void rpc('add_poster', { m: m.id, p_thumb: t }).catch(() => {}); return t ?? ''; } });
  const pic = jpeg(known || q.data), info = [m.payload.duration ? clock(Math.round(m.payload.duration)) : '', sizeText(m.payload.size)].filter(Boolean).join(', ');
  return <Pressable accessibilityRole="button" accessibilityLabel="Lire la vidéo" onLongPress={onHold} delayLongPress={280} onPress={onOpen} style={{ ...box, borderRadius: 15, overflow: 'hidden', backgroundColor: PALE, alignItems: 'center', justifyContent: 'center' }}>
    {!!pic && <Pic uri={pic} style={{ position: 'absolute', ...box }} label="Aperçu de la vidéo" />}
    <View style={{ width: 54, height: 54, borderRadius: 27, backgroundColor: 'rgba(255,255,255,0.92)', alignItems: 'center', justifyContent: 'center', paddingLeft: 3 }}><PlayFull size={26} color={INK} /></View>
    {!!info && <View style={{ position: 'absolute', left: 8, bottom: 8, backgroundColor: 'rgba(255,255,255,0.92)', borderRadius: 9, paddingHorizontal: 8, paddingVertical: 2 }}><Txt style={{ color: '#2A1747', fontSize: 13 }}>{info}</Txt></View>}
  </Pressable>;
}
export function Doc({ m, fg }: { m: Msg; fg: string }) {
  const job = useSave((s) => (s.job?.id === m.id ? s.job : null)), busy = !!job;
  return <Pressable accessibilityRole="button" accessibilityLabel={`Ouvrir ${m.payload.name}`} onPress={() => { if (!busy) void keepFile(m, 'share'); }} style={{ flexDirection: 'row', alignItems: 'center', gap: 11, minWidth: 200, maxWidth: 250 }}><View style={{ width: 44, height: 44, borderRadius: 13, backgroundColor: 'rgba(128,128,150,0.22)', alignItems: 'center', justifyContent: 'center' }}>{busy ? <Download size={21} color={fg} /> : <FileText size={21} color={fg} />}</View><View style={{ flex: 1 }}><Txt bold n={2} style={{ color: fg, fontSize: 15 }}>{m.payload.name || 'Document'}</Txt><Txt style={{ color: fg, fontSize: 13, opacity: 0.8 }}>{sizeText(m.payload.size)}</Txt></View></Pressable>;
}
export const Place = ({ m, fg }: { m: Msg; fg: string }) => <Pressable accessibilityRole="link" accessibilityLabel="Ouvrir la position sur une carte" onPress={() => void Linking.openURL(`https://www.google.com/maps/search/?api=1&query=${m.payload.lat},${m.payload.lng}`)} style={{ flexDirection: 'row', alignItems: 'center', gap: 11 }}><MapPin size={26} color={fg} /><View><Txt bold style={{ color: fg }}>Position partagée</Txt><Txt style={{ color: fg, fontSize: 14, opacity: 0.85 }}>Ouvrir sur une carte</Txt></View></Pressable>;
export function ContactCard({ m, fg }: { m: Msg; fg: string }) {
  const p = usePerson(m.payload.user), n = useNav();
  return <Pressable accessibilityRole="button" onPress={() => m.payload.user && n.navigate('Person', { id: m.payload.user })} style={{ flexDirection: 'row', alignItems: 'center', gap: 11, minWidth: 190 }}><Avatar p={p} size={44} /><View style={{ flex: 1 }}><Txt bold style={{ color: fg }}>{p?.name ?? m.body}</Txt><Txt style={{ color: fg, fontSize: 14, opacity: 0.85 }}>{p?.username ? `@${p.username}` : 'Voir le contact'}</Txt></View></Pressable>;
}
export function Poll({ m, fg, me }: { m: Msg; fg: string; me: string }) {
  // Dans un canal, je ne vois que mon vote : les totaux viennent de la base
  const o = m.payload.options ?? [], t_ = tallyOf(m.tally), count = (i: number) => Math.max(t_.votes(i), m.poll_votes.filter((x) => x.choice === i).length), n = o.reduce((a, _, i) => a + count(i), 0);
  return <View style={{ gap: 8, width: 244 }}><Txt bold style={{ color: fg }}>{m.body}</Txt>{o.map((t, i) => { const v = count(i), mine = m.poll_votes.some((x) => x.user_id === me && x.choice === i), k = n ? v / n : 0; return <Pressable key={i} accessibilityRole="radio" accessibilityState={{ checked: mine }} onPress={() => void attempt(() => quickMsg(m, { poll_votes: [...m.poll_votes.filter((x) => x.user_id !== me), { user_id: me, choice: i }] }, () => rpc('vote_poll', { m: m.id, p_choice: i })))} style={{ borderRadius: 13, overflow: 'hidden', backgroundColor: 'rgba(128,128,150,0.18)', minHeight: 44, justifyContent: 'center', paddingHorizontal: 12, borderWidth: mine ? 1.5 : 0, borderColor: fg }}><View style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: `${Math.round(k * 100)}%`, backgroundColor: 'rgba(128,128,150,0.3)' }} /><View style={{ flexDirection: 'row', gap: 8 }}><Txt style={{ color: fg, flex: 1, fontSize: 15 }}>{t}</Txt><Txt bold style={{ color: fg, fontSize: 15 }}>{`${Math.round(k * 100)} %`}</Txt></View></Pressable>; })}<Txt style={{ color: fg, fontSize: 13, opacity: 0.85 }}>{n ? `${n} vote${n > 1 ? 's' : ''}` : 'Aucun vote pour le moment'}</Txt></View>;
}
/** Progression d'un téléchargement, avec « Annuler ». */
export function SaveBar({ top }: { top: number }) {
  const j = useSave((s) => s.job); if (!j) return null;
  return <View pointerEvents="box-none" style={{ position: 'absolute', top, left: 16, right: 16, alignItems: 'center' }}><View style={{ width: '100%', maxWidth: 420, backgroundColor: '#13203F', borderRadius: 14, paddingLeft: 14, paddingRight: 4, paddingVertical: 4, gap: 4 }}>
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}><Txt n={1} style={{ color: '#fff', fontSize: 14, flex: 1 }}>{`${j.goal === 'save' ? 'Enregistrement' : 'Préparation'} : ${j.pct} %`}</Txt><Pressable accessibilityRole="button" accessibilityLabel="Annuler le téléchargement" onPress={stopSave} style={{ minHeight: 44, paddingHorizontal: 12, justifyContent: 'center' }}><Txt bold style={{ color: '#D9B8FF', fontSize: 14 }}>Annuler</Txt></Pressable></View>
    <View accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: 100, now: j.pct }} style={{ height: 4, borderRadius: 2, marginRight: 10, marginBottom: 6, backgroundColor: 'rgba(255,255,255,0.18)', overflow: 'hidden' }}><View style={{ width: `${j.pct}%`, height: 4, backgroundColor: '#4A90FF' }} /></View>
  </View></View>;
}
/** Même barre hors de la visionneuse : fermer la vidéo n'interrompt pas l'enregistrement. */
export const SaveBanner = () => <SaveBar top={useSafeAreaInsets().top + 64} />;
const useView = create<{ m: Msg | null; uri?: string }>(() => ({ m: null }));
/** Photo ou vidéo en plein écran. Elle s'ouvre au-dessus de l'app : la discussion n'est pas redessinée. */
export const openView = (m: Msg, uri?: string) => useView.setState({ m, uri: uri ?? mine(m) }, true);
const closeView = () => { if (useSave.getState().job?.goal === 'share') stopSave(); useView.setState({ m: null }, true); }; // pas de menu de partage qui surgit après la fermeture
export function Viewer() {
  const { m, uri } = useView(), { call } = useCalls();
  useEffect(() => { if (call.phase !== 'idle') closeView(); }, [call.phase]); // un appel qui arrive passe devant
  return m ? <Full key={m.id} m={m} uri={uri} /> : null;
}
function Full({ m, uri }: { m: Msg; uri?: string }) {
  const t = useSafeAreaInsets().top, film = m.kind === 'video', path = m.payload.path, shut = !!m.payload.fk, [now] = useState(() => uri ?? (film && !shut ? linkNow('attachments', path) : undefined)), [go, setGo] = useState(!film), pct = useGet((s) => s[m.id]);
  const q = useLink('attachments', path, film && !shut && !now), pic = usePicture('attachments', path, !film && !shut && !now), clear = useClear(m, !now), src = shut ? clear : film ? q : pic, url = now ?? (film && !shut && q.isFetching ? undefined : src.data), busy = useSave((s) => !!s.job), soft = jpeg(m.thumb ?? m.payload.thumb ?? sentFiles.get(m.id)?.thumb ?? client.getQueryData<string>(['poster', m.id]));
  useEffect(() => { if (film) holdFilms(); }, []); // tout le réseau est pour celle qu'on regarde
  // La page et son aperçu d'abord, le lecteur juste après : ouvrir la vidéo ne fige pas l'écran
  useEffect(() => { if (go) return; const f = requestAnimationFrame(() => setGo(true)); return () => cancelAnimationFrame(f); }, [go]);
  return (
    <Layer close={closeView}>
      <StatusBar style="light" />
      <View style={{ flex: 1, backgroundColor: '#000', alignItems: 'center', justifyContent: 'center' }}>
        {!url || !go ? src.isError && !url ? <Failed text={film ? 'Vidéo indisponible.' : 'Photo indisponible.'} on={() => void src.refetch()} /> : <><Still soft={soft} />{pct !== undefined && <Txt bold style={{ color: '#fff', fontSize: 16, backgroundColor: 'rgba(20,24,40,0.75)', borderRadius: 14, paddingHorizontal: 14, paddingVertical: 6, overflow: 'hidden' }}>{`${pct} %`}</Txt>}</> : film ? <Film key={url} url={url} soft={soft} /> : <><Still soft={soft} calm /><Pic uri={url} style={{ width: '100%', height: '100%' }} fit="contain" keep={!m.expires_at} label={m.body || 'Photo'} /></>}
        <View pointerEvents="box-none" style={{ position: 'absolute', top: t + 14, left: 16, right: 16, flexDirection: 'row', alignItems: 'center', gap: 10 }}><Ico icon={X} label="Fermer" on={closeView} color="#fff" bg="rgba(40,40,50,0.85)" /><View pointerEvents="none" style={{ flex: 1 }} />{!!path && <><Ico icon={Share2} label="Partager" off={busy} on={() => void keepFile(m, 'share')} color="#fff" bg="rgba(40,40,50,0.85)" /><Pressable accessibilityRole="button" accessibilityLabel="Enregistrer dans la galerie" accessibilityState={{ disabled: busy }} disabled={busy} onPress={() => void keepFile(m, 'save')} hitSlop={4} style={({ pressed }) => ({ height: 46, borderRadius: 23, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: 'rgba(40,40,50,0.85)', opacity: busy ? 0.4 : pressed ? 0.65 : 1 })}><Download size={20} color="#fff" strokeWidth={1.8} /><Txt style={{ color: '#fff', fontSize: 15 }}>Enregistrer</Txt></Pressable></>}</View>
        <SaveBar top={t + 72} />
      </View>
    </Layer>
  );
}
const Failed = ({ text, on }: { text: string; on: () => void }) => <View style={{ alignItems: 'center', gap: 6 }}><Txt style={{ color: '#fff' }}>{text}</Txt><Pressable accessibilityRole="button" onPress={on} style={{ minHeight: 46, paddingHorizontal: 18, justifyContent: 'center' }}><Txt bold style={{ color: '#D9B8FF' }}>Réessayer</Txt></Pressable></View>;
/** En attendant la photo ou la vidéo : son aperçu en plein écran, jamais une roue. */
export const Still = ({ soft, calm }: { soft?: string; calm?: boolean }) => <View pointerEvents="none" style={{ position: 'absolute', inset: 0, justifyContent: 'center' }}>{!!soft && <Pic uri={soft} style={{ position: 'absolute', inset: 0 }} fit="contain" />}{!calm && <Calm light />}</View>;
export function Film({ url, loop, onEnd, soft, low }: { url: string; loop?: boolean; onEnd?: () => void; soft?: string; low?: boolean }) {
  // Sur Android, le lecteur attend d'ordinaire deux secondes de vidéo avant de commencer. Une bonne connexion n'en a pas besoin
  // Ce qui a déjà été lu reste sur le téléphone : revoir la vidéo ne la retélécharge pas
  const p = useVideoPlayer({ uri: url, useCaching: url.startsWith('http') }, (x) => { x.loop = !!loop; if (Platform.OS === 'android') x.bufferOptions = { minBufferForPlayback: level() ? 1.5 : 0.6 }; x.play(); }), [state, setState] = useState<string>('loading'), [began, setBegan] = useState(false);
  useEffect(() => { const s = p.addListener('statusChange', (e) => { setState(e.status); if (e.status === 'readyToPlay') setBegan(true); }); return () => s.remove(); }, [p]);
  useEffect(() => { if (!onEnd) return; const s = p.addListener('playToEnd', onEnd); return () => s.remove(); }, [p, onEnd]);
  return <View style={{ width: '100%', height: '100%', justifyContent: 'center' }}><VideoView player={p} style={{ width: '100%', height: '100%' }} contentFit="contain" nativeControls={false} />{state === 'error' ? <View style={{ position: 'absolute', alignSelf: 'center' }}><Failed text="Lecture interrompue." on={() => { setState('loading'); void p.replaceAsync(url).then(() => p.play()).catch(() => setState('error')); }} /></View> : state === 'loading' ? <Still soft={began ? undefined : soft} /> : null}{!onEnd && state !== 'error' && <Controls p={p} low={low} />}</View>;
}

