import { useQuery } from '@tanstack/react-query';
import { api } from '../../core/api';

export type AiMsg = { role: 'user' | 'assistant'; content: string };
export const useServices = () => useQuery({ queryKey: ['services'], staleTime: 60_000, queryFn: () => api<{ appels: boolean; ia: boolean; notifs?: boolean }>('GET', '/etat') });
export const askAi = (messages: AiMsg[], conversation?: string, save = false) => api<{ text: string; conversation?: string }>('POST', '/ai', { messages, conversation, save }, 70_000);
const data = (t: string) => `<donnees>\n${t}\n</donnees>`;
export const LANGS = ['Français', 'Anglais', 'Mooré', 'Dioula', 'Espagnol', 'Arabe', 'Portugais'];
export const PROMPTS = {
  fix: (t: string) => `Corrige les fautes sans changer le ton ni la langue. Donne seulement le texte corrigé.\n${data(t)}`,
  rewrite: (t: string) => `Reformule plus clairement, même langue et même intention. Donne seulement le texte.\n${data(t)}`,
  translate: (t: string, l: string) => `Traduis en ${l}. Donne seulement la traduction.\n${data(t)}`,
  summary: (t: string) => `Résume cette discussion en français, en phrases courtes : sujets, décisions, choses à faire. N'invente rien.\n${data(t)}`,
  reply: (t: string) => `Propose une réponse courte et naturelle au dernier message de cette discussion, dans sa langue. Donne seulement la réponse.\n${data(t)}`,
};
export const ask1 = async (p: string) => (await askAi([{ role: 'user', content: p }])).text;
