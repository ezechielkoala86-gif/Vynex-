import { useEffect, useRef, useState } from 'react';
import { toast, why } from '../../core/dialog';
import { usePrefs } from '../../core/theme';
import { Card, Item } from '../../core/ui';
import { useModels } from './api';
import { briefly, talk, type Talk } from './oral';

/** Voix naturelles qui lisent les réponses écrites. Toucher une voix la choisit et fait entendre un exemple. */
export function VoiceList({ onPick }: { onPick: (id: string) => void }) {
  const list = useModels().data?.voix.list ?? [], p = usePrefs(), now = list.some((x) => x.id === p.nvoice) ? p.nvoice : list[0]?.id;
  return <Card>{list.map((x) => <Item key={x.id} label={x.name} sub={x.about} picked={x.id === now} on={() => { p.set({ nvoice: x.id }); onPick(x.id); }} />)}</Card>;
}
/** Voix du mode vocal. Sans « onPick », la voix choisie se présente elle-même. */
export function LiveVoices({ onPick }: { onPick?: () => void }) {
  const list = useModels().data?.direct?.list ?? [], p = usePrefs(), now = list.some((x) => x.id === p.lvoice) ? p.lvoice : list[0]?.id, demo = useRef<Talk | null>(null), [wait, setWait] = useState('');
  const quit = () => { demo.current?.stop(); demo.current = null; setWait(''); };
  useEffect(() => quit, []);
  const hear = (voice: string) => {
    quit(); setWait(voice); let spoke = false;
    const me = talk({ mic: false, voice, hello: 'Bonjour, je suis Vynex AI. Comment puis-je vous aider ?' }, {
      state: (s) => { if (demo.current !== me) return; if (s.step === 'speak') { spoke = true; setWait(''); } else if (spoke && s.step === 'listen') setTimeout(() => { if (demo.current === me) quit(); }, 500); }, // la fin de la phrase arrive encore
      lost: (what, e) => { if (demo.current !== me) return; if (what === 'coupure' && me.brief && !briefly()) return hear(voice); quit(); toast(e ? why(e) : 'Exemple indisponible pour le moment.'); }, bad: () => { if (demo.current === me) { quit(); toast('Exemple indisponible pour le moment.'); } },
    });
    demo.current = me;
  };
  return <Card>{list.map((x) => <Item key={x.id} label={x.name} sub={wait === x.id ? 'Un instant…' : x.about} picked={x.id === now} on={() => { p.set({ lvoice: x.id }); if (onPick) onPick(); else hear(x.id); }} />)}</Card>;
}
