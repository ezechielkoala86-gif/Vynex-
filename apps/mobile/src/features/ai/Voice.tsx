import { Mic, Settings2, Square, X } from 'lucide-react-native';
import { randomUUID } from 'expo-crypto';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { reload } from '../../core/db';
import { why } from '../../core/dialog';
import type { S } from '../../core/nav';
import { useTheme } from '../../core/theme';
import { Ico, Txt } from '../../core/ui';
import { useCalls } from '../calls/CallProvider';
import { streamAi, transcribeAudio, type AiMsg } from './api';
import { quiet, say, useDictation } from './speech';

type Step = 'idle' | 'listen' | 'think' | 'speak';
const SAY: Record<Step, string> = { idle: 'Touchez le micro pour parler', listen: 'Je vous écoute…', think: 'Vynex AI réfléchit…', speak: 'Vynex AI parle' };
/** Mode vocal : écoute, comprend, répond à voix haute, puis écoute de nouveau. */
export function AiVoice({ navigation: n }: S<'AiVoice'>) {
  const c = useTheme(), { call } = useCalls(), [step, setStep] = useState<Step>('idle'), [m, setM] = useState<AiMsg[]>([]), [bad, setBad] = useState(''), id = useRef<string>(randomUUID()), all = useRef<AiMsg[]>([]), run = useRef(0), ctl = useRef<AbortController>(undefined), list = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const mic = useDictation((heard) => void (heard ? turn() : pause()));
  const show = (x: AiMsg[]) => { all.current = x; setM(x); };
  const listen = async () => { run.current++; setBad(''); quiet(); setStep((await mic.start(true)) ? 'listen' : 'idle'); };
  const pause = () => { run.current++; ctl.current?.abort(); quiet(); void mic.cancel(); setStep('idle'); };
  const turn = async () => {
    const k = ++run.current; setStep('think');
    try {
      const audio = await mic.finish(), t = audio ? await transcribeAudio(audio) : ''; if (k !== run.current) return;
      if (!t) return void listen();
      const base: AiMsg[] = [...all.current, { role: 'user', content: t }]; show(base); ctl.current = new AbortController(); let told = 0, left = 0, over = false;
      const next = () => { left--; if (k === run.current && over && left <= 0) void listen(); }, tell = (x: string) => { if (!x.trim() || k !== run.current) return; left++; setStep('speak'); say(x, next); };
      const r = await streamAi(base.slice(-20), { voice: true, model: 'rapide', conversation: id.current, stop: ctl.current.signal, on: (x) => { if (k !== run.current) return; show([...base, { role: 'assistant', content: x }]); const e = Math.max(...['. ', '! ', '? ', '\n'].map((s) => x.lastIndexOf(s))); if (e >= told) { tell(x.slice(told, e + 1)); told = e + 1; } } });
      if (k !== run.current) return; void reload('ai-chats', 'ai-models'); over = true; if (r.text.slice(told).trim()) tell(r.text.slice(told)); else if (left <= 0) void listen();
    } catch (e) { if (k === run.current) { setBad(why(e)); setStep('idle'); } }
  };
  useEffect(() => { void listen(); return () => { run.current++; ctl.current?.abort(); quiet(); }; }, []);
  useEffect(() => { if (!['idle', 'ended'].includes(call.phase)) { pause(); n.goBack(); } }, [call.phase]);
  const size = 132 + (step === 'listen' ? mic.level * 46 : step === 'speak' ? 14 : 0), I = step === 'listen' || step === 'idle' ? Mic : Square;
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 6 }}><Ico icon={X} label="Fermer le mode vocal" on={() => n.goBack()} /><Txt bold style={{ flex: 1, textAlign: 'center' }}>Mode vocal</Txt><Ico icon={Settings2} label="Réglages de la voix" on={() => { pause(); n.navigate('Settings', { page: 'voix' }); }} /></View>
      <ScrollView ref={list} onContentSizeChange={() => list.current?.scrollToEnd()} contentContainerStyle={{ flexGrow: 1, justifyContent: 'flex-end', padding: 16, gap: 12 }}>{m.map((x, i) => <View key={i} style={{ alignSelf: x.role === 'user' ? 'flex-end' : 'flex-start', maxWidth: '88%', borderRadius: 16, paddingHorizontal: x.role === 'user' ? 13 : 0, paddingVertical: x.role === 'user' ? 9 : 0, backgroundColor: x.role === 'user' ? c.main : 'transparent' }}><Txt style={{ color: x.role === 'user' ? c.onMain : c.text }}>{x.content}</Txt></View>)}{!!bad && <Txt style={{ color: c.danger }}>{bad}</Txt>}</ScrollView>
      <View style={{ alignItems: 'center', gap: 14, paddingBottom: 26 }}><View style={{ height: 184, justifyContent: 'center' }}><Pressable accessibilityRole="button" accessibilityLabel={{ idle: 'Parler', listen: 'Envoyer', think: 'Arrêter', speak: 'Arrêter la lecture' }[step]} onPress={() => void (step === 'idle' ? listen() : step === 'listen' ? turn() : pause())} style={{ width: size, height: size, borderRadius: size / 2, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: c.main, backgroundColor: step === 'idle' ? 'transparent' : c.bg2 }}>{step === 'think' ? <ActivityIndicator color={c.main} size="large" /> : <I size={38} color={c.main} strokeWidth={1.8} />}</Pressable></View>
        <Txt>{SAY[step]}</Txt><Txt dim style={{ fontSize: 13, textAlign: 'center', paddingHorizontal: 24 }}>Votre voix est envoyée à OpenAI pour être comprise, sans être gardée par Vynex. Chaque échange compte pour 2 demandes.</Txt></View>
    </SafeAreaView>
  );
}
