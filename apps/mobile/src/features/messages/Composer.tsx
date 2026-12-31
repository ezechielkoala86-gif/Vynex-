import { BarChart3, Camera, Eye, FileText, Image as Img, MapPin, Mic, Navigation, Plus, Send, Smile, Sparkles, Trash2, UserRound, Wave, X } from '../../core/icones';
import { memo, useEffect, useRef, useState } from 'react';
import { Image, Pressable, ScrollView, StyleSheet, Text, TextInput, useWindowDimensions, View, type TextStyle } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { attempt, sheet, toast, why } from '../../core/dialog';
import { fetchFriends } from '../../core/profiles';
import { useTheme } from '../../core/theme';
import { Button, Empty, Field, Ico, Txt } from '../../core/ui';
import { Avatar, clock } from '../calls/ui';
import { DraftTools, helpWrite, Suggest } from '../ai/tools';
import { preview, type Kind, type Msg, type Payload } from './data';
import { pickAssets, pickDocs, pickMedia, sendAssets, shootAsset, whereAmI } from './media';
import { openPreview } from './preview';
import { STICKERS } from './stickers';
import { shareLive } from './live';
import { filled, type LocalFile } from './outbox';
import { armRec, readRec, startRec, stopRec } from './record';

const EMO = '😀 😂 🤣 😊 😍 🥰 😘 😎 🤩 🤔 😅 😢 😭 😡 😱 🥳 😴 🤗 🙄 😉 👍 👎 👏 🙏 💪 👋 🤝 👌 ✌️ 🤞 ❤️ 💔 💯 🔥 ✨ 🎉 🎂 🎁 🌹 ☀️ 🌙 ⭐ ⚽ 🏆 🎵 📸 🍲 🍚 🍗 🥭 ☕ 🥤 🚗 🏍️ ✈️ 🏠 💼 💰 📱 ✅'.split(' ');
const STICK = '🐘 🦁 🐐 🐓 🦋 🌍 🥁 💃 🕺 👑 🤴 👸 🫶 🙌 💥 🚀 🎯 🏅'.split(' ');
/** « wait » : le fichier n'est pas encore fini, la bulle s'affiche déjà. Rend l'identifiant du message. */
export type Send = (kind: Kind, body: string, payload?: Payload, file?: LocalFile, wait?: boolean) => string;

function PollForm({ send, close }: { send: Send; close: () => void }) {
  const [q, setQ] = useState(''), [o, setO] = useState(['', '']), list = o.map((x) => x.trim()).filter(Boolean);
  return <><Field label="Question" value={q} onChangeText={setQ} maxLength={200} />{o.map((v, i) => <Field key={i} label={`Réponse ${i + 1}`} value={v} onChangeText={(t) => setO(o.map((x, j) => (j === i ? t : x)))} maxLength={80} />)}{o.length < 8 && <Button label="Ajouter une réponse" kind="soft" onPress={() => setO([...o, ''])} />}<Button label="Envoyer le sondage" disabled={!q.trim() || list.length < 2 || new Set(list).size < list.length} onPress={() => { send('poll', q.trim(), { options: list }); close(); }} /></>;
}
function ContactForm({ send, me, close }: { send: Send; me: string; close: () => void }) {
  const q = useQuery({ queryKey: ['friends'], queryFn: () => fetchFriends(me) });
  return q.data?.length ? <>{q.data.map((p) => <Pressable key={p.id} accessibilityRole="button" onPress={() => { send('contact', p.name, { user: p.id }); close(); }} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 56 }}><Avatar p={p} size={42} /><Txt bold>{p.name}</Txt></Pressable>)}</> : <Empty q={q} title="Aucun ami à partager" />;
}
const SMALL = { width: '12.5%', height: 46, fontSize: 26, lineHeight: 46, textAlign: 'center' } as const, LARGE = { width: '16.66%', height: 62, fontSize: 40, lineHeight: 62, textAlign: 'center' } as const;
/** Émojis à toucher. Un seul élément chacun : le panneau s'ouvre sans attendre. */
const Faces = ({ list, style, on }: { list: string[]; style: TextStyle; on: (e: string) => void }) => <>{list.map((e) => <Text key={e} accessibilityRole="button" accessibilityLabel={e} allowFontScaling={false} suppressHighlighting onPress={() => on(e)} style={style}>{e}</Text>)}</>;
/** Ramène les mesures du micro à 32 barres. */
const squeeze = (l: number[]) => Array.from({ length: 32 }, (_, i) => { const a = Math.floor((i * l.length) / 32), b = Math.max(a + 1, Math.floor(((i + 1) * l.length) / 32)); return Math.max(...l.slice(a, b)); });
/** Une case du menu « Envoyer » : un rond de couleur et son nom. */
const Tile = ({ icon: I, label, tint, on }: { icon: typeof Img; label: string; tint: string; on: () => void }) => <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={on} style={({ pressed }) => ({ width: '33.33%', alignItems: 'center', gap: 7, paddingVertical: 10, paddingHorizontal: 4, opacity: pressed ? 0.65 : 1 })}><View style={{ width: 58, height: 58, borderRadius: 29, backgroundColor: tint, alignItems: 'center', justifyContent: 'center' }}><I size={26} color="#fff" /></View><Txt style={{ fontSize: 13, textAlign: 'center' }}>{label}</Txt></Pressable>;
/** Barre d'enregistrement. Elle remplace le champ dès qu'on touche le micro : lui démarre aussitôt derrière, le point devient rouge quand il écoute. */
function Recorder({ send, end }: { send: Send; end: () => void }) {
  const c = useTheme(), { width } = useWindowDimensions(), [s, setS] = useState(-1), loud = useRef(-160), wave = useRef<number[]>([]), over = useRef(false);
  useEffect(() => {
    let timer: ReturnType<typeof setInterval> | undefined;
    const stop = () => { over.current = true; end(); };
    startRec(() => over.current).then((ok) => {
      if (over.current) return; if (!ok) { toast('Autorisez le micro dans les réglages du téléphone.'); return stop(); }
      setS(0); timer = setInterval(() => { if (over.current) return clearInterval(timer); const r = readRec(); if (r.loud !== undefined) { loud.current = Math.max(loud.current, r.loud); wave.current.push(Math.round(Math.max(0, Math.min(1, (r.loud + 55) / 50)) * 100)); } setS(r.s); }, 200);
    }).catch((e) => { if (!over.current) { toast(why(e)); stop(); } });
    return () => { clearInterval(timer); if (!over.current) { over.current = true; void stopRec(); } }; // page quittée sans envoyer : rien n'est gardé
  }, []);
  const finish = (keep: boolean) => {
    if (over.current) return; over.current = true; const r = readRec(), d = s < 0 ? 0 : r.s; end();
    if (!keep || d < 0.8) { void stopRec(); if (keep) toast('Vocal trop court.'); return; }
    if (loud.current > -160 && loud.current < -50) toast('Votre micro n\'a presque rien capté. Vérifiez qu\'il n\'est pas couvert ou utilisé par une autre app.');
    // Le vocal s'affiche tout de suite ; le téléphone finit d'écrire son fichier, puis il part
    const id = send('voice', '', undefined, { uri: r.uri, mime: 'audio/mp4', size: 0, name: 'vocal.m4a', duration: Math.round(d * 10) / 10, ...(wave.current.some((x) => x > 0) && { wave: squeeze(wave.current) }) }, true);
    stopRec().then((f) => filled(id, f)).catch(() => filled(id, null));
  };
  return <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12 }}><Ico icon={Trash2} label="Supprimer le vocal" on={() => finish(false)} color={c.danger} /><View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 9 }}><View style={{ width: 11, height: 11, borderRadius: 6, backgroundColor: s < 0 ? c.dim : c.danger }} /><Txt bold>{clock(Math.floor(Math.max(0, s)))}</Txt><View style={{ flex: 1, height: 28, overflow: 'hidden' }}><Wave wave={wave.current.slice(width < 350 ? -22 : -32)} color={c.fill} align="right" /></View></View><Ico icon={Send} label="Envoyer le vocal" on={() => finish(true)} color={c.onMain} bg={c.fill} size={50} /></View>;
}
/** « @ » dans un groupe : les membres dont le nom commence ainsi, à toucher. */
function Mentions({ text, names, set }: { text: string; names?: string; set: (t: string) => void }) {
  const c = useTheme(), at = names ? /(^|\s)@([^@\n]{0,24})$/.exec(text) : null;
  if (!at) return null;
  const typed = at[2].toLowerCase(), found = names!.split('\n').filter((n) => n.toLowerCase().startsWith(typed) && n.toLowerCase() !== typed.trim()).slice(0, 8);
  if (!found.length) return null;
  return <ScrollView horizontal keyboardShouldPersistTaps="handled" showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingHorizontal: 12, paddingTop: 8 }}>{found.map((n) => <Pressable key={n} accessibilityRole="button" accessibilityLabel={`Mentionner ${n}`} onPress={() => set(`${text.slice(0, text.length - at[2].length)}${n} `)} style={{ minHeight: 38, justifyContent: 'center', paddingHorizontal: 14, borderRadius: 19, backgroundColor: c.bg2 }}><Txt bold style={{ fontSize: 14, color: c.main }}>{`@${n}`}</Txt></Pressable>)}</ScrollView>;
}
export const Composer = memo(function Composer({ me, conv, send, onType, reply, clearReply, edit, clearEdit, saveEdit, draft, context, suggest, names, back }: {
  me: string; conv: string; send: Send; onType: () => void; reply: Msg | null; clearReply: () => void; edit: Msg | null; clearEdit: () => void; saveEdit: (t: string) => Promise<boolean>; draft?: string; context: () => string; suggest?: string; names?: string; back?: { text: string } | null;
}) {
  const c = useTheme(), [text, setText] = useState(draft ?? ''), [panel, setPanel] = useState<'' | 'emoji' | 'stick'>(''), [busy, setBusy] = useState(false);
  const [recording, setRecording] = useState(false);
  useEffect(() => { if (!recording) void armRec(); }, [recording]);
  useEffect(() => { if (edit) setText(edit.body); }, [edit?.id]);
  useEffect(() => { if (back) setText((t) => (t ? `${back.text}\n${t}` : back.text)); }, [back]); // envoi annulé : le texte revient
  const go = async () => { const t = text.trim(); if (!t || busy) return; if (edit) { setBusy(true); if (await saveEdit(t)) setText(''); setBusy(false); return; } send('text', t); setText(''); setPanel(''); };
  const media = (f: typeof pickAssets) => void attempt(async () => { const l = await f(); if (l.length) openPreview(l, text.trim(), (chosen, caption) => { setText(''); let words = caption; void attempt(() => sendAssets(chosen, (kind, file) => { const w = words; words = ''; return send(kind, w, undefined, file, true); }, filled)); }); });
  const plus = () => sheet({ title: 'Envoyer', body: (close) => { const it = (icon: typeof Img, label: string, on: () => void, tint: string) => <Tile key={label} icon={icon} label={label} tint={tint} on={() => { close(); on(); }} />; return <View style={{ flexDirection: 'row', flexWrap: 'wrap', paddingVertical: 6 }}>
    {it(Img, 'Photos, vidéos et GIF', () => media(pickAssets), '#1F6BFF')}{it(Camera, 'Filmer ou photographier', () => media(shootAsset), '#E0457B')}{it(Eye, 'Photo ou vidéo à vue unique', () => void attempt(async () => (await pickMedia(['images', 'videos'], false)).forEach((x) => send(x.kind, '', { once: true }, x.file))), '#7B4DE0')}{it(FileText, 'Document', () => void attempt(async () => (await pickDocs()).forEach((f) => send('file', '', undefined, f))), '#0E8F8A')}
    {it(BarChart3, 'Sondage', () => sheet({ title: 'Nouveau sondage', body: (x) => <PollForm send={send} close={x} /> }), '#C77700')}{it(UserRound, 'Contact', () => sheet({ title: 'Partager un contact', body: (x) => <ContactForm send={send} me={me} close={x} /> }), '#2F7DD1')}{it(MapPin, 'Ma position', () => void attempt(async () => { const p = await whereAmI(); if (p) send('location', '', p); }), '#178A55')}{it(Navigation, 'Position en direct', () => shareLive(conv), '#D2502F')}{it(Sparkles, 'Aide de Vynex AI', () => helpWrite(text.trim(), setText, context), '#5A50E0')}</View>; } });
  if (recording) return <Recorder send={send} end={() => setRecording(false)} />;
  return (
    <View style={{ borderTopWidth: StyleSheet.hairlineWidth, borderColor: c.line, backgroundColor: c.bg }}>
      {(reply || edit) && <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingLeft: 16, paddingRight: 8, paddingTop: 8 }}><View style={{ width: 3, alignSelf: 'stretch', borderRadius: 2, backgroundColor: c.fill }} /><View style={{ flex: 1 }}><Txt bold style={{ fontSize: 14, color: c.main }}>{edit ? 'Modifier le message' : 'Répondre'}</Txt><Txt dim n={1} style={{ fontSize: 14 }}>{preview((edit ?? reply)!.kind, (edit ?? reply)!.body)}</Txt></View><Ico icon={X} label="Annuler" on={() => { if (edit) { setText(''); clearEdit(); } else clearReply(); }} size={40} color={c.dim} bg="transparent" /></View>}
      <Mentions text={text} names={names} set={setText} />
      <DraftTools text={text} set={setText} />{!text.trim() && !edit && !panel && <Suggest id={suggest} context={context} use={setText} />}
      <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 4, paddingHorizontal: 6, paddingVertical: 7 }}>
        <Ico icon={Plus} label="Ajouter" on={plus} size={46} off={!!edit} color={c.main} />
        <View style={{ flex: 1, flexDirection: 'row', alignItems: 'flex-end', backgroundColor: c.field, borderRadius: 23 }}>
          <TextInput accessibilityLabel="Message" value={text} onChangeText={(t) => { setText(t); if (t) onType(); }} placeholder="Écrire un message…" placeholderTextColor={c.dim} multiline maxLength={4000} style={{ flex: 1, minWidth: 0, minHeight: 46, maxHeight: 130, paddingLeft: 14, paddingVertical: 11, color: c.text, fontSize: 16 * c.size, fontFamily: 'Inter_400Regular' }} />
          <Ico icon={Smile} label="Émojis et autocollants" on={() => setPanel(panel ? '' : 'emoji')} size={46} bg="transparent" color={panel ? c.main : c.dim} />
        </View>
        {text.trim() || edit ? <Ico icon={Send} label="Envoyer" on={() => void go()} color={c.onMain} bg={c.fill} size={46} /> : <Ico icon={Mic} label="Enregistrer un vocal" on={() => setRecording(true)} color={c.main} bg={c.field} size={46} />}
      </View>
      {!!panel && <View style={{ height: 262 }}><View style={{ flexDirection: 'row', gap: 8, paddingHorizontal: 14, paddingBottom: 6 }}>{([['emoji', 'Émojis'], ['stick', 'Autocollants']] as const).map(([k, t]) => <Pressable key={k} accessibilityRole="tab" accessibilityLabel={t} accessibilityState={{ selected: panel === k }} onPress={() => setPanel(k)} style={{ minHeight: 40, paddingHorizontal: 14, borderRadius: 20, justifyContent: 'center', backgroundColor: panel === k ? c.bg2 : 'transparent' }}><Txt bold style={{ fontSize: 14, color: panel === k ? c.text : c.dim }}>{t}</Txt></Pressable>)}</View>
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ flexDirection: 'row', flexWrap: 'wrap', paddingHorizontal: 8, paddingBottom: 10 }}>{panel === 'stick' && Object.entries(STICKERS).map(([k, [e, image]]) => <Pressable key={k} accessibilityRole="button" accessibilityLabel={`Autocollant ${k}`} onPress={() => send('sticker', e, { st: k })} style={({ pressed }) => ({ width: '25%', aspectRatio: 1, padding: 6, transform: [{ scale: pressed ? 0.9 : 1 }] })}><Image source={image} fadeDuration={0} resizeMode="contain" style={{ width: '100%', height: '100%' }} /></Pressable>)}{panel === 'emoji' ? <Faces list={EMO} style={SMALL} on={(e) => setText((t) => t + e)} /> : <Faces list={STICK} style={LARGE} on={(e) => send('sticker', e)} />}</ScrollView></View>}
    </View>
  );
});
