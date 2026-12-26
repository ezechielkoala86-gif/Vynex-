import { queryOptions, useQuery } from '@tanstack/react-query';
import { useEffect } from 'react';
import { FlatList } from 'react-native';
import { client, ok, usePeople } from '../../core/db';
import { attempt } from '../../core/dialog';
import type { S } from '../../core/nav';
import { ago } from '../../core/profiles';
import { supabase } from '../../core/supabase';
import { Button, Empty, Screen } from '../../core/ui';
import { PersonRow } from '../people/Picker';

type Notice = { id: string; kind: string; actor_id: string | null; created_at: string; read_at: string | null };
export const useNotices = () => useQuery(noticesQ());
const TEXT: Record<string, string> = { friend_request: 'veut devenir votre ami', friend_accepted: 'a accepté votre demande' };
export function Notices({ navigation: n }: S<'Notices'>) {
  const q = useNotices(), people = usePeople(q.data?.flatMap((x) => (x.actor_id ? [x.actor_id] : [])) ?? []).data;
  useEffect(() => { if (q.data?.some((x) => !x.read_at)) void supabase.from('notifications').update({ read_at: new Date().toISOString() }).is('read_at', null).then(() => client.invalidateQueries({ queryKey: ['notices'], refetchType: 'none' })); }, [q.data]);
  const clear = () => attempt(async () => { const { error } = await supabase.from('notifications').delete().not('id', 'is', null); if (error) throw error; await q.refetch(); }, 'Notifications effacées');
  return <Screen title="Notifications" onBack={() => n.goBack()}><FlatList data={q.data ?? []} keyExtractor={(x) => x.id} refreshing={false} onRefresh={() => void q.refetch()} ListEmptyComponent={<Empty q={q} title="Rien de nouveau" text="Les demandes d'amis apparaîtront ici." />} ListFooterComponent={q.data?.length ? <Button label="Tout effacer" kind="link" onPress={() => void clear()} /> : undefined}
    renderItem={({ item: x }) => <PersonRow p={people?.get(x.actor_id ?? '')} sub={`${TEXT[x.kind] ?? x.kind}, ${ago(x.created_at)}`} on={() => (x.kind === 'friend_request' ? n.navigate('Requests') : x.actor_id && n.navigate('Person', { id: x.actor_id }))} />} /></Screen>;
}
export const noticesQ = () => queryOptions({ queryKey: ['notices'], queryFn: async () => ok(await supabase.from('notifications').select('id, kind, actor_id, created_at, read_at').order('created_at', { ascending: false }).limit(60)) as Notice[] });
