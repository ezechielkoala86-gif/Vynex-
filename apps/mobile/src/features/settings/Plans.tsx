import { useQuery } from '@tanstack/react-query';
import { Check, Crown } from 'lucide-react-native';
import { View } from 'react-native';
import { ok } from '../../core/db';
import { attempt, sheet } from '../../core/dialog';
import type { S } from '../../core/nav';
import { supabase } from '../../core/supabase';
import { useTheme } from '../../core/theme';
import { Button, Card, Empty, Head, Item, Screen, Txt } from '../../core/ui';
import { useCalls } from '../calls/CallProvider';

type Plan = { id: string; name: string; price_fcfa: number | null; ai_daily_limit: number; features: string[] };
/** Offres lues dans la base. Un prix s'affiche seulement une fois fixé par le responsable, dans la table « plans ». */
export function Plans({ navigation: n }: S<'Plans'>) {
  const c = useTheme(), { me } = useCalls(), q = useQuery({ queryKey: ['plans'], queryFn: async () => ({ plans: ok(await supabase.from('plans').select('*').eq('active', true).order('ai_daily_limit')) as Plan[], subs: ok(await supabase.from('subscriptions').select('plan_id, status, current_period_end')) as { plan_id: string; status: string; current_period_end: string }[], pays: ok(await supabase.from('payments').select('id, amount, status, created_at').order('created_at', { ascending: false }).limit(24)) as { id: string; amount: number; status: string; created_at: string }[], wait: !!(await supabase.from('plus_waitlist').select('user_id').maybeSingle()).data }) });
  const now = q.data?.subs.find((s) => s.status !== 'expired' && Date.parse(s.current_period_end) > Date.now())?.plan_id ?? 'free';
  const follow = (on: boolean) => attempt(async () => { const { error } = on ? await supabase.from('plus_waitlist').insert({ user_id: me }) : await supabase.from('plus_waitlist').delete().eq('user_id', me); if (error) throw error; await q.refetch(); }, on ? 'Votre intérêt est enregistré' : 'Retiré de la liste');
  const discover = (p: Plan) => sheet({ title: p.name, text: 'Vynex Plus n\'est pas encore en vente : son prix n\'est pas fixé et aucun paiement n\'est possible. Rien ne vous sera demandé.', body: () => <Card style={{ padding: 14 }}><List p={p} /></Card>, actions: [q.data?.wait ? { label: 'Ne plus suivre Vynex Plus', on: () => follow(false) } : { label: 'Ça m\'intéresse', main: true, on: () => follow(true) }] });
  return <Screen title="Abonnement" onBack={() => n.goBack()} scroll>{!q.data ? <Empty q={q} title="" /> : <>{q.data.plans.map((p) => { const plus = p.id !== 'free'; return <View key={p.id} style={{ borderRadius: 16, borderWidth: plus ? 1.5 : 1, borderColor: plus ? c.main : c.line, backgroundColor: c.bg2, padding: 16, gap: 10 }}>
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>{plus && <Crown size={22} color={c.main} strokeWidth={1.8} />}<Txt bold style={{ fontSize: 19, flex: 1 }}>{p.name}</Txt>{p.id === now && <Txt bold style={{ color: c.main, fontSize: 14 }}>Offre actuelle</Txt>}</View>
    {plus && <Txt dim style={{ fontSize: 15 }}>{p.price_fcfa ? `${p.price_fcfa.toLocaleString('fr-FR')} FCFA par mois` : 'Prix annoncé à l\'ouverture'}</Txt>}<List p={p} />
    {plus && p.id !== now && <Button label="Découvrir Plus" onPress={() => discover(p)} style={{ marginTop: 4 }} />}</View>; })}
    {q.data.wait && <Txt dim style={{ fontSize: 14 }}>Votre intérêt pour Vynex Plus est enregistré.</Txt>}
    <Head>Historique des paiements</Head>{q.data.pays.length ? <Card>{q.data.pays.map((x) => <Item key={x.id} label={`${x.amount.toLocaleString('fr-FR')} FCFA`} sub={`${new Date(x.created_at).toLocaleDateString('fr-FR')}, ${{ paid: 'payé', refunded: 'remboursé', failed: 'échoué' }[x.status] ?? x.status}`} />)}</Card> : <Txt dim style={{ marginLeft: 4 }}>Aucun paiement.</Txt>}</>}</Screen>;
}
function List({ p }: { p: Plan }) { const c = useTheme(); return <View style={{ gap: 8 }}>{p.features.map((f) => <View key={f} style={{ flexDirection: 'row', gap: 9 }}><Check size={18} color={c.main} style={{ marginTop: 2 }} /><Txt style={{ flex: 1, fontSize: 15 }}>{f}</Txt></View>)}<Txt dim style={{ fontSize: 14 }}>{`Vynex AI : ${p.ai_daily_limit} demandes par jour.`}</Txt></View>; }
