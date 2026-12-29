import { queryOptions, useQuery } from '@tanstack/react-query';
import { Phone, PhoneCall, PhoneIncoming, PhoneMissed, PhoneOutgoing, Video } from '../../core/icones';
import { memo, useCallback, useEffect, useMemo, useState } from 'react';
import { FlatList, View } from 'react-native';
import { useNav, useTab } from '../../core/nav';
import { client } from '../../core/db';
import { sameIds } from '../../core/same';
import { supabase } from '../../core/supabase';
import { useNotices } from '../messages/Notices';
import { ago, type Profile } from '../../core/profiles';
import { tabSeen, useSeenQuery } from '../../core/seen';
import { useTheme } from '../../core/theme';
import { Brand, Button, Card, Chips, Empty, Fab, Ico, Line, Txt } from '../../core/ui';
import { useServices } from '../ai/api';
import { PersonRow } from '../people/Picker';
import { loadHistory, type HistoryItem } from './api';
import { useCalls } from './CallProvider';
import { clock, names } from './ui';

const Sep = () => <Line inset={81} />;
/** Onglet Appels : l'historique, et de quoi rappeler en un toucher. */
export function Calls() {
  const n = useNav(), c = useTheme(), { me, start, call } = useCalls(), idle = call.phase === 'idle', svc = useServices(), [f, setF] = useState<'all' | 'missed'>('all'), q = useSeenQuery(callsQ(me), tabSeen('calls')), data = useMemo(() => (q.data ?? []).filter((x) => f === 'all' || (x.missed && !x.out)), [q.data, f]);
  useEffect(() => { if (idle) void q.refetch(); }, [idle]);
  const draw = useCallback(({ item: x }: { item: HistoryItem }) => <Past x={x} start={start} />, [start]);
  return <View style={{ flex: 1 }}><Seen /><Brand title="Appels" />
    <Chips value={f} on={setF} options={[['all', 'Tous'], ['missed', 'Manqués']]} />
    <FlatList data={data} keyExtractor={(x) => x.id} refreshing={false} onRefresh={() => void q.refetch()} contentContainerStyle={{ paddingBottom: 88 }} ItemSeparatorComponent={Sep}
      ListHeaderComponent={svc.data?.appels === false ? <Card style={{ margin: 16, padding: 14 }}><Txt bold>Les appels ne sont pas encore activés</Txt><Txt dim style={{ fontSize: 15 }}>Le responsable de Vynex doit ajouter les clés LiveKit dans Supabase, ou les corriger.</Txt><Button label="Vérifier à nouveau" kind="link" busy={svc.isFetching} onPress={() => void svc.refetch()} /></Card> : undefined}
      ListEmptyComponent={<Empty q={q} icon={Phone} title={f === 'all' ? 'Aucun appel pour le moment' : 'Aucun appel manqué'} text={f === 'all' ? 'Appelez vos contacts en audio ou en vidéo, gratuitement avec internet.' : undefined} action={f === 'all' ? { label: 'Nouvel appel', on: () => n.navigate('NewCall') } : undefined} />}
      renderItem={draw} />
    <Fab icon={PhoneCall} label="Nouvel appel" on={() => n.navigate('NewCall')} />
  </View>;
}
/** Vus : la pastille de l'onglet s'efface. À part, pour que changer d'onglet ne redessine pas la liste. */
function Seen() {
  const here = useTab((s) => s.tab === 'calls'), news = useNotices().data?.some((x) => x.kind === 'missed_call' && !x.read_at);
  useEffect(() => { if (!news || !here) return; void supabase.from('notifications').update({ read_at: new Date().toISOString() }).eq('kind', 'missed_call').is('read_at', null).then(() => client.invalidateQueries({ queryKey: ['notices'] })); }, [news, here]);
  return null;
}
const Past = memo(function Past({ x, start }: { x: HistoryItem; start: (p: Profile[], video: boolean) => void }) {
  const c = useTheme(), n = useNav(), I = x.out ? PhoneOutgoing : x.missed ? PhoneMissed : PhoneIncoming, red = x.missed && !x.out;
  return <PersonRow p={x.people.length ? { ...x.people[0], name: names(x.people) } : undefined} on={() => x.people[0] && n.navigate('Person', { id: x.people[0].id })} lead={<I size={15} color={red ? c.danger : c.dim} />} sub={(x.out ? `Appel ${x.video ? 'vidéo' : 'audio'} sortant` : `Appel ${x.video ? 'vidéo' : 'audio'} ${x.missed ? 'manqué' : 'reçu'}`) + (x.seconds ? `, ${clock(x.seconds)}` : x.out && x.missed ? ', sans réponse' : '') + `, ${ago(x.at)}`} right={<Ico icon={x.video ? Video : Phone} label="Rappeler" color={red ? c.danger : c.main} on={() => start(x.people, x.video)} />} />;
});
export const callsQ = (me: string) => queryOptions({ queryKey: ['calls'], structuralSharing: sameIds, queryFn: () => loadHistory(me) });
