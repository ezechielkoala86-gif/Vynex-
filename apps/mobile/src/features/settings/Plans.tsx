import { useQuery } from '@tanstack/react-query';
import { Check } from 'lucide-react-native';
import { View } from 'react-native';
import { ok } from '../../core/db';
import type { S } from '../../core/nav';
import { supabase } from '../../core/supabase';
import { useTheme } from '../../core/theme';
import { Card, Empty, Head, Item, Screen, Txt } from '../../core/ui';

export function Plans({ navigation: n }: S<'Plans'>) {
  const c = useTheme(), q = useQuery({ queryKey: ['plans'], queryFn: async () => ({ plans: ok(await supabase.from('plans').select('*').eq('active', true).order('price_fcfa')) as { id: string; name: string; price_fcfa: number; max_file_mb: number; ai_daily_limit: number; features: string[] }[], subs: ok(await supabase.from('subscriptions').select('plan_id, status, current_period_end')) as { plan_id: string; status: string; current_period_end: string }[], pays: ok(await supabase.from('payments').select('id, amount, status, created_at').order('created_at', { ascending: false }).limit(24)) as { id: string; amount: number; status: string; created_at: string }[] }) });
  const now = q.data?.subs.find((s) => s.status !== 'expired' && Date.parse(s.current_period_end) > Date.now())?.plan_id ?? 'free';
  return <Screen title="Offres Vynex" onBack={() => n.goBack()} scroll>{!q.data ? <Empty q={q} title="" /> : <>{q.data.plans.map((p) => <Card key={p.id} style={{ padding: 18, gap: 8, borderWidth: p.id === now ? 2 : 0, borderColor: c.main }}><View style={{ flexDirection: 'row', alignItems: 'center' }}><Txt bold style={{ fontSize: 19, flex: 1 }}>{p.name}</Txt>{p.id === now && <Txt bold style={{ color: c.main, fontSize: 14 }}>Ton offre</Txt>}</View><Txt bold style={{ fontSize: 23, lineHeight: 30 }}>{p.price_fcfa ? `${p.price_fcfa.toLocaleString('fr-FR')} FCFA par mois` : 'Gratuit'}</Txt>{[...p.features, `Vynex AI : ${p.ai_daily_limit} demandes par jour`].map((f) => <View key={f} style={{ flexDirection: 'row', gap: 9 }}><Check size={18} color={c.ok} style={{ marginTop: 3 }} /><Txt style={{ flex: 1, fontSize: 15 }}>{f}</Txt></View>)}</Card>)}
    <Txt dim>Les offres payantes ne sont pas encore en vente. Le paiement sera ajouté avec la publication sur le Play Store. Pendant l'essai, les fichiers sont limités à 50 Mo pour tous.</Txt><Head>Historique des paiements</Head>{q.data.pays.length ? <Card>{q.data.pays.map((x) => <Item key={x.id} label={`${x.amount.toLocaleString('fr-FR')} FCFA`} sub={`${new Date(x.created_at).toLocaleDateString('fr-FR')}, ${{ paid: 'payé', refunded: 'remboursé', failed: 'échoué' }[x.status] ?? x.status}`} />)}</Card> : <Txt dim style={{ marginLeft: 4 }}>Aucun paiement.</Txt>}</>}</Screen>;
}
