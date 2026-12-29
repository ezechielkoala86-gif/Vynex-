import { infiniteQueryOptions, queryOptions, useInfiniteQuery, useQuery, type InfiniteData } from '@tanstack/react-query';
import { useCallback } from 'react';
import { client, known, ok, quick, rpc } from '../../core/db';
import { fetchProfiles, type Profile } from '../../core/profiles';
import { calm } from '../../core/reseau';
import { sameIds, samePages } from '../../core/same';
import { supabase } from '../../core/supabase';
import { chanOf } from '../channels/data';
import { catchUp, catchUpInbox, change } from './direct';
import { callText } from '../calls/mots';
import { learn, myId, openAll } from './scelle';

export type Kind = 'text' | 'image' | 'video' | 'voice' | 'file' | 'gif' | 'sticker' | 'contact' | 'location' | 'poll' | 'system';
export type Payload = { call?: string; video?: boolean; path?: string; mime?: string; size?: number; name?: string | null; w?: number | null; h?: number | null; duration?: number | null; wave?: number[]; options?: string[]; user?: string; lat?: number; lng?: number; fwd?: boolean; thumb?: string; once?: boolean; live?: string; st?: string; /** Clé de son fichier fermé (discussion chiffrée). */ fk?: string };
export type Msg = {
  id: string; conversation_id: string; sender_id: string | null; kind: Kind; body: string; payload: Payload; reply_to: string | null; created_at: string; edited_at: string | null; deleted_at: string | null; expires_at: string | null; pinned_at: string | null; thumb?: string | null; tally?: Record<string, number> | null;
  /** Chiffré de bout en bout. « locked » : pourquoi ce téléphone n'arrive pas à l'ouvrir. */
  sealed?: string | null; sealed_thumb?: string | null; e2e?: boolean; locked?: string; folded?: number;
  message_reactions: { user_id: string; emoji: string }[]; message_receipts: { user_id: string; delivered_at: string; read_at: string | null }[]; poll_votes: { user_id: string; choice: number }[];
};
export type Row = {
  id: string; type: 'direct' | 'group'; title: string | null; avatar_path: string | null; ttl_seconds: number | null; last_message_at: string; last_id: string | null; last_body: string | null; last_kind: Kind | null; last_sender: string | null; last_deleted: boolean; last_state: 'sent' | 'delivered' | 'read' | null;
  unread: number; other_id: string | null; member_count: number; pinned_at: string | null; archived_at: string | null; muted_until: string | null; cleared_at: string | null; favorite: boolean; last_sealed?: string | null; e2e_at?: string | null;
};
export type Conv = {
  id: string; type: 'direct' | 'group' | 'channel'; title: string | null; description: string; avatar_path: string | null; only_admins_send: boolean; only_admins_add: boolean; ttl_seconds: number | null; created_by: string | null;
  members: { user_id: string; role: 'owner' | 'admin' | 'member'; joined_at?: string }[]; channel: { id: string; community_id: string; kind: string; name: string; canal?: boolean } | null; cleared_at: string | null; e2e_at?: string | null;
};
const LABEL: Record<Kind, string> = { text: '', image: 'Photo', video: 'Vidéo', voice: 'Message vocal', file: 'Document', gif: 'GIF', sticker: 'Autocollant', contact: 'Contact', location: 'Position', poll: 'Sondage', system: '' };
/** Appel manqué, écrit par la base dans la discussion. Celui qui appelait lit « sans réponse ». */
const isMissed = (body: string | null) => /^Appel \S+ manqué$/.test(body ?? '');
const missed = (body: string | null, mine: boolean) => callText(/vidéo/.test(body ?? ''), mine ? 'attente' : 'manque');
export const preview = (kind: Kind | null, body: string | null, deleted?: boolean) => (deleted ? 'Message supprimé' : !kind ? 'Aucun message' : body === null && kind === 'text' ? 'Message chiffré, illisible sur ce téléphone' : kind === 'system' && isMissed(body) ? missed(body, false) : kind === 'sticker' ? `${body ?? ''} Autocollant`.trim() : [LABEL[kind], kind === 'text' || kind === 'poll' || !LABEL[kind] || body ? body : ''].filter(Boolean).join(' : '));
/** Dernière ligne d'une discussion, vue par celui qui a appelé ou par l'autre. */
export const lastLine = (r: Row, me: string) => (r.last_kind === 'system' && !r.last_deleted && r.last_sender === me && isMissed(r.last_body) ? missed(r.last_body, true) : preview(r.last_kind, r.last_body, r.last_deleted));
export const isMuted = (r: { muted_until: string | null }) => !!r.muted_until && Date.parse(r.muted_until) > Date.now();

/** Le dernier message de chaque discussion chiffrée s'ouvre sur ce téléphone. */
async function openRows(l: Row[]): Promise<Row[]> {
  learn(l); if (!l.some((r) => r.last_sealed)) return l; const me = await myId();
  const got = new Map((await openAll(me, l.flatMap((r) => (r.last_sealed && r.last_id && !r.last_deleted ? [{ id: r.last_id, conversation_id: r.id, sender_id: r.last_sender, sealed: r.last_sealed } as Partial<Msg> & { id: string; conversation_id: string; sender_id: string | null }] : [])))).map((m) => [m.id, m]));
  return l.map(({ last_sealed, ...r }) => { const m = last_sealed ? got.get(r.last_id ?? '') : undefined; return m ? { ...r, last_kind: m.kind ?? null, last_body: m.locked ? null : m.body ?? null } : r; }); // « last_body » vide : illisible ici, et la liste le dit
}
export const inboxQ = () => queryOptions({ queryKey: ['inbox'], structuralSharing: sameIds, queryFn: async () => { const since = Date.now(), r = await openRows(await rpc<Row[]>('inbox_sealed')); return catchUpInbox(since, r.map((x) => ({ ...x, unread: Number(x.unread) }))); } });
export const useInbox = () => useQuery(inboxQ());
/** Ce qu'une discussion ouverte doit savoir de sa ligne d'accueil. Un message qui arrive ne la change pas. */
export type RowLite = Pick<Row, 'id' | 'type' | 'other_id' | 'title' | 'avatar_path' | 'ttl_seconds' | 'member_count' | 'muted_until' | 'cleared_at'>;
export const useRow = (id: string): RowLite | undefined => useQuery({ ...inboxQ(), select: useCallback((l: Row[]): RowLite | null => { const r = l.find((x) => x.id === id); return r ? { id, type: r.type, other_id: r.other_id, title: r.title, avatar_path: r.avatar_path, ttl_seconds: r.ttl_seconds, member_count: r.member_count, muted_until: r.muted_until, cleared_at: r.cleared_at } : null; }, [id]) }).data ?? undefined;
/** Personne → discussion privée déjà ouverte avec elle, même vide. */
export const directs = () => client.getQueryData<Record<string, string>>(['directs']) ?? {};
const remember = (person: string, conv: string) => { if (directs()[person] !== conv) client.setQueryData(['directs'], { ...directs(), [person]: conv }); return conv; };
/** Discussion déjà connue : elle s'ouvre avec ce qu'on sait, puis se complète. */
const guess = (me: string, id: string, r?: RowLite): Conv | undefined => {
  const k = chanOf(id); if (k) return { id, type: 'channel', title: k.name, description: k.description, avatar_path: k.avatar_path, only_admins_send: false, only_admins_add: false, ttl_seconds: null, created_by: null, members: [], channel: { id: '', community_id: k.id, kind: 'announcement', name: k.name, canal: true }, cleared_at: null };
  const other = r ? r.other_id : Object.entries(directs()).find(([, c]) => c === id)?.[0]; if (!r && !other) return undefined;
  return { id, type: other ? 'direct' : 'group', title: r?.title ?? null, description: '', avatar_path: r?.avatar_path ?? null, only_admins_send: false, only_admins_add: false, ttl_seconds: r?.ttl_seconds ?? null, created_by: null, members: [{ user_id: me, role: 'member' }, ...(other ? [{ user_id: other, role: 'member' as const }] : [])], channel: null, cleared_at: r?.cleared_at ?? null };
};
export const useConv = (id: string, me: string, row?: RowLite) => useQuery({ ...convQuery(id, me), placeholderData: () => guess(me, id, row) });
export const convQuery = (id: string, me: string) => queryOptions({
  queryKey: ['conv', id], queryFn: async (): Promise<Conv | null> => {
    const [v, s] = await Promise.all([supabase.from('conversations').select('*, conversation_members(user_id, role, joined_at), channels(id, community_id, kind, name, communities(style))').eq('id', id).maybeSingle(), supabase.from('conversation_state').select('cleared_at').eq('conversation_id', id).eq('user_id', me).maybeSingle()]);
    if (v.error) throw v.error;
    if (!v.data) return null;
    const { conversation_members: members, channels, ...d } = v.data as any, ch = Array.isArray(channels) ? channels[0] : channels;
    return { ...d, members, channel: ch ? { ...ch, canal: ch.communities?.style === 'canal' } : null, cleared_at: s.data?.cleared_at ?? null };
  },
});
const FIELDS = '*, message_reactions(user_id, emoji), message_receipts(user_id, delivered_at, read_at), poll_votes(user_id, choice)', PAGE = 40;
export const useMessages = (id: string, cleared: string | null, on: boolean) => useInfiniteQuery({ ...msgsQuery(id, cleared), enabled: on });
/** Prépare les discussions de la liste, trois à la fois : celles qui manquent, et celles qui ont un message plus récent. */
export async function warmChats(me: string, rows: Row[]) {
  const todo = rows.slice(0, 30);
  const one = async (r: Row) => {
    const key = ['msgs', r.id, r.cleared_at], old = client.getQueryData<InfiniteData<Msg[]>>(key), late = !!old && !!r.last_id && !old.pages[0]?.some((m) => m.id === r.last_id);
    if (client.getQueryData(['conv', r.id]) === undefined) await client.prefetchQuery(convQuery(r.id, me));
    if (!old || late) await client.prefetchInfiniteQuery({ ...msgsQuery(r.id, r.cleared_at), staleTime: 0 });
    // Les noms et photos de ceux qui parlent dans le groupe
    if (r.type === 'group') { const v = client.getQueryData<Conv | null>(['conv', r.id]), ids = [...new Set([...(v?.members.map((m) => m.user_id) ?? []), ...(client.getQueryData<InfiniteData<Msg[]>>(key)?.pages[0] ?? []).flatMap((m) => (m.sender_id ? [m.sender_id] : []))])].sort(), have = known(ids); if (ids.some((x) => !have?.has(x))) await client.prefetchQuery({ queryKey: ['people', ids.join()], staleTime: 60_000, queryFn: () => fetchProfiles(ids) }); }
  };
  await Promise.all([0, 1, 2].map(async () => { for (let r = todo.shift(); r; r = todo.shift()) { await calm(); await one(r); } }));
}
/** Prépare la discussion de chaque ami à qui on n'a pas encore écrit. Elle reste invisible tant qu'elle est vide. */
export async function warmFriends(me: string, friends: string[]) {
  const have = new Set(client.getQueryData<Row[]>(['inbox'])?.map((r) => r.other_id));
  for (const f of friends.filter((x) => !have.has(x) && !directs()[x]).slice(0, 30)) try { await calm(); const id = remember(f, await rpc<string>('open_direct', { other: f })), v = await client.fetchQuery(convQuery(id, me)); await client.prefetchInfiniteQuery(msgsQuery(id, v?.cleared_at ?? null)); } catch { /* cette personne n'accepte pas les messages : on le dira au toucher */ }
}
const msgsQuery = (id: string, cleared: string | null) => infiniteQueryOptions({
  queryKey: ['msgs', id, cleared], initialPageParam: null as string | null, structuralSharing: samePages,
  queryFn: async ({ pageParam }): Promise<Msg[]> => {
    let q = supabase.from('messages').select(FIELDS).eq('conversation_id', id).order('created_at', { ascending: false }).limit(PAGE);
    if (cleared) q = q.gt('created_at', cleared);
    if (pageParam) q = q.lt('created_at', pageParam);
    const since = Date.now(), l = ok(await q) as unknown as Msg[]; return catchUp(id, since, l.some((m) => m.sealed) ? await openAll(await myId(), l) : l, !pageParam);
  },
  getNextPageParam: (last) => (last.length < PAGE ? undefined : last[last.length - 1].created_at),
});
/** Change un message à l'écran avant la réponse du serveur. S'il refuse, le message redevient comme avant. */
export async function quickMsg(m: Msg, now: Partial<Msg>, run: () => Promise<unknown>) {
  change({ id: m.id, ...now });
  try { return await run(); } catch (e) { change({ id: m.id, ...Object.fromEntries(Object.keys(now).map((k) => [k, m[k as keyof Msg]])) }); throw e; }
}
export const setState = async (me: string, conversation_id: string, patch: object) => {
  const p = patch as Partial<Row> & { marked_unread?: boolean };
  await quick([[['inbox'], (l: Row[]) => (p.cleared_at ? l.filter((r) => r.id !== conversation_id) : l.map((r) => (r.id === conversation_id ? { ...r, ...p, ...(p.marked_unread && { unread: r.unread || 1 }) } : r)))]], async () => { const { error } = await supabase.from('conversation_state').upsert({ conversation_id, user_id: me, ...patch }, { onConflict: 'conversation_id,user_id' }); if (error) throw error; });
};
export const openDirect = async (id: string) => { const r = client.getQueryData<Row[]>(['inbox'])?.find((x) => x.type === 'direct' && x.other_id === id); if (r) return r.id; return directs()[id] ?? remember(id, await rpc<string>('open_direct', { other: id })); };
export const titleOf = (c: Conv | null | undefined, me: string, people?: Map<string, Profile>) => (!c ? '' : c.type === 'direct' ? people?.get(c.members.find((m) => m.user_id !== me)?.user_id ?? '')?.name || 'Utilisateur' : c.channel?.name ?? c.title ?? 'Groupe');
export const TTL: [number, string][] = [[0, 'Désactivés'], [86400, '24 heures'], [604800, '7 jours'], [7776000, '90 jours']];
export const sizeText = (n?: number) => (!n ? '' : n < 1e6 ? `${Math.max(1, Math.round(n / 1e3))} Ko` : `${(n / 1e6).toFixed(1).replace('.', ',')} Mo`);
