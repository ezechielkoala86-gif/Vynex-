import { useQuery } from '@tanstack/react-query';
import { fetch as streamFetch } from 'expo/fetch';
import { dit } from '../../core/erreurs';
import { langue, nom } from '../../core/langue';
import { api, BASE } from '../../core/api';
import { heard, loaded } from '../../core/reseau';
import { token } from '../../core/supabase';
import { usePrefs } from '../../core/theme';
import { NOMS } from '../settings/noms';

export type AiFile = { name: string; data: string };
export type AiMsg = { role: 'user' | 'assistant'; content: string; images?: string[]; files?: AiFile[]; joined?: string[]; created?: string; alt?: string };
export type AiModel = { id: string; name: string; about: string; plus: boolean; model: string };
export type Catalogue = { plan: string; limit: number; used: number; images?: { limit: number; used: number }; models: AiModel[]; voix: { on: boolean; limit: number; used: number; list: { id: string; name: string; about?: string }[] }; direct?: { on: boolean; list: { id: string; name: string; about?: string }[] } };
export const useServices = () => useQuery({ queryKey: ['services'], staleTime: 300_000, queryFn: () => api<{ appels: boolean; ia: boolean; voix?: boolean; notifs?: boolean }>('GET', '/etat') });
export const useModels = () => useQuery({ queryKey: ['ai-models'], staleTime: 60_000, queryFn: async () => { const d = await api<Catalogue>('GET', '/modeles'); return { ...d, models: d.models.map((x) => ({ ...x, name: dit(x.name), about: dit(x.about) })), ...(d.direct && { direct: { ...d.direct, list: d.direct.list.map((x) => ({ ...x, about: dit(x.about ?? '') })) } }) }; } });
/** Rien ne part vers OpenAI si la personne a déconnecté Vynex AI dans Intégrations. */
export const aiAllowed = () => { if (!usePrefs.getState().ai) throw new Error('Vynex AI est déconnecté. Réactivez-le dans Réglages, Intégrations.'); };
export const askAi = async (messages: AiMsg[]) => { aiAllowed(); return api<{ text: string }>('POST', '/ai', { messages }, 110_000); };
export const transcribeAudio = async (audio: string) => { aiAllowed(); return (await api<{ text: string }>('POST', '/ai/transcribe', { audio }, 70_000)).text.trim(); };
type Opts = { help?: boolean; conversation?: string; model?: string; voice?: boolean; save?: boolean; stop: AbortSignal; on: (t: string) => void; drawing?: () => void; searching?: () => void };
/** Réponse affichée au fur et à mesure : le serveur envoie une ligne JSON par morceau. */
export async function streamAi(messages: AiMsg[], o: Opts): Promise<{ text: string; conversation?: string; made?: { created: string; alt: string } }> {
  aiAllowed();
  loaded(true); try { return await stream(messages, o); } finally { loaded(false); } // la réponse s'écrit peu à peu : cette liaison travaille, on ne la ferme pas
}
async function stream(messages: AiMsg[], o: Opts): Promise<{ text: string; conversation?: string; made?: { created: string; alt: string } }> {
  const clean = messages.map(({ joined: _, ...m }) => m); let r: Awaited<ReturnType<typeof streamFetch>>, t: string;
  try { t = await token(); r = await streamFetch(`${BASE}/ai`, { method: 'POST', signal: o.stop, headers: { apikey: process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ?? '', 'Content-Type': 'application/json', Authorization: `Bearer ${t}` }, body: JSON.stringify({ messages: clean, stream: true, web: true, save: o.save !== false, conversation: o.conversation, model: o.model, voice: o.voice, draw: !o.voice && !o.help, ...(o.help && { save: false, aide: true, langue, anglais: langue === 'en', noms: NOMS }) }) }); }
  catch (e) { if (o.stop.aborted) return { text: '' }; throw new Error('Connexion impossible. Vérifiez votre réseau.'); }
  if (!r.ok || !r.body) { const j = await r.json().catch(() => null) as { message?: string } | null; throw new Error(j?.message ?? 'Vynex AI ne répond pas pour le moment.'); }
  const read = r.body.getReader(), utf = new TextDecoder(); let rest = new Uint8Array(0), text = '', end: { conversation?: string } | null = null, made: { created: string; alt: string } | undefined;
  const line = (b: Uint8Array) => { if (!b.length) return; const x = JSON.parse(utf.decode(b)) as { t?: string; done?: boolean; error?: string; conversation?: string; etat?: string; image?: { created: string; alt: string } }; if (x.t) { text += x.t; o.on(text); } else if (x.image) made = x.image; else if (x.etat === 'web') o.searching?.(); else if (x.etat) o.drawing?.(); else if (x.done) end = x; else if (x.error) throw new Error(x.error); };
  try {
    for (;;) {
      const { value, done } = await read.read(); if (done) break; heard();
      const all = new Uint8Array(rest.length + value.length); all.set(rest); all.set(value, rest.length); let from = 0; // une lettre accentuée peut être coupée entre deux morceaux
      for (let i = all.indexOf(10); i >= 0; i = all.indexOf(10, from)) { line(all.subarray(from, i)); from = i + 1; }
      rest = all.slice(from);
    }
  } catch (e) { if (o.stop.aborted) return { text }; if (/^[A-ZÉ].*[.]$/.test((e as Error).message)) throw e; throw new Error('La connexion a été coupée. Réessayez.'); }
  if (!end && !o.stop.aborted) throw new Error('La connexion a été coupée. Réessayez.');
  return { text, made, conversation: (end as { conversation?: string } | null)?.conversation };
}
const data = (t: string) => `<donnees>\n${t}\n</donnees>`;
/** Langues proposées pour traduire : celle de l'app en premier. */
export const LANGS = [...new Set([nom, 'Français', 'Anglais', 'Mooré', 'Dioula', 'Espagnol', 'Arabe', 'Portugais', 'Chinois', 'Allemand', 'Haoussa', 'Fulfuldé', 'Swahili', 'Hindi', 'Indonésien'])];
/** Pour traduire son propre message, sans ouvrir la liste. */
export const VERS = (globalThis.__l ? ['Anglais', 'Français', 'Espagnol', 'Arabe', 'Portugais'] : ['Anglais', 'Français', 'Mooré', 'Dioula']).filter((x) => x !== nom || !globalThis.__l);
export const PROMPTS = {
  fix: (t: string) => `Corrige les fautes sans changer le ton ni la langue. Donne seulement le texte corrigé.\n${data(t)}`,
  rewrite: (t: string) => `Reformule plus clairement, même langue et même intention. Donne seulement le texte.\n${data(t)}`,
  translate: (t: string, l: string) => `Traduis en ${l}. Donne seulement la traduction.\n${data(t)}`,
  summary: (t: string) => `Résume cette discussion en français, en phrases courtes : sujets, décisions, choses à faire. N'invente rien.\n${data(t)}`,
  many: (l: string[], lang: string) => `Traduis chaque texte de ce tableau JSON en ${lang}. Réponds seulement par un tableau JSON de ${l.length} chaînes, dans le même ordre. Un texte déjà en ${lang} est rendu tel quel.\n${data(JSON.stringify(l))}`,
  replies: (t: string) => `Propose trois réponses courtes, naturelles et différentes au dernier message de cette discussion, dans sa langue. Réponds seulement par un tableau JSON de trois chaînes.\n${data(t)}`,
  tone: (t: string, how: string) => `Réécris ce message pour qu'il soit ${how}. Garde la langue et les informations. Donne seulement le texte.\n${data(t)}`,
  idea: (t: string) => `Écris le message que la personne veut envoyer, d'après son idée. Reste court et naturel, sans objet ni signature. Donne seulement le message.\n${data(t)}`,
  reply: (t: string) => `Propose une réponse courte et naturelle au dernier message de cette discussion, dans sa langue. Donne seulement la réponse.\n${data(t)}`,
};
/** Liste rendue par l'IA. Elle ajoute parfois du texte autour du tableau : on ne garde que lui. */
export function listOf(t: string): string[] { const a = t.indexOf('['), b = t.lastIndexOf(']'); try { const l: unknown = JSON.parse(t.slice(a, b + 1)); return Array.isArray(l) ? l.map((x) => String(x).trim()) : []; } catch { return []; } }
export const ask1 = async (p: string) => (await askAi([{ role: 'user', content: p }])).text;
