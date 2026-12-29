import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect } from 'react';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { sheet, toast } from '../../core/dialog';
import { usePrefs } from '../../core/theme';
import type { Msg } from '../messages/data';
import { ask1, LANGS, listOf, PROMPTS } from './api';

/**
 * Traduction automatique, discussion par discussion : rien n'est envoyé tant que la personne ne l'a pas activée pour cette discussion.
 * « langs » : langue choisie par discussion. « done » : traductions déjà faites, gardées pour ne jamais redemander la même.
 */
type Store = { langs: Record<string, string>; done: Record<string, string> };
const useAutoStore = create<Store>()(persist((): Store => ({ langs: {}, done: {} }), { name: 'vynex.traductions', storage: createJSONStorage(() => AsyncStorage) }));
const MAX = 400, LOT = 12, key = (id: string, lang: string) => `${lang}|${id}`;
export const useAutoLang = (conv: string) => { const on = usePrefs((s) => s.ai && s.translate), l = useAutoStore((s) => s.langs[conv]); return on ? l : undefined; };
export const useTranslated = (m: Msg, me: string, lang?: string) => useAutoStore((s) => (lang && m.sender_id !== me && !m.deleted_at && m.kind === 'text' ? s.done[key(m.id, lang)] : undefined));
export function pickAuto(conv: string) {
  const now = useAutoStore.getState().langs[conv], set = (l?: string) => { const langs = { ...useAutoStore.getState().langs }; if (l) langs[conv] = l; else delete langs[conv]; useAutoStore.setState({ langs }); toast(l ? `Traduction en ${l} activée ici` : 'Traduction automatique arrêtée'); };
  if (!usePrefs.getState().ai || !usePrefs.getState().translate) return toast('La traduction est désactivée dans la confidentialité.');
  sheet({ title: 'Traduction automatique', text: 'Tant qu\'elle est active, les textes reçus dans cette discussion sont envoyés à OpenAI pour être traduits. Rien d\'autre n\'est envoyé.', actions: [...(now ? [{ label: 'Arrêter la traduction', danger: true, on: () => set() }] : []), ...LANGS.map((l) => ({ label: l === now ? `${l} ✓` : l, on: () => set(l) }))] });
}
const busy = new Set<string>(); let wait = 0;
/** Traduit d'un coup les derniers textes reçus qui ne le sont pas encore. */
export function useAutoTranslate(lang: string | undefined, list: Msg[], me: string) {
  const done = useAutoStore((s) => s.done), todo = lang ? list.slice(0, 40).filter((m) => m.sender_id && m.sender_id !== me && m.kind === 'text' && !m.deleted_at && /\p{L}/u.test(m.body) && done[key(m.id, lang)] === undefined && !busy.has(key(m.id, lang))).slice(0, LOT) : [];
  const ids = todo.map((m) => m.id).join();
  useEffect(() => {
    if (!lang || !todo.length || Date.now() < wait) return;
    const keys = todo.map((m) => key(m.id, lang)); keys.forEach((k) => busy.add(k));
    void ask1(PROMPTS.many(todo.map((m) => m.body.slice(0, 1500)), lang)).then((t) => {
      const l = listOf(t); if (l.length !== todo.length) throw new Error('réponse incomplète');
      const all = Object.entries({ ...useAutoStore.getState().done, ...Object.fromEntries(keys.map((k, i) => [k, l[i]])) }); useAutoStore.setState({ done: Object.fromEntries(all.slice(-MAX)) });
    }).catch(() => { wait = Date.now() + 30_000; }).finally(() => keys.forEach((k) => busy.delete(k))); // une panne ne fait pas redemander sans fin
  }, [ids, lang]);
}
