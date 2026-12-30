import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { ok, rpc, usePeople } from '../../core/db';
import { attempt, confirm, toast } from '../../core/dialog';
import { useNav, type S } from '../../core/nav';
import { Check } from '../../core/icones';
import { supabase } from '../../core/supabase';
import { useTheme } from '../../core/theme';
import { Button, Card, Field, Screen, Txt } from '../../core/ui';
import { useCalls } from '../calls/CallProvider';
import { useOutbox } from '../messages/outbox';

type Book = { conversation_id: string; name: string; amount: number; currency: string; members: string[]; round: number; paid: string[]; history: { round: number; who: string; paid: string[]; at: string }[]; created_by: string | null };
/** 25000 → « 25 000 ». Écrit à la main : le calendrier et les nombres d'Android sont lents. */
const money = (n: number) => String(n).replace(/\B(?=(\d{3})+$)/g, ' ');

export function Tontine({ navigation: n, route: { params: { id } } }: S<'Tontine'>) {
  const c = useTheme(), { me } = useCalls(), nav = useNav();
  const q = useQuery({ queryKey: ['tontine', id], refetchOnMount: 'always', refetchInterval: 20_000, queryFn: async () => (ok(await supabase.from('tontines').select('*').eq('conversation_id', id).maybeSingle()) as unknown as Book | null) });
  const group = useQuery({ queryKey: ['tontine-members', id], queryFn: async () => ok(await supabase.from('conversation_members').select('user_id, role').eq('conversation_id', id)) as unknown as { user_id: string; role: string }[] }).data;
  const t = q.data, ids = [...new Set([...(group?.map((m) => m.user_id) ?? []), ...(t?.members ?? [])])].sort(), people = usePeople(ids).data;
  const name = (u: string) => (u === me ? 'Vous' : people?.get(u)?.name ?? 'Utilisateur'), full = (u: string) => people?.get(u)?.name ?? 'Utilisateur';
  const boss = !!group?.some((m) => m.user_id === me && (m.role !== 'member' || t?.created_by === me));
  const run = (f: string, a: object, done?: string) => attempt(async () => { await rpc(f, a as never); await q.refetch(); }, done);
  if (q.data === undefined || !group) return <Screen title="Tontine" onBack={() => n.goBack()}><Txt dim style={{ padding: 16 }}>{q.isError ? 'Impossible d\'afficher cette page. Vérifiez votre connexion.' : 'Un instant…'}</Txt>{q.isError && <Button label="Réessayer" kind="soft" onPress={() => void q.refetch()} />}</Screen>;
  if (!t) return <Screen title="Nouvelle tontine" onBack={() => n.goBack()} scroll><Create ids={group.map((m) => m.user_id)} name={name} create={(a) => run('tontine_create', { c: id, ...a }, 'Tontine créée')} /></Screen>;
  const over = t.round > t.members.length, who = over ? '' : t.members[t.round - 1];
  const share = () => {
    const missing = t.members.filter((u) => !t.paid.includes(u)).map(full).join(', ');
    const lines = over ? [`Tontine « ${t.name} » : tous les tours sont terminés.`] : [`Tontine « ${t.name} », tour ${t.round} sur ${t.members.length}`, `Pour : ${full(who)}`, `Cotisation : ${money(t.amount)} ${t.currency}`, `Reçu : ${t.paid.length} sur ${t.members.length}, soit ${money(t.paid.length * t.amount)} ${t.currency}`, missing ? `Reste à donner : ${missing}` : 'Tout le monde a donné.'];
    useOutbox.getState().add({ me, conv: id, kind: 'text', body: lines.join('\n') }); toast('Envoyé dans le groupe'); nav.goBack();
  };
  return <Screen title={t.name} onBack={() => n.goBack()} scroll>
    <Card style={{ padding: 16, gap: 4 }}>
      <Txt dim style={{ fontSize: 14 }}>{over ? 'Terminée' : `Tour ${t.round} sur ${t.members.length}`}</Txt>
      <Txt bold style={{ fontSize: 21, lineHeight: 28 }}>{over ? 'Tous les tours sont faits' : `Pour : ${name(who)}`}</Txt>
      <Txt>{`Cotisation : ${money(t.amount)} ${t.currency}`}</Txt>
      {!over && <Txt bold style={{ color: c.main }}>{`Reçu : ${money(t.paid.length * t.amount)} sur ${money(t.members.length * t.amount)} ${t.currency}`}</Txt>}
    </Card>
    {!over && <Card style={{ marginTop: 12, paddingVertical: 4 }}>{t.members.map((u) => { const done = t.paid.includes(u); return <Pressable key={u} accessibilityRole="checkbox" accessibilityState={{ checked: done, disabled: !boss }} accessibilityLabel={`${full(u)}, ${done ? 'a donné' : 'pas encore'}`} disabled={!boss} onPress={() => void run('tontine_mark', { c: id, p_user: u, p_paid: !done })} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 52, paddingHorizontal: 14 }}>
      <View style={{ width: 26, height: 26, borderRadius: 13, borderWidth: 2, borderColor: done ? c.main : c.line, backgroundColor: done ? c.main : 'transparent', alignItems: 'center', justifyContent: 'center' }}>{done && <Check size={16} color="#fff" />}</View>
      <Txt n={1} style={{ flex: 1 }}>{name(u)}</Txt><Txt dim style={{ fontSize: 13 }}>{done ? 'a donné' : 'pas encore'}</Txt>
    </Pressable>; })}</Card>}
    <View style={{ gap: 10, marginTop: 14 }}>
      <Button label="Envoyer le point dans le groupe" onPress={share} />
      {boss && !over && <Button label="Passer au tour suivant" kind="soft" onPress={() => confirm('Passer au tour suivant ?', `${t.paid.length < t.members.length ? 'Tout le monde n\'a pas encore donné. ' : ''}Ce tour est rangé dans l'historique.`, 'Continuer', () => run('tontine_next', { c: id, p_round: t.round }, 'Tour suivant'), false)} />}
      {boss && <Button label="Supprimer la tontine" kind="link" onPress={() => confirm('Supprimer la tontine ?', 'Le carnet et son historique sont effacés pour tout le groupe.', 'Supprimer', () => run('tontine_delete', { c: id }))} />}
    </View>
    {!!t.history.length && <><Txt bold style={{ marginTop: 18, marginBottom: 6 }}>Historique</Txt><Card style={{ padding: 14, gap: 8 }}>{[...t.history].reverse().map((h) => <Txt key={h.round} style={{ fontSize: 14 }}>{`Tour ${h.round} : ${name(h.who)}, ${h.paid.length} sur ${t.members.length} cotisations`}</Txt>)}</Card></>}
    <Txt dim style={{ fontSize: 13, marginTop: 16, textAlign: 'center' }}>Vynex ne reçoit ni n'envoie d'argent : ceci est un carnet de suivi.</Txt>
  </Screen>;
}
/** L'ordre des tours est celui dans lequel on touche les noms. */
function Create({ ids, name, create }: { ids: string[]; name: (u: string) => string; create: (a: object) => void }) {
  const c = useTheme(), [title, setTitle] = useState(''), [amount, setAmount] = useState(''), [currency, setCurrency] = useState('FCFA'), [order, setOrder] = useState<string[]>([]);
  const value = Number(amount.replace(/\s/g, '')), ready = !!title.trim() && Number.isInteger(value) && value > 0 && value <= 1e9 && !!currency.trim() && order.length >= 2;
  return <View style={{ gap: 12 }}>
    <Field label="Nom de la tontine" value={title} onChangeText={setTitle} maxLength={60} />
    <Field label="Cotisation de chacun, par tour" value={amount} onChangeText={setAmount} keyboardType="number-pad" maxLength={10} />
    <Field label="Monnaie" value={currency} onChangeText={setCurrency} maxLength={8} autoCapitalize="characters" />
    <Txt bold>Touchez les participants dans l'ordre des tours</Txt>
    <Card style={{ paddingVertical: 4 }}>{ids.map((u) => { const at = order.indexOf(u); return <Pressable key={u} accessibilityRole="checkbox" accessibilityState={{ checked: at >= 0 }} accessibilityLabel={name(u)} onPress={() => setOrder(at >= 0 ? order.filter((x) => x !== u) : [...order, u])} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 52, paddingHorizontal: 14 }}>
      <View style={{ width: 28, height: 28, borderRadius: 14, borderWidth: 2, borderColor: at >= 0 ? c.main : c.line, backgroundColor: at >= 0 ? c.main : 'transparent', alignItems: 'center', justifyContent: 'center' }}>{at >= 0 && <Txt bold style={{ color: '#fff', fontSize: 13 }}>{String(at + 1)}</Txt>}</View><Txt n={1} style={{ flex: 1 }}>{name(u)}</Txt>
    </Pressable>; })}</Card>
    <Button label="Créer la tontine" disabled={!ready} onPress={() => create({ p_name: title.trim(), p_amount: value, p_currency: currency.trim(), p_members: order })} />
    <Txt dim style={{ fontSize: 13, textAlign: 'center' }}>Vynex ne reçoit ni n'envoie d'argent : ceci est un carnet de suivi.</Txt>
  </View>;
}
