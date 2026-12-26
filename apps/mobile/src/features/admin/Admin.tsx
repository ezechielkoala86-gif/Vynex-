import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { View } from 'react-native';
import { ok, reload, rpc, usePeople } from '../../core/db';
import { attempt, sheet } from '../../core/dialog';
import type { S } from '../../core/nav';
import { ago } from '../../core/profiles';
import { supabase } from '../../core/supabase';
import { Card, Chips, Empty, Head, Item, Screen, Txt } from '../../core/ui';
import { useServices } from '../ai/api';
import { useCalls } from '../calls/CallProvider';
import { useRole } from '../profile/MyProfile';
import { PlusDesk } from './PlusDesk';

const L: [string, string][] = [['comptes', 'Comptes'], ['actifs_7j', 'Actifs en 7 jours'], ['nouveaux_7j', 'Nouveaux en 7 jours'], ['messages_24h', 'Messages en 24 h'], ['appels_7j', 'Appels en 7 jours'], ['communautes', 'Communautés'], ['abonnes', 'Abonnés'], ['revenus_30j', 'Revenus 30 jours, FCFA'], ['suspendus', 'Comptes suspendus'], ['signalements', 'Signalements ouverts']];
const TYPE: Record<string, string> = { user: 'Compte', message: 'Message', story: 'Story', community: 'Communauté', bug: 'Problème', suggestion: 'Idée' };
/** Chiffres et signalements. Aucun accès aux conversations privées. */
export function Admin({ navigation: n }: S<'Admin'>) {
  const { me } = useCalls(), admin = useRole(me) === 'admin', [f, setF] = useState<'open' | 'reviewing' | 'closed'>('open'), svc = useServices().data;
  const st = useQuery({ queryKey: ['admin-stats'], enabled: admin, queryFn: () => rpc<Record<string, number>>('admin_stats') }), q = useQuery({ queryKey: ['reports', f], queryFn: async () => ok(await supabase.from('reports').select('*').eq('status', f).order('created_at', { ascending: false }).limit(100)) as { id: string; reporter_id: string | null; target_type: string; target_id: string | null; reason: string; created_at: string }[] });
  const people = usePeople(q.data?.flatMap((r) => (r.target_type === 'user' && r.target_id ? [r.target_id] : [])) ?? []).data, set = (id: string, s: string, t: string) => attempt(async () => { await rpc('admin_close_report', { r: id, p_status: s }); await reload('reports', 'admin-stats'); }, t), hold = (u: string, days: number, t: string) => attempt(async () => { await rpc('admin_suspend', { target: u, days }); await reload('admin-stats'); }, t);
  return (
    <Screen title="Administration" onBack={() => n.goBack()} scroll>
      {admin && (st.data ? <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>{L.map(([k, l]) => <Card key={k} style={{ width: '48%', padding: 14 }}><Txt bold style={{ fontSize: 24, lineHeight: 31 }}>{Number(st.data[k] ?? 0).toLocaleString('fr-FR')}</Txt><Txt dim style={{ fontSize: 14 }}>{l}</Txt></Card>)}</View> : <Empty q={st} title="" />)}
      <Head>État des services</Head><Card><Item label="Base de données" right={<Txt dim>{q.isError ? 'Erreur' : 'Active'}</Txt>} /><Item label="Appels, LiveKit" right={<Txt dim>{svc?.appels ? 'Actif' : 'Clés manquantes'}</Txt>} /><Item label="Vynex AI, OpenAI" right={<Txt dim>{svc?.ia ? 'Actif' : 'Clé manquante'}</Txt>} /><Item label="Voix naturelle, ElevenLabs" right={<Txt dim>{svc?.voix ? 'Clé présente' : 'Clé manquante'}</Txt>} /></Card>
      {admin && <PlusDesk />}
      <Head>Signalements</Head><View style={{ marginHorizontal: -18 }}><Chips value={f} on={setF} options={[['open', 'Nouveaux'], ['reviewing', 'En cours'], ['closed', 'Fermés']]} /></View>
      {q.data?.length ? <Card>{q.data.map((r) => { const u = r.target_type === 'user' ? r.target_id : null, name = u ? people?.get(u)?.name : ''; return <Item key={r.id} label={[TYPE[r.target_type], name].filter(Boolean).join(' : ')} sub={`${r.reason}\n${ago(r.created_at)}`} on={() => sheet({ title: TYPE[r.target_type], text: r.reason, actions: [...(u ? [{ label: 'Voir le profil', on: () => n.navigate('Person', { id: u }) }] : []), ...(f !== 'reviewing' ? [{ label: 'Mettre en cours', on: () => set(r.id, 'reviewing', 'En cours') }] : []), ...(f !== 'closed' ? [{ label: 'Fermer le signalement', on: () => set(r.id, 'closed', 'Fermé') }] : []), ...(u ? [{ label: 'Suspendre 7 jours', danger: true, on: () => hold(u, 7, 'Compte suspendu') }, { label: 'Suspendre 1 an', danger: true, on: () => hold(u, 365, 'Compte suspendu') }, { label: 'Lever la suspension', on: () => hold(u, 0, 'Suspension levée') }] : [])] })} />; })}</Card> : <Empty q={q} title="Aucun signalement" />}
    </Screen>
  );
}
