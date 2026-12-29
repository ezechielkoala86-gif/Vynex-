import { randomUUID } from 'expo-crypto';
import { useKeepAwake } from 'expo-keep-awake';
import { useEffect, useRef, useState } from 'react';
import { AppState, Pressable, useWindowDimensions, Vibration, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { api } from '../../core/api';
import { reload } from '../../core/db';
import { sheet, toast, why } from '../../core/dialog';
import { AudioLines, Mic, MicOff, Settings2, Volume2, X, type IconType } from '../../core/icones';
import { noteVoice } from '../../core/journal';
import type { S } from '../../core/nav';
import { level as speed } from '../../core/reseau';
import { usePrefs, useTheme } from '../../core/theme';
import { Ico, Txt } from '../../core/ui';
import { useCalls } from '../calls/CallProvider';
import { useModels } from './api';
import { Blob, type Mood } from './Blob';
import { natural } from './natural';
import { asking, briefly, giveSound, talk, type Talk } from './oral';
import { kept, type Line, type State, type Step } from './oralPlan';
import { Relay, type Spare } from './Relay';
import { trouble } from './trouble';
import { LiveVoices } from './VoiceList';

const SAY: Record<Step, string> = { idle: 'Touchez la boule pour parler', connect: 'Un instant…', listen: 'Parlez, je vous écoute', hear: 'Je vous écoute', think: 'Vynex AI réfléchit…', speak: 'Vynex AI parle' };
const TOUCH: Record<Step, string> = { idle: 'Parler', connect: 'Annuler', listen: 'À l\'écoute', hear: 'J\'ai fini de parler', think: 'Arrêter', speak: 'Interrompre' };
const MOOD: Record<Step, Mood> = { idle: 'idle', connect: 'idle', listen: 'listen', hear: 'hear', think: 'think', speak: 'speak' };
const Awake = () => { useKeepAwake('vocal', { suppressDeactivateWarnings: true }); return null; };
/** La liaison directe n'a pas pu s'ouvrir sur ce réseau : inutile de la faire attendre de nouveau avant dix minutes. */
let blocked = 0;
/** Mode vocal : on parle normalement, l'IA répond aussitôt et se tait dès qu'on lui coupe la parole. Rien ne s'écrit à l'écran. */
export function AiVoice({ navigation: n }: S<'AiVoice'>) {
  const c = useTheme(), { width, height } = useWindowDimensions(), wide = width > height, { call } = useCalls(), models = useModels().data, lvoice = usePrefs((x) => x.lvoice), keep = usePrefs((x) => x.keepText);
  const [step, setStep] = useState<Step>('idle'), [relay, setRelay] = useState<'' | 'lent' | 'bloqué'>(''), [guard, setGuard] = useState(false), [bad, setBad] = useState(''), [info, setInfo] = useState(''), [muted, setMuted] = useState(false), [loud, setLoud] = useState(true), [level, setLevel] = useState(0), [slow, setSlow] = useState(false);
  const live = useRef<Talk | null>(null), spare = useRef<Spare | null>(null), lines = useRef<Line[]>([]), last = useRef<State | null>(null), tries = useRef(0), id = useRef<string>(randomUUID()), saved = useRef(0), born = useRef(0), closed = useRef(false), route = useRef(false);
  /** Fin d'une discussion en direct : le texte est gardé si la personne l'a choisi, et le journal technique reçoit les temps, jamais les mots. */
  const close = () => {
    const me = live.current, s = last.current; live.current = null; last.current = null; if (!me) return; const ready = me.ready(); me.stop();
    if (s && ready) void noteVoice(JSON.stringify({ vocal: 'direct', pret: ready, court: me.brief, attentes: s.gaps, coupures: s.cuts, echo: s.echo, jetons: s.used, duree: Math.round((Date.now() - born.current) / 1000) }));
    const text = kept(lines.current); if (!usePrefs.getState().keepText || text.length <= saved.current) return; saved.current = text.length;
    void api('POST', '/ai/garder', { conversation: id.current, messages: text }).then(() => reload('ai-chats')).catch(() => { saved.current = 0; });
  };
  const rest = (wrong = '', calm = '') => { close(); spare.current?.stop(); route.current = closed.current = false; setStep('idle'); setMuted(false); setBad(wrong); setInfo(calm); };
  const helper = (reason: 'lent' | 'bloqué') => { close(); setMuted(false); setInfo(''); setRelay(reason); }; // il écoute dès qu'il est là
  const start = (hello?: string) => {
    close(); setBad(''); setInfo(''); setMuted(false); if (relay) return spare.current?.start();
    if (speed() === 2) return helper('lent'); if (models?.direct?.on === false || Date.now() < blocked) return helper('bloqué');
    setStep('connect'); born.current = Date.now();
    const me: Talk = talk({ before: lines.current, hello }, {
      state: (s) => {
        if (live.current !== me) return; if (last.current?.step === 'connect' || (!last.current && s.step === 'listen')) Vibration.vibrate(20); // prêt : on peut parler sans regarder
        last.current = s; lines.current = s.lines; if (s.step === 'speak') tries.current = 0; setStep(s.step); setGuard(s.guard); if (s.step === 'hear') setBad('');
        if (s.echo) setInfo('Votre téléphone entend la voix de l\'IA. Avec des écouteurs, vous pourrez lui couper la parole.');
      },
      loud: (x) => { if (!route.current) setLoud(x); }, // la personne a peut-être déjà choisi
      weak: (x) => { if (live.current === me) setInfo(x ? 'La connexion faiblit, un instant…' : ''); },
      bad: (what, code) => { if (live.current !== me) return; void trouble('direct', { message: code }); if (what === 'quota') rest('Vynex AI est très demandé ou son crédit est épuisé. Réessayez plus tard.'); else setBad('Vynex AI n\'a pas pu répondre. Parlez de nouveau.'); },
      note: (code) => void trouble('direct', { message: code }),
      lost: (what, e) => {
        if (live.current !== me) return; const never = !me.ready(); if (e && what !== 'refus') void trouble(`direct, ${what}`, e);
        if (what === 'veille') return rest('', 'Vynex AI s\'est mis en veille.');
        if (what === 'longue') return rest('', 'Trente minutes de discussion : petite pause.');
        if (what === 'micro') return rest(e ? 'Le micro est occupé par une autre application. Fermez-la, puis touchez la boule.' : 'Le micro n\'est pas autorisé. Ouvrez les réglages du téléphone, puis autorisez-le pour Vynex.');
        if (what === 'refus') return rest(why(e));
        if (never && me.brief && what === 'coupure' && !briefly()) return start(hello); // le chemin court n'est pas passé : le chemin ordinaire, tout de suite
        // Jamais ouverte : ce réseau la bloque. Coupée en route : deux nouveaux essais, puis l'ancien mode vocal, qui supporte mieux une connexion faible
        if (what === 'repli' || never) { blocked = Date.now() + (what === 'repli' ? 60_000 : 600_000); return helper('bloqué'); }
        if (closed.current) return rest('La connexion a été coupée. Touchez la boule pour reprendre.'); // micro coupé par la personne : on ne le rouvre pas dans son dos
        if (++tries.current <= 2) start(); else helper('lent');
      },
    });
    live.current = me;
  };
  const tap = () => { if (step === 'idle') start(); else if (relay) spare.current?.tap(); else if (step === 'connect') rest(); else live.current?.tap(); };
  const mute = () => { if (relay) return step === 'idle' ? start() : rest(); closed.current = !muted; live.current?.mute(!muted); setMuted(!muted); };
  const aloud = () => { const x = !loud; route.current = true; setLoud(x); live.current?.aloud(x).catch(() => { setLoud(!x); toast('Sortie indisponible'); }); };
  useEffect(() => { start(); return close; }, []);
  useEffect(() => { if (!['idle', 'ended'].includes(call.phase)) { rest(); giveSound(); n.goBack(); } }, [call.phase]);
  // App quittée ou écran verrouillé : le micro se ferme
  useEffect(() => { const x = AppState.addEventListener('change', (a) => { if (a === 'background' && !asking() && (live.current || spare.current)) rest(); }); return () => x.remove(); }, []);
  // Une phrase qui n'en finit pas : souvent, c'est le bruit autour
  useEffect(() => { setSlow(false); if (step !== 'hear') return; const t = setTimeout(() => setSlow(true), 5000); return () => clearTimeout(t); }, [step]);
  const picked = models?.direct?.list.find((x) => x.id === lvoice) ?? models?.direct?.list[0], size = Math.round(Math.min(240, height * (wide ? 0.44 : 0.32)));
  const choose = () => { rest(); sheet({ title: 'Voix de Vynex AI', body: (done) => <LiveVoices onPick={() => { done(); start('Bonjour, voici ma voix. On continue ?'); }} /> }); };
  const shut = muted && (step === 'listen' || step === 'hear');
  const hint = shut ? 'Touchez le micro pour le rouvrir' : muted ? 'Micro coupé' : step === 'speak' ? (guard || relay ? 'Touchez la boule pour l\'interrompre' : 'Parlez pour l\'interrompre') : slow ? 'Touchez la boule quand vous avez fini' : relay && step !== 'idle' ? (relay === 'lent' ? 'Connexion faible : les réponses prennent un peu plus de temps' : 'Direct indisponible : les réponses prennent un peu plus de temps') : '';
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }}>
      {step !== 'idle' && <Awake />}{relay && <Relay hold={spare} before={kept(lines.current)} conversation={id.current} on={{ step: setStep, bad: setBad, level: setLevel }} />}
      <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 6 }}><View style={{ width: 46 }} /><Txt bold style={{ flex: 1, textAlign: 'center' }}>Mode vocal</Txt><Ico icon={Settings2} label="Réglages de la voix" on={() => { rest(); n.navigate('Settings', { page: 'voix' }); }} /></View>
      <View style={{ flex: 1, flexDirection: wide ? 'row' : 'column' }}><View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: wide ? 8 : 18, paddingHorizontal: 28 }}>
        <Pressable accessibilityRole="button" accessibilityLabel={TOUCH[step]} onPress={tap} style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}><Blob mood={muted ? 'idle' : MOOD[step]} level={step === 'listen' ? level : 0} size={size} />{step === 'idle' && <View pointerEvents="none" style={{ position: 'absolute' }}><Mic size={36} color={c.onMain} strokeWidth={2} /></View>}</Pressable>
        <View style={{ alignItems: 'center', gap: 5, minHeight: 58 }}><Txt bold style={{ fontSize: 19, lineHeight: 25, textAlign: 'center' }}>{shut ? 'Micro coupé' : SAY[step]}</Txt>{!!hint && <Txt dim style={{ textAlign: 'center' }}>{hint}</Txt>}</View>
        {!!(bad || info) && <Txt style={{ color: bad ? c.danger : c.dim, textAlign: 'center' }}>{bad || info}</Txt>}
      </View>
      <View style={{ alignItems: 'center', justifyContent: 'center', gap: 16, paddingBottom: 18, ...(wide && { width: '46%' }) }}>
        {!relay && !!picked && <Pressable accessibilityRole="button" accessibilityLabel="Changer de voix" onPress={choose} style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 44, paddingHorizontal: 16, borderRadius: 22, backgroundColor: c.bg2, opacity: pressed ? 0.6 : 1 })}><AudioLines size={18} color={c.main} /><Txt bold style={{ fontSize: 15 }}>{`Voix : ${picked.name}`}</Txt></Pressable>}
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 26 }}>
          <Round icon={muted ? MicOff : Mic} label={muted ? 'Rouvrir le micro' : 'Couper le micro'} on={mute} lit={muted} off={!relay && ['idle', 'connect'].includes(step)} />
          <Round icon={X} label="Fermer le mode vocal" on={() => n.goBack()} end />
          <Round icon={Volume2} label={loud ? 'Couper le haut-parleur' : 'Haut-parleur'} on={aloud} lit={loud} off={!!relay || ['idle', 'connect'].includes(step)} />
        </View>
        <Txt dim style={{ fontSize: 13, lineHeight: 18, textAlign: 'center', paddingHorizontal: 28 }}>{[!relay ? 'Votre voix va directement à OpenAI.' : natural() ? 'Votre voix est envoyée à OpenAI. ElevenLabs lit la réponse.' : 'Votre voix est envoyée à OpenAI.', keep ? 'Vynex garde le texte dans l\'historique, jamais le son.' : 'Vynex ne garde ni le son, ni le texte.'].join(' ')}</Txt>
      </View></View>
    </SafeAreaView>
  );
}
function Round({ icon: I, label, on, lit, end, off }: { icon: IconType; label: string; on: () => void; lit?: boolean; end?: boolean; off?: boolean }) {
  const c = useTheme();
  return <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled: !!off, selected: !!lit }} disabled={off} onPress={on} hitSlop={6} style={({ pressed }) => ({ width: end ? 66 : 58, height: end ? 66 : 58, borderRadius: 33, alignItems: 'center', justifyContent: 'center', backgroundColor: end ? '#E5383B' : lit ? c.fill : c.bg2, opacity: off ? 0.4 : pressed ? 0.65 : 1 })}><I size={end ? 28 : 24} color={end || lit ? '#FFFFFF' : c.text} strokeWidth={2} /></Pressable>;
}
