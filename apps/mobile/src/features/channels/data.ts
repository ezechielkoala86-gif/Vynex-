import { queryOptions, useQuery } from '@tanstack/react-query';
import { useCallback } from 'react';
import { client, rpc } from '../../core/db';
import { sameIds } from '../../core/same';
import type { Cat } from '../communities/data';
import type { Kind, Msg } from '../messages/data';
import { bumpChan } from './plan';

/** Canal auquel je suis abonné, avec sa dernière publication. « staff » : je peux y publier. */
export type Chan = { id: string; conversation_id: string; name: string; description: string; avatar_path: string | null; category: Cat; is_public: boolean; owner_id: string; members: number; staff: boolean; last_id: string | null; last_body: string | null; last_kind: Kind | null; last_deleted: boolean; last_at: string; unread: number; muted_until: string | null; pinned_at: string | null };
export type FoundChan = Pick<Chan, 'id' | 'conversation_id' | 'name' | 'description' | 'avatar_path' | 'category' | 'is_public' | 'owner_id' | 'members'> & { joined: boolean };
export type ChanCard = FoundChan & { created_at: string; staff: boolean; posts: { id: string; kind: Kind; body: string; thumb: string | null; created_at: string }[] };
const num = <T extends { members: number }>(x: T): T => ({ ...x, members: Number(x.members) });

export const channelsQ = () => queryOptions({ queryKey: ['channels'], structuralSharing: sameIds, queryFn: async () => (await rpc<Chan[]>('my_channels')).map((x) => ({ ...num(x), unread: Number(x.unread) })) });
export const useChannels = () => useQuery(channelsQ());
/** Un seul canal : les nouveautés des autres ne redessinent rien. */
export const useChan = (id?: string): Chan | undefined => useQuery({ ...channelsQ(), enabled: !!id, select: useCallback((l: Chan[]) => l.find((x) => x.id === id) ?? null, [id]) }).data ?? undefined;
export const useFoundChannels = (q: string, cat: Cat | '') => useQuery({ queryKey: ['channels-explore', q, cat], placeholderData: (x) => x, queryFn: async () => (await rpc<FoundChan[]>('explore_channels', { q, cat })).map(num) });
export const cardQ = (id: string) => queryOptions({ queryKey: ['channel', id], queryFn: async () => { const c = await rpc<ChanCard | null>('channel_card', { c: id }); return c && num(c); } });
export const useChanCard = (id: string) => useQuery({ ...cardQ(id), placeholderData: () => { const x = client.getQueryData<Chan[]>(['channels'])?.find((k) => k.id === id); return x ? { ...x, joined: true, created_at: '', posts: [] } : undefined; } });
/** Canal d'une conversation, d'après ce que le téléphone connaît déjà. */
export const chanOf = (conv: string) => client.getQueryData<Chan[]>(['channels'])?.find((x) => x.conversation_id === conv);
/** Une publication arrive, ou le canal vient d'être lu : la liste suit sans être relue. */
export const chanArrive = (m: Msg, me: string, seen: boolean) => edit((l) => bumpChan(l, m, me, seen));
export const chanRead = (conv: string) => edit((l) => (l.some((x) => x.conversation_id === conv && x.unread) ? l.map((x) => (x.conversation_id === conv ? { ...x, unread: 0 } : x)) : l));
const edit = (f: (l: Chan[]) => Chan[]) => { const l = client.getQueryData<Chan[]>(['channels']), n = l && f(l); if (n && n !== l) client.setQueryData(['channels'], n); };
export const subs = (n: number) => `${n.toLocaleString('fr-FR')} abonné${n > 1 ? 's' : ''}`;
