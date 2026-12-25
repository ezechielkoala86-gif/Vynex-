import { setStringAsync } from 'expo-clipboard';
import { useEffect, useState } from 'react';
import { ActivityIndicator } from 'react-native';
import { api } from '../../core/api';
import { confirm, sheet, toast, why } from '../../core/dialog';
import { useTheme } from '../../core/theme';
import { Button, Card, Txt } from '../../core/ui';
import { ask1, LANGS, PROMPTS } from './api';

function Result({ run, use, close }: { run: () => Promise<string>; use?: (t: string) => void; close: () => void }) {
  const [t, setT] = useState(''), [e, setE] = useState(''), c = useTheme();
  useEffect(() => { let on = true; run().then((x) => on && setT(x), (x) => on && setE(why(x))); return () => { on = false; }; }, []);
  if (e) return <Txt style={{ color: c.danger }}>{e}</Txt>;
  if (!t) return <ActivityIndicator style={{ margin: 24 }} accessibilityLabel="Vynex AI réfléchit" />;
  return <><Card style={{ padding: 16 }}><Txt>{t}</Txt></Card><Txt dim style={{ fontSize: 14 }}>L'IA peut se tromper. Vérifiez avant d'envoyer.</Txt>{use && <Button label="Mettre dans mon message" onPress={() => { use(t); close(); }} />}<Button label="Copier" kind="soft" onPress={() => { void setStringAsync(t); toast('Copié'); }} /></>;
}
export const showAi = (title: string, run: () => Promise<string>, use?: (t: string) => void) => sheet({ title, body: (close) => <Result run={run} use={use} close={close} /> });
export const translate = (t: string, use?: (x: string) => void) => sheet({ title: 'Traduire en', text: 'Seul ce texte est envoyé à Vynex AI.', actions: LANGS.map((l) => ({ label: l, on: () => showAi(`Traduction en ${l.toLowerCase()}`, () => ask1(PROMPTS.translate(t, l)), use) })) });
/** L'IA n'agit que sur demande, avec le seul brouillon, sauf accord pour lire la discussion. */
export const helpWrite = (t: string, use: (x: string) => void, context: () => string) => sheet({ title: 'Vynex AI', text: 'Votre brouillon est envoyé à l\'IA seulement si vous choisissez une action.', actions: [
  { label: 'Corriger les fautes', on: () => showAi('Correction', () => ask1(PROMPTS.fix(t)), use) }, { label: 'Reformuler', on: () => showAi('Reformulation', () => ask1(PROMPTS.rewrite(t)), use) }, { label: 'Traduire', on: () => translate(t, use) }, { label: 'Proposer une réponse', on: () => withChat('Proposition', PROMPTS.reply, context, use) }] });
export const withChat = (title: string, prompt: (t: string) => string, context: () => string, use?: (t: string) => void) => confirm('Envoyer cette discussion à l\'IA ?', 'Les messages récents affichés, dont ceux des autres, seront envoyés à OpenAI pour cette demande seulement.', 'Envoyer à l\'IA', () => { const t = context(); if (!t) return toast('Cette discussion est vide.'); showAi(title, () => ask1(prompt(t)), use); }, false);
export const transcribe = (path: string) => showAi('Transcription', async () => (await api<{ text: string }>('POST', '/ai/transcribe', { path }, 70_000)).text || 'Aucune parole reconnue.');
