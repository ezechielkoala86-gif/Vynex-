import AsyncStorage from '@react-native-async-storage/async-storage';
import { setStringAsync } from 'expo-clipboard';
import { Languages, Sparkles, SpellCheck, type IconType } from '../../core/icones';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { File } from 'expo-file-system';
import { ActivityIndicator, Platform, Pressable, ScrollView, View } from 'react-native';
import { api } from '../../core/api';
import { confirm, sheet, toast, why } from '../../core/dialog';
import { usePrefs, useTheme } from '../../core/theme';
import { Button, Card, Field, Txt } from '../../core/ui';
import { ask1, LANGS, listOf, PROMPTS, transcribeAudio, VERS } from './api';

function Result({ run, use, close }: { run: () => Promise<string>; use?: (t: string) => void; close: () => void }) {
  const [t, setT] = useState(''), [e, setE] = useState(''), c = useTheme();
  useEffect(() => { let on = true; run().then((x) => on && setT(x), (x) => on && setE(why(x))); return () => { on = false; }; }, []);
  if (e) return <Txt style={{ color: c.danger }}>{e}</Txt>;
  if (!t) return <ActivityIndicator style={{ margin: 24 }} accessibilityLabel="Vynex AI réfléchit" />;
  return <><Card style={{ padding: 16 }}><Txt>{t}</Txt></Card><Txt dim style={{ fontSize: 14 }}>L'IA peut se tromper. Vérifiez avant d'envoyer.</Txt>{use && <Button label="Mettre dans mon message" onPress={() => { use(t); close(); }} />}<Button label="Copier" kind="soft" onPress={() => { void setStringAsync(t); toast('Copié'); }} /></>;
}
export const showAi = (title: string, run: () => Promise<string>, use?: (t: string) => void) => sheet({ title, body: (close) => <Result run={run} use={use} close={close} /> });
const LAST = 'vynex.lang';
/** Choix de la langue : la dernière utilisée en premier, la liste, ou n'importe quelle autre tapée à la main. */
function Pick({ text, use, close }: { text: string; use?: (x: string) => void; close: () => void }) {
  const c = useTheme(), [other, setOther] = useState(''), [last, setLast] = useState('');
  useEffect(() => { void AsyncStorage.getItem(LAST).then((x) => setLast(x ?? '')); }, []);
  const go = (lang: string) => { const l = lang.trim(); if (!l) return; void AsyncStorage.setItem(LAST, l); close(); showAi(`Traduction : ${l}`, () => ask1(PROMPTS.translate(text, l)), use); };
  return <>
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{[...new Set([last, ...LANGS].filter(Boolean))].map((l) => <Pressable key={l} accessibilityRole="button" accessibilityLabel={`Traduire en ${l}`} onPress={() => go(l)} style={({ pressed }) => ({ minHeight: 42, paddingHorizontal: 15, borderRadius: 21, justifyContent: 'center', backgroundColor: l === last ? c.fill : c.field, opacity: pressed ? 0.6 : 1 })}><Txt bold style={{ fontSize: 15, color: l === last ? c.onMain : c.text }}>{l}</Txt></Pressable>)}</View>
    <Field label="Autre langue" value={other} onChangeText={setOther} maxLength={40} onSubmitEditing={() => go(other)} />{!!other.trim() && <Button label={`Traduire en ${other.trim()}`} onPress={() => go(other)} />}</>;
}
/** La traduction se désactive dans les paramètres ; elle disparaît aussi quand Vynex AI est déconnecté. */
export const useTranslate = () => usePrefs((s) => s.ai && s.translate);
export const translate = (t: string, use?: (x: string) => void) => sheet({ title: 'Traduire en', text: 'Seul ce texte est envoyé à Vynex AI.', body: (close) => <Pick text={t} use={use} close={close} /> });
const Chip = ({ label, a11y, on, strong, off, icon: I }: { label: string; a11y: string; on: () => void; strong?: boolean; off?: boolean; icon?: IconType }) => { const c = useTheme(); return <Pressable accessibilityRole="button" accessibilityLabel={a11y} disabled={off} onPress={on} style={({ pressed }) => ({ minHeight: 34, maxWidth: 300, flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, borderRadius: 17, backgroundColor: strong ? c.fill : c.field, opacity: off || pressed ? 0.6 : 1 })}>{I && <I size={14} color={strong ? c.onMain : c.main} strokeWidth={2.2} />}<Txt bold n={1} style={{ fontSize: 14, flexShrink: 1, color: strong ? c.onMain : c.text }}>{label}</Txt></Pressable>; };
const Row = ({ children }: { children: ReactNode }) => <ScrollView horizontal keyboardShouldPersistTaps="handled" showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 7, paddingHorizontal: 10, paddingTop: 7, alignItems: 'center' }}>{children}</ScrollView>;
/** Apparaît pendant qu'on écrit, avant l'envoi : corriger, ou traduire. Rien ne part à l'IA tant qu'aucun bouton n'est touché ; le brouillon est remplacé par le résultat, et on peut revenir en arrière. */
export function DraftTools({ text, set }: { text: string; set: (t: string) => void }) {
  const ai = usePrefs((s) => s.ai), tr = useTranslate(), [last, setLast] = useState(''), [busy, setBusy] = useState(''), [before, setBefore] = useState<{ from: string; to: string } | null>(null), now = useRef(text);
  now.current = text;
  useEffect(() => { void AsyncStorage.getItem(LAST).then((x) => setLast(x ?? '')); }, [!!text.trim()]);
  if (!ai || !text.trim()) return null;
  const run = async (what: string, prompt: string) => {
    const from = text; setBusy(what);
    try { const to = (await ask1(prompt)).trim(); if (now.current === from) { if (to === from.trim()) toast('Aucune faute trouvée'); else { setBefore({ from, to }); set(to); } } } catch (e) { toast(why(e)); }
    setBusy('');
  };
  const go = (l: string) => { void AsyncStorage.setItem(LAST, l); setLast(l); void run('Traduction en cours', PROMPTS.translate(text.trim(), l)); };
  return <Row>
    {!!busy && <ActivityIndicator accessibilityLabel={busy} />}
    {before?.to === text && <Chip label="↩ Mon texte" a11y="Revenir à mon texte" off={!!busy} on={() => { set(before.from); setBefore(null); }} />}
    <Chip icon={SpellCheck} label="Corriger" a11y="Corriger les fautes de mon message" off={!!busy} on={() => void run('Correction en cours', PROMPTS.fix(text.trim()))} />
    {tr && <>{[...new Set([last, ...VERS].filter(Boolean))].map((l) => <Chip key={l} icon={l === last ? Languages : undefined} label={l} a11y={`Traduire mon message en ${l}`} strong={l === last} off={!!busy} on={() => go(l)} />)}<Chip label="Autre langue…" a11y="Traduire mon message dans une autre langue" off={!!busy} on={() => translate(text.trim(), set)} /></>}
  </Row>;
}
const OK = 'vynex.suggestions';
/** Réponses suggérées au dernier message reçu, seulement quand on touche le bouton. L'accord est demandé la première fois. */
export function Suggest({ id, context, use }: { id?: string; context: () => string; use: (t: string) => void }) {
  const on = usePrefs((s) => s.ai && s.suggest), [got, setGot] = useState<{ id: string; list: string[] } | null>(null), [busy, setBusy] = useState(false);
  if (!on || !id) return null;
  const list = got?.id === id ? got.list : [];
  const ask = async () => { setBusy(true); try { const l = listOf(await ask1(PROMPTS.replies(context()))).filter(Boolean).slice(0, 3); if (l.length) setGot({ id, list: l }); else toast('Aucune suggestion. Réessayez.'); } catch (e) { toast(why(e)); } setBusy(false); };
  const press = async () => { if (await AsyncStorage.getItem(OK)) return ask(); confirm('Suggérer des réponses ?', 'À chaque fois que vous touchez ce bouton, les derniers messages de la discussion, dont ceux des autres, sont envoyés à OpenAI pour proposer trois réponses. Cette question ne sera plus posée.', 'D\'accord', () => { void AsyncStorage.setItem(OK, '1'); void ask(); }, false); };
  return <Row>{busy ? <ActivityIndicator accessibilityLabel="Recherche de réponses" /> : list.length ? list.map((t) => <Chip key={t} label={t} a11y={`Répondre : ${t}`} on={() => use(t)} />) : <Chip icon={Sparkles} label="Suggérer des réponses" a11y="Suggérer des réponses" on={() => void press()} />}</Row>;
}
function Idea({ use, close }: { use: (t: string) => void; close: () => void }) { const [t, setT] = useState(''); return <><Field label="Votre idée" value={t} onChangeText={setT} multiline maxLength={600} placeholder="Dire à Awa que j'arrive à 18 h avec le gâteau" style={{ minHeight: 80 }} /><Button label="Écrire le message" disabled={t.trim().length < 3} onPress={() => { close(); showAi('Votre message', () => ask1(PROMPTS.idea(t.trim())), use); }} /></>; }
/** L'IA n'agit que sur demande, avec le seul brouillon, sauf accord pour lire la discussion. */
export const helpWrite = (t: string, use: (x: string) => void, context: () => string) => { const tone = (label: string, how: string) => ({ label, on: () => showAi(label, () => ask1(PROMPTS.tone(t, how)), use) }), idea = { label: 'Écrire à partir d\'une idée', on: () => sheet({ title: 'Écrire à partir d\'une idée', body: (close) => <Idea use={use} close={close} /> }) }, reply = { label: 'Proposer une réponse', on: () => withChat('Proposition', PROMPTS.reply, context, use) };
  sheet({ title: 'Vynex AI', text: t ? 'Votre brouillon est envoyé à l\'IA seulement si vous choisissez une action.' : 'Rien n\'est envoyé tant que vous ne choisissez pas une action.', actions: t ? [
    { label: 'Corriger les fautes', on: () => showAi('Correction', () => ask1(PROMPTS.fix(t)), use) }, { label: 'Reformuler', on: () => showAi('Reformulation', () => ask1(PROMPTS.rewrite(t)), use) }, tone('Plus poli', 'plus poli et chaleureux'), tone('Plus professionnel', 'professionnel et clair'), tone('Plus court', 'beaucoup plus court'), ...(usePrefs.getState().translate ? [{ label: 'Traduire', on: () => translate(t, use) }] : []), reply] : [idea, reply] }); };
export const withChat = (title: string, prompt: (t: string) => string, context: () => string, use?: (t: string) => void) => confirm('Envoyer cette discussion à l\'IA ?', 'Les messages récents affichés, dont ceux des autres, seront envoyés à OpenAI pour cette demande seulement.', 'Envoyer à l\'IA', () => { const t = context(); if (!t) return toast('Cette discussion est vide.'); showAi(title, () => ask1(prompt(t)), use); }, false);
/** « open » : vocal d'une discussion chiffrée. Le serveur ne peut pas l'ouvrir : le téléphone envoie le son lui-même, à la demande de la personne. */
export const transcribe = (path: string, open?: () => Promise<string>) => showAi('Transcription', async () => (open ? await transcribeAudio(await base64Of(await open())) : (await api<{ text: string }>('POST', '/ai/transcribe', { path }, 70_000)).text) || 'Aucune parole reconnue.');
const base64Of = async (uri: string) => { if (Platform.OS !== 'web') return new File(uri).base64(); const b = new Uint8Array(await (await fetch(uri)).arrayBuffer()); let s = ''; for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode(...b.subarray(i, i + 8192)); return btoa(s); };
