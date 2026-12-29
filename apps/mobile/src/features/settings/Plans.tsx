import { queryOptions, useQuery } from '@tanstack/react-query';
import { Check, Crown } from '../../core/icones';
import { useState } from 'react';
import { View } from 'react-native';
import { ok, reload, rpc } from '../../core/db';
import { attempt, sheet } from '../../core/dialog';
import type { S } from '../../core/nav';
import { supabase } from '../../core/supabase';
import { useTheme } from '../../core/theme';
import { dit } from '../../core/erreurs';
import { Button, Card, Empty, Field, Head, Item, Screen, Txt } from '../../core/ui';
import { useModels } from '../ai/api';
import { useCalls } from '../calls/CallProvider';
import { Choice } from '../profile/ProfileSetup';

type Plan = { id: string; name: string; price_fcfa: number | null; pay_info: string | null; ai_daily_limit: number; voice_chars: number; images_month: number; features: string[] };
/** Version de Google Play : une offre numérique doit y passer par le paiement de Google, pas encore relié. On n'y montre donc ni prix ni autre moyen de payer. */
const PLAY = process.env.EXPO_PUBLIC_STORE === 'play';
export const fcfa = (n: number) => `${n.toLocaleString('fr-FR')} FCFA`;
export const dayText = (d: string) => new Date(d).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });
const NOW = { pending: 'en vérification', accepted: 'accepté', refused: 'refusé, paiement introuvable' } as Record<string, string>;
/** Offres lues dans la base. Chaque limite affichée est celle que le serveur applique. Plus s'active seulement après vérification du paiement. */
export function Plans({ navigation: n }: S<'Plans'>) {
  const c = useTheme(), { me } = useCalls(), ai = useModels().data, q = useQuery(plansQ());
  const live = q.data?.subs.find((s) => s.status !== 'expired' && Date.parse(s.current_period_end) > Date.now()), now = live?.plan_id ?? 'free', voix = !!ai?.voix.on;
  const follow = (on: boolean) => attempt(async () => { const { error } = on ? await supabase.from('plus_waitlist').insert({ user_id: me }) : await supabase.from('plus_waitlist').delete().eq('user_id', me); if (error) throw error; await q.refetch(); }, on ? 'Votre intérêt est enregistré' : 'Retiré de la liste');
  const discover = (p: Plan) => (p.price_fcfa && p.pay_info && !PLAY ? sheet({ title: dit(p.name), body: (close) => <Buy p={p} close={close} /> })
    : sheet({ title: dit(p.name), text: PLAY ? 'Vynex Plus n\'est pas en vente dans cette version de l\'app. Rien ne vous sera demandé.' : 'Vynex Plus n\'est pas encore en vente : son prix n\'est pas fixé et aucun paiement n\'est possible. Rien ne vous sera demandé.', body: () => <Card style={{ padding: 14 }}><List p={p} voix={voix} /></Card>, actions: [q.data?.wait ? { label: 'Ne plus suivre Vynex Plus', on: () => follow(false) } : { label: 'Ça m\'intéresse', main: true, on: () => follow(true) }] }));
  return <Screen title="Abonnement" onBack={() => n.goBack()} scroll>{!q.data ? <Empty q={q} title="" /> : <>
    {!!ai && <Card style={{ padding: 16, gap: 12 }}><Txt bold>Mon utilisation</Txt>{ai.limit < 100_000 && <Bar label="Demandes à Vynex AI aujourd'hui" used={ai.used} max={ai.limit} />}{!!ai.images?.limit && <Bar label="Images créées ce mois-ci" used={ai.images.used} max={ai.images.limit} />}{voix && <Bar label="Voix naturelle ce mois-ci, en caractères" used={ai.voix.used} max={ai.voix.limit} />}{live && <Txt dim style={{ fontSize: 14 }}>{`Vynex Plus actif jusqu'au ${dayText(live.current_period_end)}. Rien n'est prélevé automatiquement : à cette date, votre compte repasse en gratuit.`}</Txt>}</Card>}
    {q.data.plans.map((p) => { const plus = p.id !== 'free'; return <View key={p.id} style={{ borderRadius: 16, borderWidth: plus ? 1.5 : 1, borderColor: plus ? c.main : c.line, backgroundColor: c.bg2, padding: 16, gap: 10 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>{plus && <Crown size={22} color={c.main} strokeWidth={1.8} />}<Txt bold style={{ fontSize: 19, flex: 1 }}>{dit(p.name)}</Txt>{p.id === now && <Txt bold style={{ color: c.main, fontSize: 14 }}>Offre actuelle</Txt>}</View>
      {plus && <Txt dim style={{ fontSize: 15 }}>{p.price_fcfa && !PLAY ? `${fcfa(p.price_fcfa)} par mois` : 'Prix annoncé à l\'ouverture'}</Txt>}{plus && <Txt style={{ fontSize: 15 }}>Tout ce qui est gratuit, et en plus :</Txt>}<List p={p} voix={voix} />
      {plus && <Button label={p.id === now ? 'Prolonger' : 'Découvrir Plus'} onPress={() => discover(p)} style={{ marginTop: 4 }} />}</View>; })}
    {q.data.wait && now === 'free' && <Txt dim style={{ fontSize: 14 }}>Votre intérêt pour Vynex Plus est enregistré.</Txt>}
    {!!q.data.asks.length && <><Head>Mes demandes</Head><Card>{q.data.asks.map((x) => <Item key={x.id} label={`${x.months} mois, ${fcfa(x.amount)}`} sub={`Référence ${x.ref}, ${NOW[x.status]}`} />)}</Card></>}
    <Head>Historique des paiements</Head>{q.data.pays.length ? <Card>{q.data.pays.map((x) => <Item key={x.id} label={fcfa(x.amount)} sub={`${dayText(x.created_at)}, ${{ paid: 'payé', refunded: 'remboursé', failed: 'échoué' }[x.status] ?? x.status}`} />)}</Card> : <Txt dim style={{ marginLeft: 4 }}>Aucun paiement.</Txt>}</>}</Screen>;
}
function Bar({ label, used, max }: { label: string; used: number; max: number }) {
  const c = useTheme(), pct = max ? Math.min(100, (used / max) * 100) : 0, f = (x: number) => x.toLocaleString('fr-FR');
  return <View style={{ gap: 6 }}><Txt style={{ fontSize: 14 }}>{label}</Txt><View accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: 100, now: Math.round(pct) }} style={{ height: 7, borderRadius: 4, backgroundColor: c.field, overflow: 'hidden' }}><View style={{ width: `${pct}%`, height: 7, borderRadius: 4, backgroundColor: c.fill }} /></View><Txt dim style={{ fontSize: 14 }}>{`${f(used)} sur ${f(max)}`}</Txt></View>;
}
function List({ p, voix }: { p: Plan; voix: boolean }) {
  const c = useTheme(), min = Math.round(p.voice_chars / 1000), all = [p.ai_daily_limit >= 100_000 ? 'Demandes à Vynex AI illimitées' : `${p.ai_daily_limit} demandes à Vynex AI par jour`, ...(voix && p.voice_chars ? [`Voix naturelle de Vynex AI : ${p.voice_chars.toLocaleString('fr-FR')} caractères par mois, environ ${min} minutes`] : []), ...(p.images_month ? [`${p.images_month} images créées par Vynex AI par mois`] : []), ...p.features.map(dit)];
  return <View style={{ gap: 8 }}>{all.map((f) => <View key={f} style={{ flexDirection: 'row', gap: 9 }}><Check size={18} color={c.main} style={{ marginTop: 2 }} /><Txt style={{ flex: 1, fontSize: 15 }}>{f}</Txt></View>)}</View>;
}
function Buy({ p, close }: { p: Plan; close: () => void }) {
  const [m, setM] = useState('1'), [ref, setRef] = useState(''), [busy, setBusy] = useState(false);
  const send = async () => { setBusy(true); const good = await attempt(async () => { await rpc('ask_plus', { p_months: Number(m), p_ref: ref }); await reload('plans'); }, 'Demande envoyée. Votre paiement va être vérifié.'); setBusy(false); if (good) close(); };
  return <View style={{ gap: 14 }}><Choice label="Durée" value={m} onChange={setM} options={[['1', '1 mois'], ['3', '3 mois'], ['6', '6 mois'], ['12', '12 mois']]} /><Txt bold style={{ fontSize: 22, lineHeight: 28 }}>{fcfa((p.price_fcfa ?? 0) * Number(m))}</Txt>
    <Card style={{ padding: 14, gap: 6 }}><Txt bold>1. Payez</Txt><Txt>{p.pay_info}</Txt></Card><Txt bold>2. Entrez la référence du paiement</Txt><Field label="Référence" value={ref} onChangeText={setRef} autoCapitalize="characters" maxLength={60} hint="Elle est dans le SMS de confirmation de votre paiement." />
    <Txt dim style={{ fontSize: 14 }}>Plus s'active après vérification du paiement par l'équipe Vynex, pas tout de suite. Aucun renouvellement automatique.</Txt><Button label="Envoyer ma demande" busy={busy} disabled={ref.trim().length < 4} onPress={() => void send()} /></View>;
}
export const plansQ = () => queryOptions({ queryKey: ['plans'], queryFn: async () => ({ plans: ok(await supabase.from('plans').select('*').eq('active', true).order('images_month')) as Plan[], subs: ok(await supabase.from('subscriptions').select('plan_id, status, current_period_end').order('current_period_end', { ascending: false })) as { plan_id: string; status: string; current_period_end: string }[], pays: ok(await supabase.from('payments').select('id, amount, status, created_at').order('created_at', { ascending: false }).limit(24)) as { id: string; amount: number; status: string; created_at: string }[], asks: ok(await supabase.from('plus_requests').select('id, amount, months, ref, status, created_at').order('created_at', { ascending: false }).limit(6)) as { id: string; amount: number; months: number; ref: string; status: string; created_at: string }[], wait: !!(await supabase.from('plus_waitlist').select('user_id').maybeSingle()).data }) });
