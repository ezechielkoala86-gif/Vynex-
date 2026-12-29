import { useEffect, useRef, type RefObject } from 'react';
import { reload } from '../../core/db';
import { why } from '../../core/dialog';
import { usePrefs } from '../../core/theme';
import { streamAi, transcribeAudio, type AiMsg } from './api';
import { quiet, say, useDictation } from './speech';
import type { Step } from './oralPlan';
import { trouble } from './trouble';

export type Spare = { start: () => void; stop: () => void; tap: () => void };
/**
 * Mode vocal de secours, quand la liaison directe n'est pas possible : il enregistre, envoie, puis lit la réponse.
 * Plus lent, mais il passe sur une connexion très faible. Il ne peut pas écouter pendant qu'il lit : on l'interrompt en touchant la boule.
 */
export function Relay({ hold, on, before, conversation }: { hold: RefObject<Spare | null>; on: { step: (s: Step) => void; bad: (t: string) => void; level: (n: number) => void }; before: AiMsg[]; conversation: string }) {
  const all = useRef<AiMsg[]>(before), run = useRef(0), blank = useRef(0), ctl = useRef<AbortController>(undefined), now = useRef<Step>('idle');
  const mic = useDictation((heard) => void (heard ? turn() : deaf())), step = (s: Step) => { now.current = s; on.step(s); };
  const fail = (at: string, e: unknown) => { on.bad(why(e)); step('idle'); if (!/limite/.test(why(e))) void trouble(at, e); };
  const listen = async () => { const k = ++run.current; ctl.current?.abort(); on.bad(''); quiet(); try { const ok = await mic.start(true); if (k !== run.current) return void mic.cancel(); step(ok ? 'listen' : 'idle'); if (!ok) on.bad('Le micro n\'est pas autorisé. Ouvrez les réglages du téléphone, puis autorisez-le pour Vynex.'); } catch (e) { if (k === run.current) fail('micro', e); } };
  const stop = () => { run.current++; ctl.current?.abort(); quiet(); void mic.cancel(); step('idle'); };
  // Rien entendu : on réécoute tout seul, trois fois, avant de se mettre en veille pour la batterie
  const deaf = () => { if (++blank.current < 3) return void mic.cancel().then(listen); blank.current = 0; stop(); on.bad('Je n\'ai rien entendu. Touchez la boule et parlez plus près du téléphone.'); };
  const turn = async () => {
    const k = ++run.current; let at = 'enregistrement'; step('think');
    try {
      const audio = await mic.finish(); if (!audio) throw new Error('Aucun son enregistré. Réessayez.'); at = 'transcription'; const t = await transcribeAudio(audio); if (k !== run.current) return;
      if (!t) return deaf();
      const base: AiMsg[] = [...all.current, { role: 'user', content: t }], save = usePrefs.getState().keepText; blank.current = 0; all.current = base; ctl.current = new AbortController(); at = 'réponse'; let told = 0, left = 0, over = false;
      const next = () => { left--; if (k === run.current && over && left <= 0) setTimeout(() => { if (k === run.current) void listen(); }, 300); }, tell = (x: string) => { if (!x.trim() || k !== run.current) return; left++; step('speak'); say(x, next, () => on.bad('Votre téléphone n\'a pas pu lire la réponse. Installez une voix française dans ses réglages de synthèse vocale.')); };
      const r = await streamAi(base.slice(-20), { voice: true, save, model: 'rapide', conversation, stop: ctl.current.signal, on: (x) => { if (k !== run.current) return; all.current = [...base, { role: 'assistant', content: x }]; const e = Math.max(...['. ', '! ', '? ', '\n'].map((s) => x.lastIndexOf(s))); if (e >= told) { tell(x.slice(told, e + 1)); told = e + 1; } } });
      if (k !== run.current) return; if (save) void reload('ai-chats'); over = true; if (r.text.slice(told).trim()) tell(r.text.slice(told)); else if (left <= 0) void listen();
    } catch (e) { if (k === run.current) fail(at, e); }
  };
  // Pendant la lecture ou la réflexion, toucher la boule rend la parole tout de suite
  hold.current = { start: () => void listen(), stop, tap: () => void (now.current === 'listen' ? turn() : listen()) };
  useEffect(() => { void listen(); return () => { run.current++; ctl.current?.abort(); quiet(); hold.current = null; }; }, []);
  useEffect(() => { on.level(mic.level); }, [mic.level]);
  return null;
}
