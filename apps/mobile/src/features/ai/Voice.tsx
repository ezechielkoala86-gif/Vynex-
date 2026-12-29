import { AudioLines, Mic, Settings2, X } from 'lucide-react-native';
import { randomUUID } from 'expo-crypto';
import { useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { client, reload } from '../../core/db';
import { sheet, why } from '../../core/dialog';
import type { S } from '../../core/nav';
import { usePrefs, useTheme } from '../../core/theme';
import { Button, Ico, Txt } from '../../core/ui';
import { useCalls } from '../calls/CallProvider';
import { streamAi, transcribeAudio, useModels, type AiMsg, type Catalogue } from './api';
import { VoiceList } from './VoiceList';
import { trouble } from './trouble';
import { Blob } from './Blob';
import { natural, retryNatural } from './natural';
import { quiet, sample, say, useDictation } from './speech';

type Step = 'idle' | 'listen' | 'think' | 'speak';
const SAY: Record<Step, string> = { idle: 'Touchez la boule pour parler', listen: 'Parlez, je réponds dès que vous vous arrêtez', think: 'Vynex AI réfléchit…', speak: 'Vynex AI parle' };
/** Mode vocal : écoute, comprend, répond à voix haute, puis écoute de nouveau. */
export function AiVoice({ navigation: n }: S<'AiVoice'>) {
  const c = useTheme(), { call } = useCalls(), models = useModels(), nvoice = usePrefs((x) => x.nvoice), [step, setStep] = useState<Step>('idle'), [m, setM] = useState<AiMsg[]>([]), [bad, setBad] = useState(''), id = useRef<string>(randomUUID()), all = useRef<AiMsg[]>([]), run = useRef(0), blank = useRef(0), ctl = useRef<AbortController>(undefined), list = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const mic = useDictation((heard) => void (heard ? turn() : deaf()));
  // Limite atteinte : le dire tout de suite, sans faire parler la personne pour rien
  const full = () => { const d = client.getQueryData<Catalogue>(['ai-models']); const day = new Date(client.getQueryState(['ai-models'])?.dataUpdatedAt ?? 0).toDateString(); if (!d || d.used < d.limit || day !== new Date().toDateString()) return false; run.current++; quiet(); setStep('idle'); setBad(`Vous avez utilisé vos ${d.limit} demandes à Vynex AI aujourd'hui. Le compteur repart à minuit.`); return true; };
  const show = (x: AiMsg[]) => { all.current = x; setM(x); };
  const fail = (at: string, e: unknown) => { setBad(why(e)); setStep('idle'); if (/limite/.test(why(e))) void models.refetch(); else void trouble(at, e); };
  const listen = async () => { if (full()) return; const k = ++run.current; setBad(''); quiet(); try { const ok = await mic.start(true); if (k !== run.current) return void mic.cancel(); setStep(ok ? 'listen' : 'idle'); if (!ok) setBad('Le micro n\'est pas autorisé. Ouvrez les réglages du téléphone, puis autorisez-le pour Vynex.'); } catch (e) { if (k === run.current) fail('micro', e); } };
  const pause = () => { run.current++; ctl.current?.abort(); quiet(); void mic.cancel(); setStep('idle'); };
  // Rien entendu : on réécoute tout seul, trois fois, avant de se mettre en veille pour la batterie
  const deaf = () => { if (++blank.current < 3) return void mic.cancel().then(listen); blank.current = 0; pause(); setBad('Je n\'ai rien entendu. Touchez la boule et parlez plus près du téléphone.'); };
  const turn = async () => {
    const k = ++run.current; let at = 'enregistrement'; setStep('think');
    try {
      const audio = await mic.finish(); if (!audio) throw new Error('Aucun son enregistré. Réessayez.'); at = 'transcription'; const t = audio ? await transcribeAudio(audio) : ''; if (k !== run.current) return;
      if (!t) return deaf();
      const base: AiMsg[] = [...all.current, { role: 'user', content: t }]; blank.current = 0; show(base); ctl.current = new AbortController(); at = 'réponse'; let told = 0, left = 0, over = false;
      const next = () => { left--; if (k === run.current && over && left <= 0) setTimeout(() => { if (k === run.current) void listen(); }, 300); }, tell = (x: string) => { if (!x.trim() || k !== run.current) return; left++; setStep('speak'); say(x, next, () => setBad('Votre téléphone n\'a pas pu lire la réponse. Installez une voix française dans ses réglages de synthèse vocale.')); };
      const r = await streamAi(base.slice(-20), { voice: true, model: 'rapide', conversation: id.current, stop: ctl.current.signal, on: (x) => { if (k !== run.current) return; show([...base, { role: 'assistant', content: x }]); const e = Math.max(...['. ', '! ', '? ', '\n'].map((s) => x.lastIndexOf(s))); if (e >= told) { tell(x.slice(told, e + 1)); told = e + 1; } } });
      if (k !== run.current) return; void reload('ai-chats', 'ai-models'); over = true; if (r.text.slice(told).trim()) tell(r.text.slice(told)); else if (left <= 0) void listen();
    } catch (e) { if (k === run.current) fail(at, e); }
  };
  useEffect(() => { void listen(); return () => { run.current++; ctl.current?.abort(); quiet(); }; }, []);
  useEffect(() => { if (!['idle', 'ended'].includes(call.phase)) { pause(); n.goBack(); } }, [call.phase]);
  const voix = models.data?.voix, picked = voix?.list.find((x) => x.id === nvoice) ?? voix?.list[0], choose = () => { pause(); sheet({ title: 'Voix de Vynex AI', body: (close) => <><VoiceList onPick={(x) => { retryNatural(); sample(x); }} /><Button label="Reprendre la discussion" onPress={() => { close(); void listen(); }} /></> }); };
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 6 }}><Ico icon={X} label="Fermer le mode vocal" on={() => n.goBack()} /><Txt bold style={{ flex: 1, textAlign: 'center' }}>Mode vocal</Txt><Ico icon={Settings2} label="Réglages de la voix" on={() => { pause(); n.navigate('Settings', { page: 'voix' }); }} /></View>
      <ScrollView ref={list} onContentSizeChange={() => list.current?.scrollToEnd()} contentContainerStyle={{ flexGrow: 1, justifyContent: 'flex-end', padding: 16, gap: 12 }}>{m.map((x, i) => <View key={i} style={{ alignSelf: x.role === 'user' ? 'flex-end' : 'flex-start', maxWidth: '88%', borderRadius: 16, paddingHorizontal: x.role === 'user' ? 13 : 0, paddingVertical: x.role === 'user' ? 9 : 0, backgroundColor: x.role === 'user' ? c.fill : 'transparent' }}><Txt style={{ color: x.role === 'user' ? c.onMain : c.text }}>{x.content}</Txt></View>)}{!!bad && <Txt style={{ color: c.danger }}>{bad}</Txt>}</ScrollView>
      <View style={{ alignItems: 'center', gap: 14, paddingBottom: 26 }}><Pressable accessibilityRole="button" accessibilityLabel={{ idle: 'Parler', listen: 'Envoyer', think: 'Arrêter', speak: 'Arrêter la lecture' }[step]} onPress={() => void (step === 'idle' ? listen() : step === 'listen' ? turn() : pause())} style={{ width: 230, height: 230, alignItems: 'center', justifyContent: 'center' }}><Blob mood={step} level={step === 'listen' ? mic.level : 0} />{step === 'idle' && <View pointerEvents="none" style={{ position: 'absolute' }}><Mic size={36} color={c.onMain} strokeWidth={2} /></View>}</Pressable>
        <Txt>{SAY[step]}</Txt>{natural() && !!picked && <Pressable accessibilityRole="button" accessibilityLabel="Changer de voix" onPress={choose} style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 44, paddingHorizontal: 16, borderRadius: 22, backgroundColor: c.bg2, opacity: pressed ? 0.6 : 1 })}><AudioLines size={18} color={c.main} /><Txt bold style={{ fontSize: 15 }}>{`Voix : ${picked.name}`}</Txt></Pressable>}<Txt dim style={{ fontSize: 13, textAlign: 'center', paddingHorizontal: 24 }}>{`Votre voix est envoyée à OpenAI pour être comprise, sans être gardée par Vynex.${natural() ? ' La réponse est lue par ElevenLabs.' : ''} Chaque échange compte pour une demande.`}</Txt></View>
    </SafeAreaView>
  );
}
