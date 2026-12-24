import { useQuery } from '@tanstack/react-query';
import { MessageCircle, Phone, QrCode, UserPlus, UserRoundPlus, Video } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { FlatList, View } from 'react-native';
import { fetchProfiles, searchProfiles, seenText } from '../../core/profiles';
import { ok, reload } from '../../core/db';
import { attempt } from '../../core/dialog';
import { useNav, type S } from '../../core/nav';
import { supabase } from '../../core/supabase';
import { useTheme } from '../../core/theme';
import { Button, Card, Empty, Head, Ico, Item, Screen, SearchBar, Txt } from '../../core/ui';
import { useCalls } from '../calls/CallProvider';
import { openDirect } from '../messages/data';
import { addFriend, answer, cancelAsk } from './actions';
import { PersonRow, useFriends } from './Picker';

export const useRequests = () => { const { me } = useCalls(); return useQuery({ queryKey: ['requests'], queryFn: async () => { const d = ok(await supabase.from('friend_requests').select('from_id, to_id, created_at')) as { from_id: string; to_id: string }[], who = await fetchProfiles(d.flatMap((r) => [r.from_id, r.to_id])); return { received: d.filter((r) => r.to_id === me).map((r) => who.get(r.from_id)!), sent: d.filter((r) => r.from_id === me).map((r) => who.get(r.to_id)!) }; } }); };
export function Contacts() {
  const c = useTheme(), n = useNav(), { start } = useCalls(), [text, setText] = useState(''), [q, setQ] = useState(''), friends = useFriends(), asks = useRequests(), searching = q.length >= 2;
  useEffect(() => { const t = setTimeout(() => setQ(text.trim()), 350); return () => clearTimeout(t); }, [text]);
  const found = useQuery({ queryKey: ['search', q], enabled: searching, queryFn: () => searchProfiles(q) }), wait = asks.data?.received.length ?? 0;
  const top = (
    <View style={{ gap: 8 }}><View style={{ flexDirection: 'row', alignItems: 'center', gap: 9, padding: 18, paddingBottom: 6 }}><Txt bold style={{ fontSize: 26, lineHeight: 33, flex: 1 }}>Contacts</Txt><Ico icon={QrCode} label="QR code" on={() => n.navigate('Qr')} color={c.text} /></View><SearchBar value={text} on={setText} placeholder="Nom ou @identifiant" />
      {!searching && <><Card style={{ marginHorizontal: 18, marginTop: 6 }}><Item icon={UserRoundPlus} label="Demandes d'amis" sub={wait ? `${wait} à accepter` : asks.data?.sent.length ? `${asks.data.sent.length} envoyée${asks.data.sent.length > 1 ? 's' : ''}` : 'Aucune en attente'} on={() => n.navigate('Requests')} /></Card>{!!friends.data?.length && <View style={{ paddingHorizontal: 18 }}><Head>{`Mes amis (${friends.data.length})`}</Head></View>}</>}</View>
  );
  return (
    <FlatList keyboardShouldPersistTaps="handled" data={searching ? found.data ?? [] : friends.data ?? []} keyExtractor={(p) => p.id} refreshing={false} onRefresh={() => void reload('friends', 'requests', 'search')} ListHeaderComponent={top} contentContainerStyle={{ paddingBottom: 24 }}
      ListEmptyComponent={<Empty q={searching ? found : friends} title={searching ? 'Personne trouvé' : 'Aucun ami pour le moment'} text={searching ? 'Vérifie le nom, ou demande son @identifiant.' : 'Cherche quelqu\'un avec son @identifiant, ou scanne son QR code.'} action={searching ? undefined : { label: 'Mon QR code', on: () => n.navigate('Qr') }} />}
      renderItem={({ item: p }) => <PersonRow p={p} sub={seenText(p) || (p.username ? `@${p.username}` : '')} on={() => n.navigate('Person', { id: p.id })} right={p.is_friend ? <View style={{ flexDirection: 'row', gap: 6 }}><Ico icon={MessageCircle} label={`Écrire à ${p.name}`} on={() => void attempt(async () => n.navigate('Chat', { id: await openDirect(p.id) }))} size={42} /><Ico icon={Phone} label={`Appel audio avec ${p.name}`} on={() => start([p], false)} size={42} /><Ico icon={Video} label={`Appel vidéo avec ${p.name}`} on={() => start([p], true)} size={42} /></View> : asks.data?.sent.some((x) => x.id === p.id) ? <Txt dim style={{ fontSize: 14 }}>Envoyée</Txt> : <Ico icon={UserPlus} label={`Ajouter ${p.name}`} on={() => void addFriend(p.id)} />} />} />
  );
}
export function Requests({ navigation: n }: S<'Requests'>) {
  const q = useRequests(), d = q.data, none = !d?.received.length && !d?.sent.length;
  return <Screen title="Demandes d'amis" onBack={() => n.goBack()} scroll pad={false}>{none ? <Empty q={q} title="Aucune demande" text="Celles que tu reçois ou envoies apparaîtront ici." /> : <>
    {!!d.received.length && <View style={{ paddingHorizontal: 18 }}><Head>Reçues</Head></View>}{d.received.map((p) => <View key={p.id}><PersonRow p={p} sub={p.username ? `@${p.username}` : ''} on={() => n.navigate('Person', { id: p.id })} /><View style={{ flexDirection: 'row', gap: 10, paddingHorizontal: 18 }}><Button label="Accepter" style={{ flex: 1 }} onPress={() => void answer(p.id, true)} /><Button label="Refuser" kind="soft" style={{ flex: 1 }} onPress={() => void answer(p.id, false)} /></View></View>)}
    {!!d.sent.length && <View style={{ paddingHorizontal: 18 }}><Head>Envoyées</Head></View>}{d.sent.map((p) => <PersonRow key={p.id} p={p} sub={p.username ? `@${p.username}` : ''} on={() => n.navigate('Person', { id: p.id })} right={<Button label="Annuler" kind="link" onPress={() => void cancelAsk(p.id)} />} />)}</>}</Screen>;
}
