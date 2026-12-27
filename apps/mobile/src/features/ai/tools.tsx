import AsyncStorage from '@react-native-async-storage/async-storage';
import { setStringAsync } from 'expo-clipboard';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, View } from 'react-native';
import { api } from '../../core/api';
import { confirm, sheet, toast, why } from '../../core/dialog';
import { usePrefs, useTheme } from '../../core/theme';
import { Button, Card, Field, Txt } from '../../core/ui';
import { ask1, LANGS, PROMPTS } from './api';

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
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{[...new Set([last, ...LANGS].filter(Boolean))].map((l) => <Pressable key={l} accessibilityRole="button" accessibilityLabel={`Traduire en ${l}`} onPress={() => go(l)} style={({ pressed }) => ({ minHeight: 42, paddingHorizontal: 15, borderRadius: 21, justifyContent: 'center', backgroundColor: l === last ? c.main : c.field, opacity: pressed ? 0.6 : 1 })}><Txt bold style={{ fontSize: 15, color: l === last ? c.onMain : c.text }}>{l}</Txt></Pressable>)}</View>
    <Field label="Autre langue" value={other} onChangeText={setOther} maxLength={40} onSubmitEditing={() => go(other)} />{!!other.trim() && <Button label={`Traduire en ${other.trim()}`} onPress={() => go(other)} />}</>;
}
/** La traduction se désactive dans les paramètres ; elle disparaît aussi quand Vynex AI est déconnecté. */
export const useTranslate = () => usePrefs((s) => s.ai && s.translate);
export const translate = (t: string, use?: (x: string) => void) => sheet({ title: 'Traduire en', text: 'Seul ce texte est envoyé à Vynex AI. La traduction compte comme une demande.', body: (close) => <Pick text={t} use={use} close={close} /> });
/** Apparaît pendant qu'on écrit, avant l'envoi. Rien ne part à l'IA tant qu'aucune langue n'est touchée ; le brouillon est remplacé par la traduction. */
export function DraftTranslator({ text, set }: { text: string; set: (t: string) => void }) {
  const on = useTranslate(), c = useTheme(), [last, setLast] = useState(''), [busy, setBusy] = useState(false), [before, setBefore] = useState<{ from: string; to: string } | null>(null), now = useRef(text);
  now.current = text;
  useEffect(() => { void AsyncStorage.getItem(LAST).then((x) => setLast(x ?? '')); }, [!!text.trim()]);
  if (!on || !text.trim()) return null;
  const go = async (l: string) => {
    const from = text; setBusy(true); void AsyncStorage.setItem(LAST, l); setLast(l);
    try { const to = await ask1(PROMPTS.translate(from.trim(), l)); if (now.current === from) { setBefore({ from, to }); set(to); } } catch (e) { toast(why(e)); }
    setBusy(false);
  };
  const chip = (label: string, a11y: string, press: () => void, strong?: boolean) => <Pressable key={label} accessibilityRole="button" accessibilityLabel={a11y} disabled={busy} onPress={press} style={({ pressed }) => ({ minHeight: 34, paddingHorizontal: 12, borderRadius: 17, justifyContent: 'center', backgroundColor: strong ? c.main : c.field, opacity: busy || pressed ? 0.6 : 1 })}><Txt bold style={{ fontSize: 14, color: strong ? c.onMain : c.text }}>{label}</Txt></Pressable>;
  return <ScrollView horizontal keyboardShouldPersistTaps="handled" showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 7, paddingHorizontal: 10, paddingTop: 7, alignItems: 'center' }}>
    {busy ? <ActivityIndicator accessibilityLabel="Traduction en cours" /> : <Txt dim style={{ fontSize: 13 }}>Traduire :</Txt>}
    {before?.to === text && chip('↩ Mon texte', 'Revenir à mon texte', () => { set(before.from); setBefore(null); })}
    {[...new Set([last, 'Anglais', 'Français', 'Mooré', 'Dioula'].filter(Boolean))].map((l) => chip(l, `Traduire mon message en ${l}`, () => void go(l), l === last))}
    {chip('Autre…', 'Traduire mon message dans une autre langue', () => translate(text.trim(), set))}
  </ScrollView>;
}
/** L'IA n'agit que sur demande, avec le seul brouillon, sauf accord pour lire la discussion. */
export const helpWrite = (t: string, use: (x: string) => void, context: () => string) => sheet({ title: 'Vynex AI', text: 'Votre brouillon est envoyé à l\'IA seulement si vous choisissez une action.', actions: [
  { label: 'Corriger les fautes', on: () => showAi('Correction', () => ask1(PROMPTS.fix(t)), use) }, { label: 'Reformuler', on: () => showAi('Reformulation', () => ask1(PROMPTS.rewrite(t)), use) }, ...(usePrefs.getState().translate ? [{ label: 'Traduire', on: () => translate(t, use) }] : []), { label: 'Proposer une réponse', on: () => withChat('Proposition', PROMPTS.reply, context, use) }] });
export const withChat = (title: string, prompt: (t: string) => string, context: () => string, use?: (t: string) => void) => confirm('Envoyer cette discussion à l\'IA ?', 'Les messages récents affichés, dont ceux des autres, seront envoyés à OpenAI pour cette demande seulement.', 'Envoyer à l\'IA', () => { const t = context(); if (!t) return toast('Cette discussion est vide.'); showAi(title, () => ask1(prompt(t)), use); }, false);
export const transcribe = (path: string) => showAi('Transcription', async () => (await api<{ text: string }>('POST', '/ai/transcribe', { path }, 70_000)).text || 'Aucune parole reconnue.');
