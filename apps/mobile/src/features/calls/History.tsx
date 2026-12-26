import { queryOptions, useQuery } from '@tanstack/react-query';
import { Phone, Plus, Video } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { FlatList } from 'react-native';
import type { S } from '../../core/nav';
import { ago } from '../../core/profiles';
import { useTheme } from '../../core/theme';
import { Button, Card, Empty, Ico, Line, Screen, Tabs, Txt } from '../../core/ui';
import { useServices } from '../ai/api';
import { PersonRow } from '../people/Picker';
import { loadHistory } from './api';
import { useCalls } from './CallProvider';
import { clock, names } from './ui';

const Sep = () => <Line inset={81} />;
export function Calls({ navigation: n }: S<'Calls'>) {
  const c = useTheme(), { me, start, call } = useCalls(), idle = call.phase === 'idle', svc = useServices(), [f, setF] = useState<'all' | 'missed'>('all'), q = useQuery(callsQ(me)), data = (q.data ?? []).filter((x) => f === 'all' || (x.missed && !x.out));
  useEffect(() => { if (idle) void q.refetch(); }, [idle]);
  return <Screen title="Appels" onBack={() => n.goBack()} right={<Ico icon={Plus} label="Nouvel appel" on={() => n.navigate('NewCall')} color={c.main} />}>
    <Tabs value={f} on={setF} options={[['all', 'Tous'], ['missed', 'Manqués']]} />
    <FlatList data={data} keyExtractor={(x) => x.id} refreshing={false} onRefresh={() => void q.refetch()} contentContainerStyle={{ paddingBottom: 24 }} ItemSeparatorComponent={Sep}
      ListHeaderComponent={svc.data?.appels === false ? <Card style={{ margin: 16, padding: 14 }}><Txt bold>Les appels ne sont pas encore activés</Txt><Txt dim style={{ fontSize: 15 }}>Le responsable de Vynex doit ajouter les clés LiveKit dans Supabase, ou les corriger.</Txt><Button label="Vérifier à nouveau" kind="link" busy={svc.isFetching} onPress={() => void svc.refetch()} /></Card> : undefined}
      ListEmptyComponent={<Empty q={q} icon={Phone} title={f === 'all' ? 'Aucun appel pour le moment' : 'Aucun appel manqué'} text={f === 'all' ? 'Les appels passés et reçus apparaîtront ici.' : undefined} action={f === 'all' ? { label: 'Nouvel appel', on: () => n.navigate('NewCall') } : undefined} />}
      renderItem={({ item: x }) => <PersonRow p={x.people.length ? { ...x.people[0], name: names(x.people) } : undefined} on={() => x.people[0] && n.navigate('Person', { id: x.people[0].id })} sub={(x.out ? `Appel ${x.video ? 'vidéo' : 'audio'} sortant` : `Appel ${x.video ? 'vidéo' : 'audio'} ${x.missed ? 'manqué' : 'reçu'}`) + (x.seconds ? `, ${clock(x.seconds)}` : x.out && x.missed ? ', sans réponse' : '') + `, ${ago(x.at)}`} right={<Ico icon={x.video ? Video : Phone} label="Rappeler" color={x.missed && !x.out ? c.danger : c.main} on={() => start(x.people, x.video)} />} />} />
  </Screen>;
}
export const callsQ = (me: string) => queryOptions({ queryKey: ['calls'], queryFn: () => loadHistory(me) });
