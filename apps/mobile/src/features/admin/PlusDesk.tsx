import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { View } from 'react-native';
import { ok, reload, rpc } from '../../core/db';
import { attempt, confirm, sheet } from '../../core/dialog';
import { supabase } from '../../core/supabase';
import { Button, Card, Empty, Field, Head, Item, Txt } from '../../core/ui';
import { Choice } from '../profile/ProfileSetup';
import { dayText, fcfa } from '../settings/Plans';

type Desk = { attente: number; demandes: { id: string; name: string; username: string; months: number; amount: number; ref: string }[]; abonnes: { id: string; name: string; username: string; until: string; ref: string; amount: number | null }[] };
/** Vente de Vynex Plus : prix, vérification des paiements, abonnés. La base refuse tout à qui n'est pas administrateur. */
export function PlusDesk() {
  const q = useQuery({ queryKey: ['plus-desk'], queryFn: async () => ({ ...(await rpc<Desk>('admin_plus')), plan: ok(await supabase.from('plans').select('price_fcfa, pay_info').eq('id', 'plus').single()) as { price_fcfa: number | null; pay_info: string | null } }) }), d = q.data;
  const act = (f: string, a: object, done: string) => attempt(async () => { await rpc(f, a as never); await reload('plus-desk', 'plans', 'people', 'admin-stats', 'ai-models'); }, done);
  if (!d) return <Empty q={q} title="" />;
  return <><Head>Vynex Plus</Head><Card><Item label="Prix et paiement" sub={d.plan.price_fcfa && d.plan.pay_info ? `${fcfa(d.plan.price_fcfa)} par mois, en vente` : 'Pas en vente : fixez le prix et la façon de payer'} on={() => sheet({ title: 'Prix de Vynex Plus', body: (close) => <Price plan={d.plan} save={async (p, i) => { if (await act('admin_set_plus', { p_price: p, p_info: i }, 'Enregistré')) close(); }} /> })} /><Item label="Offrir Vynex Plus" sub="Sans paiement, à une personne" on={() => sheet({ title: 'Offrir Vynex Plus', body: (close) => <Gift save={async (u, m) => { if (await act('admin_gift_plus', { p_username: u, p_months: m }, 'Vynex Plus offert')) close(); }} /> })} /><Item label="Personnes intéressées" right={<Txt dim>{String(d.attente)}</Txt>} /></Card>
    <Head>Paiements à vérifier</Head>{d.demandes.length ? <Card>{d.demandes.map((x) => <Item key={x.id} label={`${x.name}, ${fcfa(x.amount)}`} sub={`@${x.username}, ${x.months} mois, référence ${x.ref}`} on={() => sheet({ title: `${fcfa(x.amount)}, référence ${x.ref}`, text: 'Vérifiez d\'abord que vous avez reçu cette somme avec cette référence.', actions: [{ label: 'Paiement reçu, activer Plus', main: true, on: () => act('admin_answer_plus', { r: x.id, yes: true }, 'Vynex Plus activé') }, { label: 'Paiement introuvable', danger: true, on: () => act('admin_answer_plus', { r: x.id, yes: false }, 'Demande refusée') }] })} />)}</Card> : <Txt dim style={{ marginLeft: 4 }}>Aucune demande.</Txt>}
    {!!d.abonnes.length && <><Head>Abonnés</Head><Card>{d.abonnes.map((x) => <Item key={x.id} label={x.name} sub={`Jusqu'au ${dayText(x.until)}, ${x.amount ? fcfa(x.amount) : 'offert'}`} on={() => confirm(`Arrêter Plus pour ${x.name} ?`, x.amount ? `Le paiement de ${fcfa(x.amount)} sera noté remboursé. Vynex ne rend pas l'argent lui-même : renvoyez-le avec votre moyen de paiement.` : 'La personne repasse en gratuit.', 'Arrêter Plus', () => act('admin_refund_plus', { s: x.id }, 'Plus arrêté'))} />)}</Card></>}</>;
}
function Price({ plan, save }: { plan: { price_fcfa: number | null; pay_info: string | null }; save: (p: number | null, i: string) => void }) {
  const [p, setP] = useState(String(plan.price_fcfa ?? '')), [i, setI] = useState(plan.pay_info ?? '');
  return <View style={{ gap: 14 }}><Field label="Prix par mois, en FCFA" value={p} onChangeText={(x) => setP(x.replace(/\D/g, ''))} keyboardType="number-pad" maxLength={7} hint="Vide : Vynex Plus n'est pas en vente." /><Field label="Comment payer" value={i} onChangeText={setI} multiline maxLength={600} hint="Visible par tous : service, numéro qui reçoit, nom affiché." /><Button label="Enregistrer" onPress={() => save(p ? Number(p) : null, i)} /></View>;
}
function Gift({ save }: { save: (u: string, m: number) => void }) {
  const [u, setU] = useState(''), [m, setM] = useState('1');
  return <View style={{ gap: 14 }}><Field label="Identifiant" value={u} onChangeText={setU} autoCapitalize="none" autoCorrect={false} hint="Exemple : @prenom" /><Choice label="Durée" value={m} onChange={setM} options={[['1', '1 mois'], ['3', '3 mois'], ['12', '12 mois']]} /><Button label="Offrir" disabled={u.trim().length < 3} onPress={() => save(u, Number(m))} /></View>;
}
