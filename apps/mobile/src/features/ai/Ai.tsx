import { useQuery } from '@tanstack/react-query';
import { setStringAsync } from 'expo-clipboard';
import { randomUUID } from 'expo-crypto';
import { AudioLines, Copy, FileText, Flag, History, Mic, Plus, RefreshCw, Send, Square, SquarePen, Trash2, Volume2, X, type IconType } from '../../core/icones';
import { useFocusEffect } from '@react-navigation/native';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, Image, KeyboardAvoidingView, Platform, Pressable, ScrollView, TextInput, View } from 'react-native';
import { client, ok } from '../../core/db';
import { attempt, sheet, toast, why } from '../../core/dialog';
import { nav, useNav, useTab } from '../../core/nav';
import { ago } from '../../core/profiles';
import { supabase } from '../../core/supabase';
import { usePrefs, useTheme } from '../../core/theme';
import { Button, Card, Empty, Field, Ico, Item, Line, Txt } from '../../core/ui';
import { reportAi } from '../people/actions';
import { LANGS, PROMPTS, streamAi, transcribeAudio, useModels, useServices, type AiMsg } from './api';
import { pickFile, pickImages, shown, snap, withText, type Piece } from './files';
import { askChange, MadeImage } from './Made';
import { Markdown } from './Markdown';
import { prepare } from './oral';
import { quiet, say, useDictation } from './speech';

const IDEAS = ['Crée une image d\'un marché coloré à Ouagadougou au coucher du soleil', 'Écris un message pour souhaiter un bon anniversaire', 'Donne-moi 5 idées de publications pour ma boutique'];
type Conv = { id: string; title: string; messages: AiMsg[]; updated_at: string };
const Act = ({ icon: I, label, on }: { icon: IconType; label: string; on: () => void }) => { const c = useTheme(); return <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={on} style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 42, paddingRight: 14, opacity: pressed ? 0.5 : 1 })}><I size={16} color={c.dim} strokeWidth={1.8} /><Txt dim style={{ fontSize: 14 }}>{label}</Txt></Pressable>; };
export function pickModel(close?: () => void) { sheet({ title: 'Modèle', body: (done) => <ModelList done={() => { done(); close?.(); }} /> }); }
/** Choix du modèle, partagé par la page Vynex AI et les paramètres. */
export function ModelList({ done }: { done?: () => void }) {
  const p = usePrefs(), q = useModels(), d = q.data;
  if (!d) return <Empty q={q} title="Modèles indisponibles" />;
  return <><Card>{d.models.map((x, i) => { const locked = x.plus && d.plan === 'free'; return <View key={x.id}>{i > 0 && <Line inset={14} />}<Item label={x.name} sub={`${x.about} (${x.model})`} picked={p.model === x.id} right={locked ? <Txt dim style={{ fontSize: 13 }}>Vynex Plus</Txt> : undefined} on={() => { if (locked) { done?.(); return nav.navigate('Plans'); } p.set({ model: x.id }); done?.(); }} /></View>; })}</Card><Txt dim style={{ fontSize: 14 }}>{`${d.used} demande${d.used > 1 ? 's' : ''} sur ${d.limit} aujourd'hui.`}</Txt></>;
}
export function Ai() {
  const c = useTheme(), n = useNav(), s = useServices(), models = useModels().data, linked = usePrefs((x) => x.ai), model = usePrefs((x) => x.model), setP = usePrefs((x) => x.set);
  const [m, setM] = useState<AiMsg[]>([]), [id, setId] = useState<string>(randomUUID), [t, setT] = useState(''), [pieces, setPieces] = useState<Piece[]>([]), [busy, setBusy] = useState(false), [drawing, setDrawing] = useState(false), [looking, setLooking] = useState(false), field = useRef<React.ComponentRef<typeof TextInput>>(null), [bad, setBad] = useState(''), [hear, setHear] = useState(false), [reading, setReading] = useState(-1), list = useRef<FlatList<AiMsg>>(null), run = useRef(0), ctl = useRef<AbortController>(undefined), stick = useRef(true);
  const mic = useDictation(() => void dictate()), off = s.data && !s.data.ia, now = models?.models.find((x) => x.id === model) ?? models?.models[0];
  const past = useQuery({ queryKey: ['ai-chats'], queryFn: async () => ok(await supabase.from('ai_conversations').select('id, title, messages, updated_at').order('updated_at', { ascending: false }).limit(60)) as Conv[] });
  useEffect(() => () => { ctl.current?.abort(); quiet(); }, []);
  // Page affichée : la liaison du mode vocal se prépare sur le téléphone, sans rien envoyer
  const here = useTab((x) => x.tab === 'ai') && linked && !!models?.direct?.on; useFocusEffect(useCallback(() => { if (!here) return; const x = setTimeout(prepare, 700); return () => clearTimeout(x); }, [here]));
  const ask = async (next: AiMsg[]) => {
    const k = ++run.current; quiet(); setReading(-1); setBad(''); setBusy(true); setDrawing(false); setLooking(false); setM(next); stick.current = true; ctl.current = new AbortController();
    try {
      const r = await streamAi(next.slice(-20), { conversation: id, model: now?.plus && models?.plan === 'free' ? 'rapide' : now?.id, stop: ctl.current.signal, drawing: () => { if (k === run.current) setDrawing(true); }, searching: () => { if (k === run.current) setLooking(true); }, on: (x) => { if (k === run.current) setM([...next, { role: 'assistant', content: x }]); } });
      if (k !== run.current) return; if (r.made) setM([...next, { role: 'assistant', content: r.text, ...r.made }]); setTimeout(() => void client.invalidateQueries({ queryKey: ['ai-chats'] }), ctl.current.signal.aborted ? 1200 : 0);
    } catch (e) { if (k === run.current) setBad(why(e)); } finally { void client.invalidateQueries({ queryKey: ['ai-models'] }); if (k === run.current) { setBusy(false); setDrawing(false); } }
  };
  const go = (text: string, base = m, p = pieces) => { if ((!text.trim() && !p.length) || busy) return; const images = p.filter((x) => x.kind === 'image').map((x) => x.data), files = p.filter((x) => x.kind === 'pdf').map((x) => ({ name: x.name, data: x.data })); setT(''); setPieces([]); void ask([...base, { role: 'user', content: withText(text.trim(), p), ...(images.length && { images }), ...(files.length && { files }), ...((images.length || files.length) && { joined: [...images.map(() => 'Image'), ...files.map((f) => f.name)] }) }]); };
  const stop = () => { ctl.current?.abort(); }, again = () => { const i = m.map((x) => x.role).lastIndexOf('user'); if (i >= 0 && !busy) void ask(m.slice(0, i + 1)); };
  const fresh = () => { run.current++; ctl.current?.abort(); quiet(); setReading(-1); setM([]); setId(randomUUID()); setBad(''); setBusy(false); setPieces([]); };
  const dictate = async () => { if (mic.on) { setHear(true); await attempt(async () => { const x = await transcribeAudio(await mic.finish()); if (x) setT((o) => (o ? `${o} ${x}` : x)); else toast('Aucune parole reconnue.'); }); setHear(false); } else await attempt(() => mic.start()); };
  const add = (f: () => Promise<Piece[]>) => void attempt(async () => { const x = await f(); setPieces((o) => [...o, ...x].slice(0, 4)); });
  const tool = (label: string, make: (x: string) => string) => sheet({ title: label, body: (close) => <Paste label={label} go={(x) => { close(); fresh(); go(make(x), [], []); }} /> });
  const plus = () => sheet({ title: 'Ajouter', actions: [{ label: 'Créer une image', on: () => { setT((x) => x || 'Crée une image de '); setTimeout(() => field.current?.focus(), 300); } }, { label: 'Images', on: () => add(() => pickImages(Math.max(1, 4 - pieces.length))) }, { label: 'Prendre une photo', on: () => add(snap) }, { label: 'Fichier PDF ou texte', on: () => add(pickFile) }, { label: 'Traduire un texte', on: () => sheet({ title: 'Traduire en', actions: LANGS.map((l) => ({ label: l, on: () => tool(`Traduire en ${l.toLowerCase()}`, (x) => PROMPTS.translate(x, l)) })) }) }, { label: 'Corriger un texte', on: () => tool('Corriger', PROMPTS.fix) }, { label: 'Reformuler un texte', on: () => tool('Reformuler', PROMPTS.rewrite) }] });
  const history = () => sheet({ title: 'Historique', body: (close) => past.data?.length ? <Card>{past.data.map((x) => <Item key={x.id} label={shown(x.title).text || 'Conversation'} sub={ago(x.updated_at)} on={() => { fresh(); setM(x.messages); setId(x.id); close(); }} right={<Ico icon={Trash2} label={`Supprimer ${x.title}`} color={c.danger} size={42} on={() => sheet({ title: 'Supprimer cette conversation ?', text: 'Elle sera effacée pour toujours.', actions: [{ label: 'Supprimer', danger: true, on: () => attempt(async () => { ok(await supabase.from('ai_conversations').delete().eq('id', x.id).select('id')); const pics = x.messages.flatMap((y) => (y.created ? [y.created] : [])); if (pics.length) void supabase.storage.from('ia').remove(pics); if (x.id === id) fresh(); await past.refetch(); }, 'Conversation supprimée') }] })} />} />)}</Card> : <Empty q={past} title="Aucune conversation" text="Les échanges avec Vynex AI apparaîtront ici." /> });
  const read = (i: number, x: string) => { if (reading === i) { quiet(); return setReading(-1); } quiet(); setReading(i); say(x, () => setReading((r) => (r === i ? -1 : r))); };
  const blockedBy = off ? <Empty title="Vynex AI n'est pas encore activé" text="L'assistant est prêt, mais le responsable de Vynex doit d'abord ajouter une clé OpenAI dans Supabase." action={{ label: 'Vérifier à nouveau', on: () => void s.refetch() }} /> : !linked ? <Empty title="Vynex AI est déconnecté" text="Rien n'est envoyé à OpenAI tant que l'assistant n'est pas réactivé." action={{ label: 'Réactiver Vynex AI', on: () => setP({ ai: true }) }} /> : null;
  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingLeft: 16, paddingRight: 6, minHeight: 62, borderBottomWidth: 1, borderColor: c.line }}><Txt bold n={1} style={{ flex: 1, fontSize: 22, lineHeight: 28 }}>Vynex AI</Txt><Ico icon={History} label="Historique" on={history} /><Ico icon={SquarePen} label="Nouvelle conversation" on={fresh} color={c.main} /></View>
      {blockedBy ?? <>
        <FlatList ref={list} data={m} keyExtractor={(_, i) => String(i)} contentContainerStyle={{ padding: 16, gap: 14, flexGrow: 1 }} keyboardShouldPersistTaps="handled" scrollEventThrottle={100} onScroll={(e) => { const { contentOffset: o, contentSize: z, layoutMeasurement: v } = e.nativeEvent; stick.current = z.height - v.height - o.y < 90; }} onContentSizeChange={() => { if (stick.current) list.current?.scrollToEnd({ animated: false }); }}
          ListEmptyComponent={<View style={{ flex: 1, justifyContent: 'flex-end', gap: 16, paddingVertical: 10 }}><Button label="Parler avec Vynex AI" icon={<AudioLines size={21} color={c.onMain} />} onPress={() => n.navigate('AiVoice')} /><Card>{IDEAS.map((x, i) => <View key={x}>{i > 0 && <Line inset={14} />}<Item label={x} on={() => go(x)} /></View>)}</Card></View>}
          ListFooterComponent={<>{busy && drawing ? <View style={{ width: 300, maxWidth: '100%', aspectRatio: 1, borderRadius: 16, backgroundColor: c.bg2, alignItems: 'center', justifyContent: 'center', gap: 12 }}><ActivityIndicator color={c.main} size="large" /><Txt dim>Création de l'image…</Txt><Txt dim style={{ fontSize: 13 }}>Cela peut prendre une minute.</Txt></View> : busy && m.at(-1)?.role === 'user' && <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, margin: 6 }}><ActivityIndicator color={c.main} accessibilityLabel="Vynex AI réfléchit" />{looking && <Txt dim>Recherche sur internet…</Txt>}</View>}{!!bad && <View style={{ gap: 4 }}><Txt style={{ color: c.danger }}>{bad}</Txt><View style={{ alignItems: 'flex-start' }}><Act icon={RefreshCw} label="Réessayer" on={again} /></View></View>}</>}
          renderItem={({ item: x, index: i }) => { if (x.role === 'user') { const v = shown(x.content), names = [...v.names, ...(x.images ? [] : x.joined ?? []), ...(x.images ? (x.files ?? []).map((f) => f.name) : [])]; return <View style={{ alignSelf: 'flex-end', maxWidth: '86%', alignItems: 'flex-end', gap: 6 }}>{x.images?.map((u, k) => <Image key={k} source={{ uri: u }} accessibilityLabel="Image jointe" style={{ width: 170, height: 130, borderRadius: 14 }} />)}{names.map((f, k) => <View key={k} style={{ flexDirection: 'row', alignItems: 'center', gap: 7, borderRadius: 12, borderWidth: 1, borderColor: c.line, paddingHorizontal: 11, paddingVertical: 7 }}><FileText size={16} color={c.main} /><Txt n={1} style={{ fontSize: 14 }}>{f}</Txt></View>)}{!!v.text && <View style={{ backgroundColor: c.bub, borderRadius: 18, borderBottomRightRadius: 5, paddingHorizontal: 13, paddingVertical: 9 }}><Txt style={{ color: '#FFFFFF' }}>{v.text}</Txt></View>}</View>; }
            const end = i === m.length - 1, live = end && busy; return <View>{!!x.content && <Markdown text={x.content} />}{!!x.created && <MadeImage created={x.created} alt={x.alt ?? ''} change={end && !busy ? () => { askChange(); field.current?.focus(); } : undefined} />}{!live && !!x.content && <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginTop: 2 }}><Act icon={Copy} label="Copier" on={() => { void setStringAsync(x.content); toast('Copié'); }} /><Act icon={reading === i ? Square : Volume2} label={reading === i ? 'Arrêter' : 'Écouter'} on={() => read(i, x.content)} />{end && <Act icon={RefreshCw} label="Régénérer" on={again} />}<Act icon={Flag} label="Signaler" on={() => reportAi(x.content)} /></View>}</View>; }} />
        <View style={{ paddingHorizontal: 6, paddingTop: 7, paddingBottom: 6, borderTopWidth: 1, borderColor: c.line }}>
          {!!pieces.length && <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingHorizontal: 8, paddingBottom: 8 }}>{pieces.map((p, i) => <View key={i} style={{ flexDirection: 'row', alignItems: 'center', gap: 6, height: 48, borderRadius: 12, backgroundColor: c.field, paddingLeft: p.preview ? 4 : 11, maxWidth: 210 }}>{p.preview ? <Image source={{ uri: p.preview }} style={{ width: 40, height: 40, borderRadius: 9 }} /> : <><FileText size={18} color={c.main} /><Txt n={1} style={{ fontSize: 14, flexShrink: 1 }}>{p.name}</Txt></>}<Ico icon={X} label={`Retirer ${p.name}`} size={38} color={c.dim} on={() => setPieces(pieces.filter((_, k) => k !== i))} /></View>)}</ScrollView>}
          <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 2 }}>
            <Ico icon={Plus} label="Ajouter un fichier" on={plus} color={c.main} off={busy || mic.on} />
            <View style={{ flex: 1, flexDirection: 'row', alignItems: 'flex-end', borderRadius: 16, backgroundColor: c.field }}>
              {mic.on || hear ? <View style={{ flex: 1, minHeight: 46, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14 }}>{hear ? <ActivityIndicator color={c.main} /> : <View style={{ width: 10 + mic.level * 14, height: 10 + mic.level * 14, borderRadius: 12, backgroundColor: c.danger }} />}<Txt dim>{hear ? 'Transcription…' : 'Je vous écoute…'}</Txt></View>
                : <TextInput ref={field} accessibilityLabel="Message pour Vynex AI" value={t} onChangeText={setT} placeholder="Demander à Vynex AI…" placeholderTextColor={c.dim} multiline maxLength={8000} style={{ flex: 1, minWidth: 0, minHeight: 46, maxHeight: 140, paddingLeft: 14, paddingVertical: 11, color: c.text, fontSize: 16 * c.size, fontFamily: 'Inter_400Regular' }} />}
              {!busy && !hear && <Ico icon={mic.on ? Square : Mic} label={mic.on ? 'Terminer la dictée' : 'Dicter'} on={() => void dictate()} color={mic.on ? c.danger : c.dim} />}
            </View>
            {busy ? <Ico icon={Square} label="Arrêter" on={stop} color={c.onMain} bg={c.fill} /> : t.trim() || pieces.length ? <Ico icon={Send} label="Envoyer" on={() => go(t)} color={c.onMain} bg={c.fill} off={mic.on || hear} /> : <Ico icon={AudioLines} label="Mode vocal" on={() => n.navigate('AiVoice')} color={c.main} off={mic.on || hear} />}
          </View>
          <Pressable accessibilityRole="button" accessibilityLabel="Changer de modèle" onPress={() => pickModel()} style={{ alignSelf: 'center', minHeight: 32, justifyContent: 'center' }}><Txt dim style={{ fontSize: 12.5 }}>{`${now ? `Modèle ${now.name}. ` : ''}L'IA peut se tromper.`}</Txt></Pressable>
        </View></>}
    </KeyboardAvoidingView>
  );
}
function Paste({ label, go }: { label: string; go: (t: string) => void }) { const [t, setT] = useState(''); return <><Field label="Texte" value={t} onChangeText={setT} multiline maxLength={8000} style={{ minHeight: 120 }} /><Button label={label} disabled={!t.trim()} onPress={() => go(t.trim())} /></>; }
