import { queryOptions, useQuery } from '@tanstack/react-query';
import { ok, rpc } from '../../core/db';
import { supabase } from '../../core/supabase';

export type Role = { id: string; community_id: string; name: string; color: string; rank: number; is_default: boolean; role_permissions: { permission: string }[] };
export type Channel = { id: string; conversation_id: string; name: string; category: string; kind: 'text' | 'announcement' | 'voice' | 'video'; position: number };
export type Event = { id: string; title: string; details: string; starts_at: string; created_by: string };
export type Community = { id: string; owner_id: string; name: string; description: string; avatar_path: string | null; category: Cat; is_public: boolean; channels: Channel[]; roles: Role[]; community_members: { user_id: string; muted_until: string | null }[]; member_roles: { user_id: string; role_id: string }[]; community_events: Event[] };
export const PERMS: [string, string][] = [['send', 'Écrire'], ['invite', 'Inviter'], ['announce', 'Publier des annonces'], ['manage_channels', 'Gérer les salons'], ['manage_roles', 'Gérer les rôles'], ['manage_events', 'Gérer les événements'], ['moderate', 'Modérer les messages'], ['ban', 'Exclure et bannir']];
export type Cat = 'actus' | 'business' | 'education' | 'musique' | 'sport' | 'tech' | 'design' | 'gaming' | 'autres';
export const CATS: [Cat, string][] = [['actus', 'Actualités'], ['business', 'Affaires'], ['education', 'Éducation'], ['musique', 'Musique'], ['sport', 'Sport'], ['tech', 'Tech'], ['design', 'Design'], ['gaming', 'Jeux'], ['autres', 'Autres']];
export type Found = { id: string; name: string; description: string; avatar_path: string | null; category: Cat; is_public: boolean; owner_id: string; members: number; joined: boolean };
export const useExplore = (q: string, cat: Cat | '') => useQuery({ queryKey: ['communities', q, cat], placeholderData: (x) => x, queryFn: () => rpc<Found[]>('explore_communities', { q, cat }) });
export const useCommunity = (id?: string) => useQuery(communityQ(id));
export const communityQ = (id?: string) => queryOptions({
  queryKey: ['community', id], enabled: !!id, staleTime: 5000, refetchInterval: 20_000, queryFn: async (): Promise<Community | null> => {
    const [a, m] = await Promise.all([supabase.from('communities').select('*, channels(*), roles(*, role_permissions(permission)), community_members(user_id, muted_until), community_events(*)').eq('id', id!).maybeSingle(), supabase.from('member_roles').select('user_id, role_id').eq('community_id', id!)]);
    if (a.error) throw a.error;
    return a.data ? ({ ...a.data, channels: [...a.data.channels].sort((x: Channel, y: Channel) => x.position - y.position), member_roles: m.data ?? [] } as Community) : null;
  },
});
export function permsOf(c: Community | null | undefined, u: string): Set<string> {
  if (!c) return new Set();
  if (c.owner_id === u) return new Set(['view', 'speak', ...PERMS.map((x) => x[0])]);
  const mine = new Set(c.member_roles.filter((r) => r.user_id === u).map((r) => r.role_id));
  return new Set(c.roles.filter((r) => r.is_default || mine.has(r.id)).flatMap((r) => r.role_permissions.map((p) => p.permission)));
}
export const rankOf = (c: Community, u: string) => (c.owner_id === u ? 100 : Math.max(0, ...c.member_roles.filter((r) => r.user_id === u).map((r) => c.roles.find((x) => x.id === r.role_id)?.rank ?? 0)));
/** La base revérifie chaque action ; ceci sert seulement à ne montrer que les boutons utiles. */
export const usePerms = (id: string | undefined, me: string) => permsOf(useCommunity(id).data, me);
