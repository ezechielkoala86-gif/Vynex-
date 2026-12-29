import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { View } from 'react-native';
import { ok, reload, rpc, usePeople } from '../../core/db';
import { attempt, confirm, sheet } from '../../core/dialog';
import { DANGER } from '../../core/erreurs';
import type { S } from '../../core/nav';
import { ago } from '../../core/profiles';
import { Pic } from '../../core/pic';
import { supabase } from '../../core/supabase';
import { useTheme } from '../../core/theme';
import { Card, Chips, Empty, Head, Item, Screen, Txt } from '../../core/ui';
import { useServices } from '../ai/api';
import { useCalls } from '../calls/CallProvider';
import { preview, type Kind } from '../messages/data';
import { useRole } from '../profile/MyProfile';
import { PlusDesk } from './PlusDesk';

const L: [string, string][] = [['comptes', 'Comptes'], ['actifs_7j', 'Actifs en 7 jours'], ['nouveaux_7j', 'Nouveaux en 7 jours'], ['messages_24h', 'Messages en 24 h'], ['appels_7j', 'Appels en 7 jours'], ['communautes', 'Communautés'], ['abonnes', 'Abonnés'], ['revenus_30j', 'Revenus 30 jours, FCFA'], ['suspendus', 'Comptes suspendus'], ['signalements', 'Signalements ouverts']];
const TYPE: Record<string, string> = { user: 'Compte', message: 'Message', story: 'Story', community: 'Communauté', bug: 'Problème', suggestion: 'Idée' };
type Copy = { messages?: { id: string; kind: Kind; body: string; at: string; name?: string | null; fourni?: boolean }[] | null; image?: string | null };
type Report = { id: string; reporter_id: string | null; target_type: string; target_id: string | null; reason: string; about: string | null; copy: Copy | null; created_at: string };
type Wrong = { id: string; reason: string; answer: string; created_at: string };
/** Ce que la personne a joint : les textes signalés et la photo réduite, rien d'autre de la discussion. */
function Proof({ copy }: { copy: Copy }) {
  const c = useTheme();
  return <View style={{ gap: 8 }}>{copy.messages?.map((x) => <View key={x.id} style={{ backgroundColor: c.bg2, borderRadius: 14, padding: 12, gap: 3 }}><Txt>{preview(x.kind, x.body || x.name || '')}</Txt><Txt dim style={{ fontSize: 13 }}>{ago(x.at)}</Txt>{x.fourni && <Txt dim style={{ fontSize: 13 }}>Message chiffré : ce texte est celui que la personne qui signale a lu. Vynex ne peut pas le vérifier.</Txt>}</View>)}{!!copy.image && <Pic uri={`data:image/jpeg;base64,${copy.image}`} style={{ width: '100%', height: 260, borderRadius: 14 }} fit="contain" label="Photo signalée" />}</View>;
}
/** Chiffres et signalements. Aucun accès aux conversations privées. */
export function Admin({ navigation: n }: S<'Admin'>) {
  const { me } = useCalls(), admin = useRole(me) === 'admin', [f, setF] = useState<'open' | 'reviewing' | 'closed'>('open'), svc = useServices().data;
  const st = useQuery({ queryKey: ['admin-stats'], enabled: admin, queryFn: () => rpc<Record<string, number>>('admin_stats') }), q = useQuery({ queryKey: ['reports', f], queryFn: async () => ok(await supabase.from('reports').select('*').eq('status', f).order('created_at', { ascending: false }).limit(100)) as Report[] });
  const wrong = useQuery({ queryKey: ['reports', 'ai'], queryFn: async () => ok(await supabase.from('ai_reports').select('id, reason, answer, created_at').eq('status', 'open').order('created_at', { ascending: false }).limit(50)) as Wrong[] });
  // Mise en danger d'un enfant : toujours en tête
  const list = [...(q.data ?? [])].sort((a, b) => Number(b.reason.startsWith(DANGER)) - Number(a.reason.startsWith(DANGER)));
  const people = usePeople(list.flatMap((r) => (r.about ? [r.about] : []))).data, act = (g: () => PromiseLike<unknown>, t: string) => attempt(async () => { await g(); await reload('reports', 'admin-stats'); }, t), set = (id: string, s: string, t: string) => act(() => rpc('admin_close_report', { r: id, p_status: s }), t), hold = (u: string, days: number, t: string) => act(() => rpc('admin_suspend', { target: u, days }), t);
  const show = (r: Report) => sheet({
    title: TYPE[r.target_type], text: r.reason, body: r.copy ? () => <Proof copy={r.copy!} /> : undefined,
    actions: [
      ...(r.about ? [{ label: 'Voir le profil', on: () => n.navigate('Person', { id: r.about! }) }] : []), ...(f !== 'reviewing' ? [{ label: 'Mettre en cours', on: () => set(r.id, 'reviewing', 'En cours') }] : []), ...(f !== 'closed' ? [{ label: 'Fermer le signalement', on: () => set(r.id, 'closed', 'Fermé') }] : []),
      ...(['message', 'story'].includes(r.target_type) ? [{ label: 'Retirer ce contenu', danger: true, on: () => confirm('Retirer ce contenu ?', 'Il disparaîtra pour tout le monde, sans retour possible.', 'Retirer', () => act(() => rpc('admin_remove_reported', { r: r.id }), 'Contenu retiré')) }] : []),
      ...(r.about ? [{ label: 'Suspendre 7 jours', danger: true, on: () => hold(r.about!, 7, 'Compte suspendu') }, { label: 'Suspendre 1 an', danger: true, on: () => hold(r.about!, 365, 'Compte suspendu') }, { label: 'Lever la suspension', on: () => hold(r.about!, 0, 'Suspension levée') }] : []),
    ],
  });
  return (
    <Screen title="Administration" onBack={() => n.goBack()} scroll>
      {admin && (st.data ? <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>{L.map(([k, l]) => <Card key={k} style={{ width: '48%', padding: 14 }}><Txt bold style={{ fontSize: 24, lineHeight: 31 }}>{Number(st.data[k] ?? 0).toLocaleString('fr-FR')}</Txt><Txt dim style={{ fontSize: 14 }}>{l}</Txt></Card>)}</View> : <Empty q={st} title="" />)}
      <Head>État des services</Head><Card><Item label="Base de données" right={<Txt dim>{q.isError ? 'Erreur' : 'Active'}</Txt>} /><Item label="Appels, LiveKit" right={<Txt dim>{svc?.appels ? 'Actif' : 'Clés manquantes'}</Txt>} /><Item label="Vynex AI, OpenAI" right={<Txt dim>{svc?.ia ? 'Actif' : 'Clé manquante'}</Txt>} /><Item label="Voix naturelle, ElevenLabs" right={<Txt dim>{svc?.voix ? 'Clé présente' : 'Clé manquante'}</Txt>} /></Card>
      {admin && <PlusDesk />}
      <Head>Signalements</Head><View style={{ marginHorizontal: -18 }}><Chips value={f} on={setF} options={[['open', 'Nouveaux'], ['reviewing', 'En cours'], ['closed', 'Fermés']]} /></View>
      {list.length ? <Card>{list.map((r) => <Item key={r.id} label={[TYPE[r.target_type], r.about ? people?.get(r.about)?.name : ''].filter(Boolean).join(' : ')} sub={`${r.reason}\n${ago(r.created_at)}`} on={() => show(r)} />)}</Card> : <Empty q={q} title="Aucun signalement" />}
      {!!wrong.data?.length && <><Head>Réponses de l'IA signalées</Head><Card>{wrong.data.map((r) => <Item key={r.id} label={r.reason} sub={ago(r.created_at)} on={() => sheet({ title: r.reason, text: r.answer.slice(0, 4000), actions: [{ label: 'Fermer le signalement', on: () => act(async () => { ok(await supabase.from('ai_reports').update({ status: 'closed' }).eq('id', r.id).select('id')); }, 'Fermé') }] })} />)}</Card></>}
    </Screen>
  );
}
