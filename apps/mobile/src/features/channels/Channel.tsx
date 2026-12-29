import { useFocusEffect } from '@react-navigation/native';
import { useQuery } from '@tanstack/react-query';
import { BellOff, BellRing, Camera, Gavel, LogOut, Megaphone, PenLine, Share2, Trash2, UserRoundPlus, UsersRound } from 'lucide-react-native';
import { useCallback, useEffect, useState } from 'react';
import { Pressable, Share, View } from 'react-native';
import { client, ok, reload, rpc, usePeople } from '../../core/db';
import { attempt, confirm, sheet } from '../../core/dialog';
import { goTab, nav, type S } from '../../core/nav';
import { Pic } from '../../core/pic';
import { ago } from '../../core/profiles';
import { supabase } from '../../core/supabase';
import { useTheme } from '../../core/theme';
import { Button, Card, Empty, Field, Head, Item, Line, Page, Screen, SearchBar, Title, Toggle, Txt } from '../../core/ui';
import { useCalls } from '../calls/CallProvider';
import { CATS, type Cat } from '../communities/data';
import { GroupAvatar } from '../messages/Chat';
import { setCover } from '../messages/ConvInfo';
import { isMuted, preview, setState } from '../messages/data';
import { report } from '../people/actions';
import { Zoom } from '../people/PhotoView';
import { PersonRow } from '../people/Picker';
import { Choice } from '../profile/ProfileSetup';
import { follow } from './Channels';
import { subs, useChanCard, useChannels, type Chan, type ChanCard } from './data';

type Any = Pick<Chan, 'id' | 'name' | 'is_public' | 'conversation_id'>;
/** Public : on le trouve par son nom. Privé : un code valable sept jours, réservé aux responsables. */
export const shareChannel = (x: Any) => attempt(async () => { const text = x.is_public ? `Suivez « ${x.name} » sur Vynex. Dans l'app : Canaux, Découvrir, puis cherchez « ${x.name} ».` : `Rejoignez le canal « ${x.name} » sur Vynex. Code d'invitation, valable 7 jours : ${await rpc<string>('create_invite', { c: x.id, p_days: 7 })}`; await Share.share({ message: text }); });
export const leave = (x: Any) => confirm(`Se désabonner de « ${x.name} » ?`, x.is_public ? 'Vous pourrez vous y abonner de nouveau.' : 'Il vous faudra une nouvelle invitation pour revenir.', 'Se désabonner', () => attempt(async () => { await rpc('leave_community', { c: x.id }); client.setQueryData<Chan[]>(['channels'], (l) => l?.filter((k) => k.id !== x.id)); await reload('channels', 'channels-explore', 'channel'); nav.navigate('Home'); goTab.set('channels'); }, 'Désabonné'));

export function ChannelNew({ navigation: n }: S<'ChannelNew'>) {
  const [t, setT] = useState(''), [d, setD] = useState(''), [k, setK] = useState<Cat>('autres'), [open, setOpen] = useState(true), [busy, setBusy] = useState(false);
  const go = async () => { setBusy(true); if (!(await attempt(async () => { const id = await rpc<string>('create_broadcast', { p_name: t.trim(), p_description: d.trim(), p_category: k, p_public: open }); await reload('channels', 'channels-explore'); n.replace('Channel', { id }); }, 'Canal créé'))) setBusy(false); };
  return <Page onBack={() => n.goBack()}><Title>Nouveau canal</Title><Txt dim>Vous publiez, vos abonnés lisent et réagissent. Ils ne se voient pas entre eux.</Txt><Field label="Nom du canal" value={t} onChangeText={setT} maxLength={60} /><Field label="Description, facultatif" value={d} onChangeText={setD} maxLength={500} multiline /><Choice label="Catégorie" value={k} onChange={setK} options={CATS} /><Card><Toggle label="Canal public" sub={open ? 'Tout le monde peut le trouver et s\'abonner' : 'Accessible seulement avec un code d\'invitation'} value={open} on={setOpen} /></Card><Button label="Créer le canal" busy={busy} disabled={t.trim().length < 2} onPress={() => void go()} /></Page>;
}
function Edit({ v, close }: { v: ChanCard; close: () => void }) {
  const [t, setT] = useState(v.name), [d, setD] = useState(v.description), [k, setK] = useState<Cat>(v.category), [open, setOpen] = useState(v.is_public);
  return <><Field label="Nom du canal" value={t} onChangeText={setT} maxLength={60} /><Field label="Description" value={d} onChangeText={setD} maxLength={500} multiline /><Choice label="Catégorie" value={k} onChange={setK} options={CATS} /><Card><Toggle label="Canal public" sub="Visible dans Découvrir" value={open} on={setOpen} /></Card><Button label="Enregistrer" disabled={t.trim().length < 2} onPress={async () => { if (await attempt(async () => { ok(await supabase.from('communities').update({ name: t.trim(), description: d.trim(), category: k, is_public: open }).eq('id', v.id).select('id').single()); await reload('channel', 'channels', 'channels-explore', 'conv'); }, 'Canal modifié')) close(); }} /></>;
}
type Sub = { user_id: string; owner: boolean; admin: boolean; joined_at: string };
/** Abonnés : liste réservée aux responsables. Le propriétaire nomme les administrateurs. */
function People({ v, me }: { v: ChanCard; me: string }) {
  const [text, setText] = useState(''), [q, setQ] = useState(''), l = useQuery({ queryKey: ['channel-people', v.id, q], placeholderData: (x) => x, queryFn: () => rpc<Sub[]>('channel_people', { c: v.id, q }) }), who = usePeople(l.data?.map((x) => x.user_id) ?? []).data, owner = v.owner_id === me;
  useEffect(() => { const t = setTimeout(() => setQ(text.trim()), 300); return () => clearTimeout(t); }, [text]);
  const done = () => reload('channel-people', 'channel', 'channels'), mod = (u: string, a: string, t: string) => attempt(async () => { await rpc('moderate_member', { c: v.id, target: u, p_action: a }); await done(); }, t);
  const menu = (x: Sub) => { const p = who?.get(x.user_id), name = p?.name ?? 'Utilisateur'; sheet({ title: name, actions: [{ label: 'Voir le profil', on: () => nav.navigate('Person', { id: x.user_id }) },
    ...(owner ? [{ label: x.admin ? 'Retirer le rôle d\'administrateur' : 'Nommer administrateur', on: () => attempt(async () => { await rpc('set_channel_admin', { c: v.id, target: x.user_id, give: !x.admin }); await done(); }, x.admin ? 'Rôle retiré' : 'Nouvel administrateur') }] : []),
    ...(owner || !x.admin ? [{ label: 'Retirer du canal', danger: true, on: () => confirm(`Retirer ${name} ?`, 'Cette personne pourra se réabonner.', 'Retirer', () => mod(x.user_id, 'kick', 'Abonné retiré')) }, { label: 'Bannir', danger: true, on: () => confirm(`Bannir ${name} ?`, 'Cette personne ne pourra plus revenir.', 'Bannir', () => mod(x.user_id, 'ban', 'Abonné banni')) }] : [])] }); };
  return <><Head>Abonnés</Head><View style={{ marginHorizontal: -16 }}><SearchBar value={text} on={setText} placeholder="Rechercher un abonné" /></View><Card>{l.data?.map((x, i) => <View key={x.user_id}>{i > 0 && <Line inset={81} />}<PersonRow p={who?.get(x.user_id)} sub={x.owner ? 'Propriétaire' : x.admin ? 'Administrateur' : 'Abonné'} on={x.user_id === me || x.owner ? undefined : () => menu(x)} /></View>)}</Card>{!l.data?.length && <Empty q={l} title={q ? 'Aucun abonné trouvé' : 'Aucun abonné'} />}<Banned id={v.id} /></>;
}
function Banned({ id }: { id: string }) {
  const q = useQuery({ queryKey: ['bans', id], queryFn: async () => ok(await supabase.from('community_bans').select('user_id').eq('community_id', id)) as { user_id: string }[] }), who = usePeople(q.data?.map((x) => x.user_id) ?? []).data;
  if (!q.data?.length) return null;
  return <><Head>Personnes bannies</Head><Card>{q.data.map((b) => { const name = who?.get(b.user_id)?.name ?? 'Utilisateur'; return <Item key={b.user_id} icon={Gavel} label={name} on={() => confirm(`Autoriser ${name} à revenir ?`, '', 'Lever le bannissement', () => attempt(async () => { await rpc('moderate_member', { c: id, target: b.user_id, p_action: 'unban' }); await reload('bans'); }, 'Bannissement levé'), false)} />; })}</Card></>;
}
/** Fiche d'un canal. Avant l'abonnement à un canal public, ses dernières publications sont visibles. */
export function Channel({ navigation: n, route: { params: { id } } }: S<'Channel'>) {
  const c = useTheme(), { me } = useCalls(), q = useChanCard(id), v = q.data, mine = useChannels().data?.find((x) => x.id === id), [busy, setBusy] = useState(false);
  useFocusEffect(useCallback(() => { void reload('channel', 'channel-people'); }, [id]));
  if (!v) return <Screen title="Canal" onBack={() => n.goBack()}><Empty q={q} icon={Megaphone} title="Canal indisponible" text="Il est privé, ou il a été supprimé." /></Screen>;
  const owner = v.owner_id === me, quiet = !!mine && isMuted(mine), kind = CATS.find((x) => x[0] === v.category)?.[1];
  return (
    <Screen title={v.joined ? 'Infos du canal' : v.name} onBack={() => n.goBack()} scroll>
      <View style={{ alignItems: 'center', gap: 6 }}>
        <View><Zoom shot={{ name: v.name, path: v.avatar_path }}><GroupAvatar id={id} name={v.name} path={v.avatar_path} size={112} /></Zoom>{owner && <Pressable accessibilityRole="button" accessibilityLabel="Changer la photo du canal" hitSlop={8} onPress={() => void setCover(me, 'communities', id).then(() => reload('channel', 'channels'))} style={{ position: 'absolute', right: 0, bottom: 0, width: 40, height: 40, borderRadius: 20, backgroundColor: c.fill, alignItems: 'center', justifyContent: 'center', borderWidth: 3, borderColor: c.bg }}><Camera size={17} color={c.onMain} /></Pressable>}</View>
        <Txt bold style={{ fontSize: 23, lineHeight: 30, textAlign: 'center', marginTop: 4 }}>{v.name}</Txt>
        <Txt dim style={{ textAlign: 'center' }}>{[subs(v.members), v.is_public ? 'Canal public' : 'Canal privé', kind].filter(Boolean).join(' · ')}</Txt>
        {!!v.description && <Txt style={{ textAlign: 'center', marginTop: 4 }}>{v.description}</Txt>}
      </View>
      {v.joined ? <Button label={v.staff ? 'Publier' : 'Voir les publications'} onPress={() => n.navigate('Chat', { id: v.conversation_id })} /> : <Button label="S'abonner" busy={busy} onPress={async () => { setBusy(true); await follow(v); setBusy(false); }} />}
      {v.joined && <Card><Item icon={quiet ? BellOff : BellRing} label={quiet ? 'Alertes coupées' : 'Alertes activées'} sub={quiet ? 'Touchez pour être prévenu des publications' : 'Touchez pour ne plus être prévenu'} on={() => attempt(async () => { await setState(me, v.conversation_id, { muted_until: quiet ? null : '2099-01-01' }); await reload('channels'); }, quiet ? 'Alertes réactivées' : 'Alertes coupées')} />{(v.is_public || v.staff) && <><Line inset={64} /><Item icon={v.is_public ? Share2 : UserRoundPlus} label={v.is_public ? 'Partager le canal' : 'Inviter avec un code'} on={() => shareChannel(v)} /></>}{owner && <><Line inset={64} /><Item icon={PenLine} label="Modifier le canal" sub="Nom, description, catégorie, visibilité" on={() => sheet({ title: 'Modifier le canal', body: (close) => <Edit v={v} close={close} /> })} /></>}</Card>}
      {!v.joined && <><Head>Dernières publications</Head>{v.posts.length ? <View style={{ gap: 10 }}>{v.posts.map((p) => <Card key={p.id} style={{ padding: 14, gap: 8 }}>{!!p.thumb && <Pic uri={`data:image/jpeg;base64,${p.thumb}`} style={{ width: '100%', height: 170, borderRadius: 12 }} fit="cover" />}<Txt>{p.kind === 'text' ? p.body : preview(p.kind, p.body)}</Txt><Txt dim style={{ fontSize: 13 }}>{ago(p.created_at)}</Txt></Card>)}</View> : <Card style={{ padding: 16 }}><Txt dim>{q.isFetching ? 'Lecture des publications…' : 'Aucune publication pour le moment.'}</Txt></Card>}</>}
      {v.staff && !q.isPlaceholderData && <People v={v} me={me} />}
      <Card>{!owner && <Item icon={UsersRound} label="Signaler le canal" danger on={() => report('community', id)} />}{owner ? <Item icon={Trash2} label="Supprimer le canal" danger on={() => confirm('Supprimer ce canal ?', 'Toutes ses publications seront effacées pour tout le monde, sans retour possible.', 'Supprimer pour toujours', () => attempt(async () => { ok(await supabase.from('communities').delete().eq('id', id).select('id').single()); client.setQueryData<Chan[]>(['channels'], (l) => l?.filter((k) => k.id !== id)); await reload('channels', 'channels-explore'); n.popToTop(); }, 'Canal supprimé'))} /> : v.joined && <><Line inset={64} /><Item icon={LogOut} label="Se désabonner" danger on={() => leave(v)} /></>}</Card>
    </Screen>
  );
}
