import { useQuery, type QueryKey, type UndefinedInitialDataOptions, type UseQueryResult } from '@tanstack/react-query';
import { useEffect, useReducer, useRef } from 'react';
import { client } from './db';
import { nav, useTab, type Tab } from './nav';

/** Vrai si cet onglet est à l'écran : ni caché par un autre, ni sous une discussion ou une page. */
const CHECKS = Object.fromEntries((['chats', 'groups', 'channels', 'ai', 'calls', 'settings'] as Tab[]).map((t) => [t, () => useTab.getState().tab === t && !(nav.isReady() && nav.getRootState()?.index)])) as Record<Tab, () => boolean>;
export const tabSeen = (t: Tab) => CHECKS[t];
/**
 * Comme useQuery, pour une page qui reste en mémoire quand on ne la voit pas : cachée, elle ne se redessine jamais.
 * Elle se met à jour en redevenant visible, et seulement si ses données ont changé entre-temps.
 */
export function useSeenQuery<T, K extends QueryKey = QueryKey>(o: UndefinedInitialDataOptions<T, Error, T, K>, seen: () => boolean): UseQueryResult<T> {
  const q = useQuery({ ...o, notifyOnChangeProps: () => (seen() ? ['data', 'isPending', 'isError'] : []) }), [, again] = useReducer((n: number) => n + 1, 0), last = useRef<{ key: QueryKey; data: unknown }>(null!); last.current = { key: o.queryKey, data: q.data };
  useEffect(() => {
    const look = () => { const now = seen() ? client.getQueryData(last.current.key) : undefined; if (now !== undefined && now !== last.current.data) again(); };
    const a = useTab.subscribe(look), b = nav.addListener('state', look); return () => { a(); b(); };
  }, [seen]);
  return q;
}
