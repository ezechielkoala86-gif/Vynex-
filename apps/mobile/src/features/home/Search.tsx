import { useQuery, type InfiniteData } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { ScrollView, View } from 'react-native';
import { client, ok, rpc, usePeople } from '../../core/db';
import type { S } from '../../core/nav';
import { ago, searchProfiles } from '../../core/profiles';
import { supabase } from '../../core/supabase';
import { Empty, Head, Screen, SearchBar, Txt } from '../../core/ui';
import { useCalls } from '../calls/CallProvider';
import { FoundRow } from '../channels/Channels';
import type { FoundChan } from '../channels/data';
import type { Found } from '../communities/data';
import { CommunityRow } from '../communities/Explorer';
import { useInbox, type Msg } from '../messages/data';
import { PersonRow } from '../people/Picker';

type Found_ = Pick<Msg, 'id' | 'conversation_id' | 'sender_id' | 'body' | 'created_at'>;
/** Discussions chiffrées : le serveur ne peut pas y chercher. Le téléphone cherche dans les messages qu'il a déjà ouverts. */
const inPhone = (q: string): Found_[] => client.getQueriesData<InfiniteData<Msg[]>>({ queryKey: ['msgs'] }).flatMap(([, d]) => d?.pages.flat() ?? []).filter((m) => m.e2e && !m.locked && !m.deleted_at && m.kind === 'text' && m.body.toLowerCase().includes(q.toLowerCase()));
/** Recherche dans tout Vynex. La base ne renvoie que ce que la personne a le droit de lire. */
export function Search({ navigation: n }: S<'Search'>) {
  const { me } = useCalls(), [text, setText] = useState(''), [q, setQ] = useState(''), inbox = useInbox().data ?? [];
  useEffect(() => { const t = setTimeout(() => setQ(text.trim()), 350); return () => clearTimeout(t); }, [text]);
  const r = useQuery({ queryKey: ['global', q], enabled: q.length >= 2, placeholderData: (x) => x, queryFn: async () => { const like = `%${q.replace(/[\\%_]/g, '\\$&')}%`, [people, coms, chans, msgs] = await Promise.all([searchProfiles(q), rpc<Found[]>('explore_communities', { q }), rpc<FoundChan[]>('explore_channels', { q }), supabase.from('messages').select('id, conversation_id, sender_id, body, created_at').eq('kind', 'text').is('deleted_at', null).is('sealed', null).ilike('body', like).order('created_at', { ascending: false }).limit(30)]); return { people, coms, chans: chans.map((x) => ({ ...x, members: Number(x.members) })), msgs: [...ok(msgs) as Found_[], ...inPhone(q)].sort((a, b) => b.created_at.localeCompare(a.created_at)).slice(0, 40) }; } });
  const d = r.data, groups = q.length >= 2 ? inbox.filter((x) => x.type === 'group' && (x.title ?? '').toLowerCase().includes(q.toLowerCase())) : [], who = usePeople(d?.msgs.map((m) => m.sender_id ?? '') ?? []).data, none = d && !d.people.length && !d.coms.length && !d.chans.length && !d.msgs.length && !groups.length;
  const H = ({ t }: { t: string }) => <View style={{ paddingHorizontal: 12, paddingTop: 6 }}><Head>{t}</Head></View>;
  return <Screen title="Recherche" onBack={() => n.goBack()}><View style={{ paddingTop: 12 }}><SearchBar value={text} on={setText} placeholder="Personnes, groupes, canaux, messages…" /></View>
    <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingBottom: 30 }}>
      {q.length < 2 ? <Empty title="Rechercher dans Vynex" text="Personnes, @identifiants, discussions, groupes, canaux, communautés et messages." /> : !d || none ? <Empty q={r} title="Aucun résultat" text="Essayez un autre mot." /> : <>
        {!!d.people.length && <><H t="Personnes" />{d.people.map((p) => <PersonRow key={p.id} p={p} sub={p.username ? `@${p.username}` : ''} on={() => n.navigate('Person', { id: p.id })} />)}</>}
        {!!groups.length && <><H t="Groupes" />{groups.map((g) => <PersonRow key={g.id} p={{ id: g.id, name: g.title ?? 'Groupe' } as never} sub={`${g.member_count} membre${g.member_count > 1 ? 's' : ''}`} on={() => n.navigate('Chat', { id: g.id })} />)}</>}
        {!!d.chans.length && <><H t="Canaux" />{d.chans.map((x) => <FoundRow key={x.id} x={x} />)}</>}
        {!!d.coms.length && <><H t="Communautés" />{d.coms.map((x) => <CommunityRow key={x.id} x={x} />)}</>}
        {!!d.msgs.length && <><H t="Messages" />{d.msgs.map((m) => <PersonRow key={m.id} p={who?.get(m.sender_id ?? '')} sub={`${m.sender_id === me ? 'Vous : ' : ''}${m.body.replace(/\s+/g, ' ')}, ${ago(m.created_at)}`} on={() => n.navigate('Chat', { id: m.conversation_id })} />)}</>}
        {inbox.some((x) => x.e2e_at) && <Txt dim style={{ fontSize: 14, paddingHorizontal: 18, paddingTop: 10 }}>Dans les discussions chiffrées, la recherche porte sur les messages déjà chargés sur ce téléphone.</Txt>}</>}
    </ScrollView></Screen>;
}
