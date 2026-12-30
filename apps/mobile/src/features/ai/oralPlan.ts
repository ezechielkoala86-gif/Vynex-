/** Discussion en direct avec Vynex AI : ce que l'app fait à chaque signal d'OpenAI. Sans dépendance : testé seul. */
export type Step = 'idle' | 'connect' | 'listen' | 'hear' | 'think' | 'speak';
export type Line = { id: string; role: 'user' | 'assistant'; text: string };
/** « hush », « loud » : couper ou rendre la voix de l'IA sur ce téléphone. « deaf », « ears » : couper ou rouvrir le micro. */
export type Do = 'hush' | 'loud' | 'deaf' | 'ears';
export type State = {
  step: Step; lines: Line[];
  /** Vrai : le micro se ferme pendant que l'IA parle. On l'interrompt alors en touchant la boule. */
  guard: boolean; echo: boolean;
  /** La personne a terminé sa phrase en touchant la boule : le micro reste fermé jusqu'à la fin de la réponse. */
  held: boolean;
  spoke: number; ended: number; from: number; quick: boolean; early: number;
  /** Pour le journal technique : attentes avant chaque réponse, coupures, consommation. */
  gaps: number[]; cuts: number; used: number;
};
export type Out = { s: State; act: Do[]; bad?: 'quota' | 'panne'; code?: string };
export const begin = (guard: boolean, lines: Line[] = []): State => ({ step: 'connect', lines, guard, echo: false, held: false, spoke: 0, ended: 0, from: 0, quick: false, early: 0, gaps: [], cuts: 0, used: 0 });

/** Le téléphone s'entend lui-même : l'IA est coupée juste après avoir commencé, par un son aussi court que ce qu'elle venait de dire. */
const SOON = 1500, SHORT = 1000, PADDING = 750; // le début et le silence ajoutés par OpenAI autour de la parole
/** Refus sans importance : l'app a demandé d'arrêter une réponse déjà finie, par exemple. */
const FINE = /not_active|already_has_active|commit_empty|item_truncate|buffer_clear/;

export function read(old: State, e: any, now: number, keep = false): Out {
  const s: State = { ...old }, out = (act: Do[] = [], more: Partial<Out> = {}): Out => ({ s, act, ...more }), mine = () => { const shut = s.guard || s.held; s.held = false; return shut ? (['ears'] as Do[]) : []; };
  switch (e?.type) {
    case 'session.created': if (s.step === 'connect') s.step = 'listen'; return out();
    // La personne parle : la voix de l'IA se coupe ici tout de suite, sans attendre que le son déjà en route finisse
    case 'input_audio_buffer.speech_started':
      s.quick = s.step === 'speak' && now - s.spoke < SOON; if (s.step === 'speak') s.cuts++;
      s.from = e.audio_start_ms ?? 0; s.step = 'hear'; return out(['hush']);
    case 'input_audio_buffer.speech_stopped':
      s.early = s.quick && (e.audio_end_ms ?? 0) - s.from - PADDING < SHORT ? s.early + 1 : 0; s.quick = false;
      if (s.early >= 3 && !s.guard) s.guard = s.echo = true;
      s.step = 'think'; s.ended = now; return out();
    case 'input_audio_buffer.committed': if (keep && e.item_id && !s.lines.some((x) => x.id === e.item_id)) s.lines = [...s.lines, { id: e.item_id, role: 'user', text: '' }]; return out();
    case 'conversation.item.input_audio_transcription.completed': { const text = String(e.transcript ?? '').trim(); if (keep && text) s.lines = s.lines.some((x) => x.id === e.item_id) ? s.lines.map((x) => (x.id === e.item_id ? { ...x, text } : x)) : [...s.lines, { id: String(e.item_id), role: 'user', text }]; return out(); }
    case 'response.created': if (s.step === 'hear') return out(); if (s.step === 'listen') s.step = 'think'; return out(['loud']);
    case 'output_audio_buffer.started':
      if (s.step === 'hear') return out(); // coupée avant même d'avoir commencé
      s.step = 'speak'; s.spoke = now; if (s.ended) { s.gaps = [...s.gaps, now - s.ended].slice(-12); s.ended = 0; }
      return out(s.guard && !s.held ? ['loud', 'deaf'] : ['loud']);
    case 'output_audio_buffer.stopped': case 'output_audio_buffer.cleared': if (s.step === 'speak') s.step = 'listen'; return out(mine());
    case 'response.output_audio_transcript.done': { const text = String(e.transcript ?? '').trim(); if (text) s.lines = [...s.lines, { id: String(e.item_id ?? ''), role: 'assistant' as const, text }].slice(-200); return out(); }
    case 'response.done': {
      const r = e.response ?? {}, why = String(r.status_details?.error?.code ?? r.status_details?.error?.type ?? ''); s.used += Number(r.usage?.total_tokens ?? 0);
      if (r.status === 'failed') { s.step = 'listen'; return out(mine(), { bad: /quota|billing|credit/.test(why) ? 'quota' : 'panne', code: why || 'failed' }); }
      // Réponse arrêtée ou vide : rien ne sera dit, on écoute de nouveau
      if (s.step === 'think' && (r.status === 'cancelled' || (r.status === 'completed' && !r.output?.some((x: any) => x?.type === 'message' || x?.type === 'function_call')))) { s.step = 'listen'; return out(mine()); }
      return out();
    }
    case 'error': { const code = String(e.error?.code ?? e.error?.type ?? ''); return out([], FINE.test(code) ? {} : { code: `${code} ${String(e.error?.message ?? '').slice(0, 160)}`.trim() }); }
    default: return out();
  }
}
/** La personne touche la boule : ce qu'on envoie à OpenAI, et ce que l'app fait sans attendre sa réponse. */
export function tapped(old: State): { s: State; act: Do[]; send: object[] } {
  const s = { ...old };
  if (s.step === 'speak' || s.step === 'think') { const shut = s.guard || s.held; if (s.step === 'speak') s.cuts++; s.step = 'listen'; s.held = false; return { s, act: ['hush', ...(shut ? (['ears'] as Do[]) : [])], send: [{ type: 'response.cancel' }, { type: 'output_audio_buffer.clear' }] }; }
  // Trop de bruit autour pour repérer la fin de la phrase : le micro se ferme, OpenAI entend le silence et répond
  if (s.step === 'hear' && !s.held) { s.held = true; return { s, act: ['deaf'], send: [] }; }
  return { s, act: [], send: [] };
}
/** Texte à garder dans l'historique : sans phrase vide, et terminé par une réponse. */
export function kept(l: Line[]) { const x = l.filter((y) => y.text).map((y) => ({ role: y.role, content: y.text })); while (x.length && x.at(-1)!.role === 'user') x.pop(); return x; }
