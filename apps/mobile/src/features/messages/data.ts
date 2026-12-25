import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { client, ok, rpc } from '../../core/db';
import type { Profile } from '../../core/profiles';
import { supabase } from '../../core/supabase';

export type Kind = 'text' | 'image' | 'video' | 'voice' | 'file' | 'gif' | 'sticker' | 'contact' | 'location' | 'poll' | 'system';
export type Payload = { path?: string; mime?: string; size?: number; name?: string | null; w?: number | null; h?: number | null; duration?: number | null; wave?: number[]; options?: string[]; user?: string; lat?: number; lng?: number; fwd?: boolean; thumb?: string };
export type Msg = {
  id: string; conversation_id: string; sender_id: string | null; kind: Kind; body: string; payload: Payload; reply_to: string | null; created_at: string; edited_at: string | null; deleted_at: string | null; expires_at: string | null; pinned_at: string | null; thumb?: string | null;
  message_reactions: { user_id: string; emoji: string }[]; message_receipts: { user_id: string; delivered_at: string; read_at: string | null }[]; poll_votes: { user_id: string; choice: number }[];
};
export type Row = {
  id: string; type: 'direct' | 'group'; title: string | null; avatar_path: string | null; ttl_seconds: number | null; last_message_at: string; last_id: string | null; last_body: string | null; last_kind: Kind | null; last_sender: string | null; last_deleted: boolean; last_state: 'sent' | 'delivered' | 'read' | null;
  unread: number; other_id: string | null; member_count: number; pinned_at: string | null; archived_at: string | null; muted_until: string | null; cleared_at: string | null; favorite: boolean;
};
export type Conv = {
  id: string; type: 'direct' | 'group' | 'channel'; title: string | null; description: string; avatar_path: string | null; only_admins_send: boolean; only_admins_add: boolean; ttl_seconds: number | null; created_by: string | null;
  members: { user_id: string; role: 'owner' | 'admin' | 'member' }[]; channel: { id: string; community_id: string; kind: string; name: string } | null; cleared_at: string | null;
};
const LABEL: Record<Kind, string> = { text: '', image: 'Photo', video: 'Vidéo', voice: 'Message vocal', file: 'Document', gif: 'GIF', sticker: 'Autocollant', contact: 'Contact', location: 'Position', poll: 'Sondage', system: '' };
export const preview = (kind: Kind | null, body: string | null, deleted?: boolean) => (deleted ? 'Message supprimé' : !kind ? 'Aucun message' : kind === 'sticker' ? body ?? '' : [LABEL[kind], kind === 'text' || kind === 'poll' || !LABEL[kind] || body ? body : ''].filter(Boolean).join(' : '));
export const isMuted = (r: { muted_until: string | null }) => !!r.muted_until && Date.parse(r.muted_until) > Date.now();

export const useInbox = () => useQuery({ queryKey: ['inbox'], queryFn: () => rpc<Row[]>('inbox').then((r) => r.map((x) => ({ ...x, unread: Number(x.unread) }))) });
export const useConv = (id: string, me: string) => useQuery({
  queryKey: ['conv', id], queryFn: async (): Promise<Conv | null> => {
    const [v, s] = await Promise.all([supabase.from('conversations').select('*, conversation_members(user_id, role), channels(id, community_id, kind, name)').eq('id', id).maybeSingle(), supabase.from('conversation_state').select('cleared_at').eq('conversation_id', id).eq('user_id', me).maybeSingle()]);
    if (v.error) throw v.error;
    if (!v.data) return null;
    const { conversation_members: members, channels, ...d } = v.data as any, ch = Array.isArray(channels) ? channels[0] : channels;
    return { ...d, members, channel: ch ?? null, cleared_at: s.data?.cleared_at ?? null };
  },
});
const FIELDS = '*, message_reactions(user_id, emoji), message_receipts(user_id, delivered_at, read_at), poll_votes(user_id, choice)', PAGE = 40;
export const useMessages = (id: string, cleared: string | null, on: boolean) => useInfiniteQuery({
  queryKey: ['msgs', id, cleared], enabled: on, initialPageParam: null as string | null,
  queryFn: async ({ pageParam }): Promise<Msg[]> => {
    let q = supabase.from('messages').select(FIELDS).eq('conversation_id', id).order('created_at', { ascending: false }).limit(PAGE);
    if (cleared) q = q.gt('created_at', cleared);
    if (pageParam) q = q.lt('created_at', pageParam);
    return ok(await q) as unknown as Msg[];
  },
  getNextPageParam: (last) => (last.length < PAGE ? undefined : last[last.length - 1].created_at),
});
export const setState = async (me: string, conversation_id: string, patch: object) => {
  const { error } = await supabase.from('conversation_state').upsert({ conversation_id, user_id: me, ...patch }, { onConflict: 'conversation_id,user_id' });
  if (error) throw error;
  await client.invalidateQueries({ queryKey: ['inbox'] });
};
export const openDirect = async (id: string) => { const c = await rpc<string>('open_direct', { other: id }); return c; };
export const titleOf = (c: Conv | null | undefined, me: string, people?: Map<string, Profile>) => (!c ? '' : c.type === 'direct' ? people?.get(c.members.find((m) => m.user_id !== me)?.user_id ?? '')?.name || 'Utilisateur' : c.channel?.name ?? c.title ?? 'Groupe');
export const TTL: [number, string][] = [[0, 'Désactivés'], [86400, '24 heures'], [604800, '7 jours'], [7776000, '90 jours']];
export const sizeText = (n?: number) => (!n ? '' : n < 1e6 ? `${Math.max(1, Math.round(n / 1e3))} Ko` : `${(n / 1e6).toFixed(1).replace('.', ',')} Mo`);
