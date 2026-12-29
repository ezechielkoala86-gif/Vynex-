import { RecordingPresets, requestRecordingPermissionsAsync, setAudioModeAsync, useAudioRecorder, useAudioRecorderState } from 'expo-audio';
import { BarChart3, Camera, Eye, FileText, Image as Img, MapPin, Mic, Navigation, Plus, Send, Smile, Sparkles, Trash2, UserRound, X } from 'lucide-react-native';
import { useEffect, useRef, useState } from 'react';
import { Image, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { attempt, sheet, toast } from '../../core/dialog';
import { fetchFriends } from '../../core/profiles';
import { level } from '../../core/reseau';
import { useTheme } from '../../core/theme';
import { Button, Empty, Field, Ico, Item, Txt } from '../../core/ui';
import { Avatar, clock } from '../calls/ui';
import { DraftTools, helpWrite, Suggest } from '../ai/tools';
import { preview, type Kind, type Msg, type Payload } from './data';
import { pickDocs, pickMedia, takePhoto, whereAmI } from './media';
import { STICKERS } from './stickers';
import { hush } from './voice';
import { shareLive } from './live';
import type { LocalFile } from './outbox';

const EMO = '😀 😂 🤣 😊 😍 🥰 😘 😎 🤩 🤔 😅 😢 😭 😡 😱 🥳 😴 🤗 🙄 😉 👍 👎 👏 🙏 💪 👋 🤝 👌 ✌️ 🤞 ❤️ 💔 💯 🔥 ✨ 🎉 🎂 🎁 🌹 ☀️ 🌙 ⭐ ⚽ 🏆 🎵 📸 🍲 🍚 🍗 🥭 ☕ 🥤 🚗 🏍️ ✈️ 🏠 💼 💰 📱 ✅'.split(' ');
const STICK = '🐘 🦁 🐐 🐓 🦋 🌍 🥁 💃 🕺 👑 🤴 👸 🫶 🙌 💥 🚀 🎯 🏅'.split(' ');
export type Send = (kind: Kind, body: string, payload?: Payload, file?: LocalFile) => void;

function PollForm({ send, close }: { send: Send; close: () => void }) {
  const [q, setQ] = useState(''), [o, setO] = useState(['', '']), list = o.map((x) => x.trim()).filter(Boolean);
  return <><Field label="Question" value={q} onChangeText={setQ} maxLength={200} />{o.map((v, i) => <Field key={i} label={`Réponse ${i + 1}`} value={v} onChangeText={(t) => setO(o.map((x, j) => (j === i ? t : x)))} maxLength={80} />)}{o.length < 8 && <Button label="Ajouter une réponse" kind="soft" onPress={() => setO([...o, ''])} />}<Button label="Envoyer le sondage" disabled={!q.trim() || list.length < 2 || new Set(list).size < list.length} onPress={() => { send('poll', q.trim(), { options: list }); close(); }} /></>;
}
function ContactForm({ send, me, close }: { send: Send; me: string; close: () => void }) {
  const q = useQuery({ queryKey: ['friends'], queryFn: () => fetchFriends(me) });
  return q.data?.length ? <>{q.data.map((p) => <Pressable key={p.id} accessibilityRole="button" onPress={() => { send('contact', p.name, { user: p.id }); close(); }} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 56 }}><Avatar p={p} size={42} /><Txt bold>{p.name}</Txt></Pressable>)}</> : <Empty q={q} title="Aucun ami à partager" />;
}
/** Ramène les mesures du micro à 32 barres. */
const squeeze = (l: number[]) => Array.from({ length: 32 }, (_, i) => { const a = Math.floor((i * l.length) / 32), b = Math.max(a + 1, Math.floor(((i + 1) * l.length) / 32)); return Math.max(...l.slice(a, b)); });
const REC = { ...RecordingPresets.HIGH_QUALITY, isMeteringEnabled: true, numberOfChannels: 1, sampleRate: 24000, bitRate: 32000 }, LIGHT = { ...REC, sampleRate: 16000, bitRate: 20000 }; // réglés pour la voix : quatre fois plus léger, davantage si la connexion est très lente
export function Composer({ me, conv, send, onType, reply, clearReply, edit, clearEdit, saveEdit, draft, context, suggest }: {
  me: string; conv: string; send: Send; onType: () => void; reply: Msg | null; clearReply: () => void; edit: Msg | null; clearEdit: () => void; saveEdit: (t: string) => Promise<boolean>; draft?: string; context: () => string; suggest?: string;
}) {
  const c = useTheme(), [text, setText] = useState(draft ?? ''), [panel, setPanel] = useState<'' | 'emoji' | 'stick'>(''), [busy, setBusy] = useState(false);
  const rec = useAudioRecorder(REC), st = useAudioRecorderState(rec, 200), [recording, setRecording] = useState(false), loud = useRef(-160), wave = useRef<number[]>([]);
  useEffect(() => { if (!recording || st.metering === undefined) return; loud.current = Math.max(loud.current, st.metering); wave.current.push(Math.round(Math.max(0, Math.min(1, (st.metering + 55) / 50)) * 100)); }, [recording, st.durationMillis]);
  useEffect(() => { if (edit) setText(edit.body); }, [edit?.id]);
  const go = async () => { const t = text.trim(); if (!t || busy) return; if (edit) { setBusy(true); if (await saveEdit(t)) setText(''); setBusy(false); return; } send('text', t); setText(''); setPanel(''); };
  const media = (f: () => Promise<{ kind: 'image' | 'video'; file: LocalFile }[]>) => void attempt(async () => { const l = await f(); l.forEach((x, i) => send(x.kind, i === 0 ? text.trim() : '', undefined, x.file)); if (l.length) setText(''); });
  const startRec = () => attempt(async () => { if (!(await requestRecordingPermissionsAsync()).granted) return toast('Autorisez le micro dans les réglages du téléphone.'); hush(); await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true }); loud.current = -160; wave.current = []; await rec.prepareToRecordAsync(level() === 2 ? LIGHT : REC); rec.record(); setRecording(true); });
  const stopRec = (keep: boolean) => attempt(async () => {
    const d = (st.durationMillis ?? 0) / 1000; setRecording(false); await rec.stop(); await setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true });
    if (!keep || !rec.uri) return; if (d < 0.8) return toast('Vocal trop court.');
    if (loud.current > -160 && loud.current < -50) toast('Votre micro n\'a presque rien capté. Vérifiez qu\'il n\'est pas couvert ou utilisé par une autre app.');
    send('voice', '', undefined, { uri: rec.uri, mime: 'audio/mp4', size: (await (await fetch(rec.uri)).arrayBuffer()).byteLength, name: 'vocal.m4a', duration: Math.round(d * 10) / 10, ...(wave.current.some((x) => x > 0) && { wave: squeeze(wave.current) }) });
  });
  const plus = () => sheet({ title: 'Envoyer', body: (close) => { const it = (icon: typeof Img, label: string, on: () => void, sub?: string) => <Item key={label} icon={icon} label={label} sub={sub} on={() => { close(); on(); }} />; return <View>
    {it(Img, 'Photos, vidéos et GIF', () => media(() => pickMedia()), 'Vidéos jusqu\'à 10 minutes')}{it(Camera, 'Filmer ou photographier', () => media(() => takePhoto(true)))}{it(Eye, 'Photo ou vidéo à vue unique', () => void attempt(async () => (await pickMedia(['images', 'videos'], false)).forEach((x) => send(x.kind, '', { once: true }, x.file))), 'Elle ne s\'ouvre qu\'une fois')}{it(FileText, 'Document', () => void attempt(async () => (await pickDocs()).forEach((f) => send('file', '', undefined, f))), '50 Mo au maximum')}
    {it(BarChart3, 'Sondage', () => sheet({ title: 'Nouveau sondage', body: (x) => <PollForm send={send} close={x} /> }))}{it(UserRound, 'Contact', () => sheet({ title: 'Partager un contact', body: (x) => <ContactForm send={send} me={me} close={x} /> }))}{it(MapPin, 'Ma position', () => void attempt(async () => { const p = await whereAmI(); if (p) send('location', '', p); }), 'Envoyée une seule fois, sans suivi')}{it(Navigation, 'Position en direct', () => shareLive(conv), 'Pendant 15 minutes, 1 heure ou 8 heures')}{it(Sparkles, 'Aide de Vynex AI', () => helpWrite(text.trim(), setText, context), text.trim() ? 'Corriger, reformuler, traduire ou changer de ton' : 'Écrire à partir d\'une idée, ou proposer une réponse')}</View>; } });
  if (recording) return <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12 }}><Ico icon={Trash2} label="Supprimer le vocal" on={() => void stopRec(false)} color={c.danger} /><View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 9 }}><View style={{ width: 11, height: 11, borderRadius: 6, backgroundColor: c.danger }} /><Txt bold>{clock(Math.floor((st.durationMillis ?? 0) / 1000))}</Txt><View style={{ flex: 1, height: 30, flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', gap: 2, overflow: 'hidden' }}>{wave.current.slice(-34).map((x, i) => <View key={i} style={{ width: 3, height: 4 + x * 0.24, borderRadius: 2, backgroundColor: c.fill }} />)}</View></View><Ico icon={Send} label="Envoyer le vocal" on={() => void stopRec(true)} color={c.onMain} bg={c.fill} size={50} /></View>;
  return (
    <View style={{ borderTopWidth: StyleSheet.hairlineWidth, borderColor: c.line, backgroundColor: c.bg }}>
      {(reply || edit) && <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingLeft: 16, paddingRight: 8, paddingTop: 8 }}><View style={{ width: 3, alignSelf: 'stretch', borderRadius: 2, backgroundColor: c.fill }} /><View style={{ flex: 1 }}><Txt bold style={{ fontSize: 14, color: c.main }}>{edit ? 'Modifier le message' : 'Répondre'}</Txt><Txt dim n={1} style={{ fontSize: 14 }}>{preview((edit ?? reply)!.kind, (edit ?? reply)!.body)}</Txt></View><Ico icon={X} label="Annuler" on={() => { if (edit) { setText(''); clearEdit(); } else clearReply(); }} size={40} color={c.dim} bg="transparent" /></View>}
      <DraftTools text={text} set={setText} />{!text.trim() && !edit && !panel && <Suggest id={suggest} context={context} use={setText} />}
      <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 4, paddingHorizontal: 6, paddingVertical: 7 }}>
        <Ico icon={Plus} label="Ajouter" on={plus} size={46} off={!!edit} color={c.main} />
        <View style={{ flex: 1, flexDirection: 'row', alignItems: 'flex-end', backgroundColor: c.field, borderRadius: 23 }}>
          <TextInput accessibilityLabel="Message" value={text} onChangeText={(t) => { setText(t); if (t) onType(); }} placeholder="Écrire un message…" placeholderTextColor={c.dim} multiline maxLength={4000} style={{ flex: 1, minWidth: 0, minHeight: 46, maxHeight: 130, paddingLeft: 14, paddingVertical: 11, color: c.text, fontSize: 16 * c.size, fontFamily: 'Inter_400Regular' }} />
          <Ico icon={Smile} label="Émojis et autocollants" on={() => setPanel(panel ? '' : 'emoji')} size={46} bg="transparent" color={panel ? c.main : c.dim} />
        </View>
        {text.trim() || edit ? <Ico icon={Send} label="Envoyer" on={() => void go()} color={c.onMain} bg={c.fill} size={46} /> : <Ico icon={Mic} label="Enregistrer un vocal" on={() => void startRec()} color={c.main} bg={c.field} size={46} />}
      </View>
      {!!panel && <View style={{ height: 262 }}><View style={{ flexDirection: 'row', gap: 8, paddingHorizontal: 14, paddingBottom: 6 }}>{([['emoji', 'Émojis'], ['stick', 'Autocollants']] as const).map(([k, t]) => <Pressable key={k} accessibilityRole="tab" accessibilityLabel={t} accessibilityState={{ selected: panel === k }} onPress={() => setPanel(k)} style={{ minHeight: 40, paddingHorizontal: 14, borderRadius: 20, justifyContent: 'center', backgroundColor: panel === k ? c.bg2 : 'transparent' }}><Txt bold style={{ fontSize: 14, color: panel === k ? c.text : c.dim }}>{t}</Txt></Pressable>)}</View>
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ flexDirection: 'row', flexWrap: 'wrap', paddingHorizontal: 8, paddingBottom: 10 }}>{panel === 'stick' && Object.entries(STICKERS).map(([k, [e, image]]) => <Pressable key={k} accessibilityRole="button" accessibilityLabel={`Autocollant ${k}`} onPress={() => send('sticker', e, { st: k })} style={({ pressed }) => ({ width: '25%', aspectRatio: 1, padding: 6, transform: [{ scale: pressed ? 0.9 : 1 }] })}><Image source={image} fadeDuration={0} resizeMode="contain" style={{ width: '100%', height: '100%' }} /></Pressable>)}{(panel === 'emoji' ? EMO : STICK).map((e) => <Pressable key={e} accessibilityRole="button" accessibilityLabel={e} onPress={() => (panel === 'emoji' ? setText((t) => t + e) : send('sticker', e))} style={{ width: panel === 'emoji' ? '12.5%' : '16.66%', height: panel === 'emoji' ? 46 : 62, alignItems: 'center', justifyContent: 'center' }}><Txt style={{ fontSize: panel === 'emoji' ? 26 : 40, lineHeight: panel === 'emoji' ? 34 : 50 }}>{e}</Txt></Pressable>)}</ScrollView></View>}
    </View>
  );
}
