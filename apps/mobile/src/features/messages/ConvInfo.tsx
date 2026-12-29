import { Camera, Link2, LogOut, PenLine, UserPlus } from '../../core/icones';
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { queryOptions, useQuery } from '@tanstack/react-query';
import { ok, reload, rpc, usePeople, usePicture } from '../../core/db';
import { Pic } from '../../core/pic';
import { attempt, confirm, sheet, toast } from '../../core/dialog';
import type { S } from '../../core/nav';
import { supabase } from '../../core/supabase';
import { useTheme } from '../../core/theme';
import { Button, Card, Empty, Field, Head, Item, Screen, Toggle, Txt } from '../../core/ui';
import { useCalls } from '../calls/CallProvider';
import { invite } from '../groups/invite';
import { Zoom } from '../people/PhotoView';
import { PersonRow, useFriends } from '../people/Picker';
import { pickPhoto } from '../profile/photo';
import { GroupAvatar } from './Chat';
import { useConv, useInbox, type Conv, type Msg } from './data';
import { useClear } from './parts';
import { SealItem } from './Secret';
import { isSealed, myId, openAll } from './scelle';

export function Shared({ id }: { id: string }) {
  const q = useQuery(sharedQ(id));
  if (!q.data?.length) return null;
  return <><Head>Photos partagées</Head><View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>{q.data.map((m) => <Thumb key={m.id} m={m} />)}</View></>;
}
const Thumb = ({ m }: { m: Msg }) => { const c = useTheme(), plain = usePicture('attachments', m.payload.path, !m.payload.fk), clear = useClear(m), q = m.payload.fk ? clear : plain; return <View style={{ width: '31.8%', aspectRatio: 1, borderRadius: 13, backgroundColor: c.bg2, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' }}>{q.data ? <Pic uri={q.data} style={{ width: '100%', height: '100%' }} label="Photo partagée" /> : null}</View>; };
function Edit({ v, close }: { v: Conv; close: () => void }) {
  const [t, setT] = useState(v.title ?? ''), [d, setD] = useState(v.description), [busy, setBusy] = useState(false);
  return <><Field label="Nom" value={t} onChangeText={setT} maxLength={80} /><Field label="Description" value={d} onChangeText={setD} maxLength={500} multiline /><Button label="Enregistrer" busy={busy} disabled={!t.trim()} onPress={async () => { setBusy(true); const good = await attempt(async () => { ok(await supabase.from('conversations').update({ title: t.trim(), description: d.trim() }).eq('id', v.id).select('id').single()); await reload('conv', 'inbox'); }, 'Groupe modifié'); setBusy(false); if (good) close(); }} /></>;
}
/** Photo de groupe ou de communauté : rangée dans le dossier de la personne qui l'envoie. */
export const setCover = (me: string, table: 'conversations' | 'communities', id: string) => attempt(async () => {
  const u = await pickPhoto(); if (!u) return;
  const path = `${me}/g-${Date.now()}.jpg`, up = await supabase.storage.from('avatars').upload(path, await (await fetch(u)).arrayBuffer(), { contentType: 'image/jpeg' }); if (up.error) throw up.error;
  ok(await supabase.from(table).update({ avatar_path: path }).eq('id', id).select('id').single()); await reload('conv', 'inbox', 'community', 'communities'); toast('Photo enregistrée');
});
function Add({ v, close }: { v: Conv; close: () => void }) {
  const q = useFriends(), [pick, setPick] = useState<string[]>([]), list = q.data?.filter((p) => !v.members.some((m) => m.user_id === p.id)) ?? [];
  if (!list.length) return <Empty q={q} title="Aucun ami à ajouter" />;
  return <>{list.map((p) => <PersonRow key={p.id} p={p} picked={pick.includes(p.id)} on={() => setPick((l) => (l.includes(p.id) ? l.filter((x) => x !== p.id) : [...l, p.id]))} />)}<Button label="Ajouter" disabled={!pick.length} onPress={async () => { const good = await attempt(async () => { const a = await rpc<string[]>('add_members', { c: v.id, p_members: pick }); await reload('conv', 'inbox'); toast(a.length < pick.length ? 'Certaines personnes n\'acceptent pas d\'être ajoutées.' : 'Membres ajoutés'); }); if (good) close(); }} /></>;
}
export function ConvInfo({ navigation: n, route: { params: { id } } }: S<'ConvInfo'>) {
  const c = useTheme(), { me } = useCalls(), q = useConv(id, me, useInbox().data?.find((x) => x.id === id)), v = q.data, people = usePeople(v?.members.map((m) => m.user_id) ?? []).data;
  if (!v) return <Screen title="Groupe" onBack={() => n.goBack()}><Empty q={q} title="Groupe indisponible" /></Screen>;
  const mine = v.members.find((m) => m.user_id === me)?.role, owner = mine === 'owner', admin = owner || mine === 'admin', set = (p: object) => attempt(async () => { ok(await supabase.from('conversations').update(p).eq('id', id).select('id').single()); await reload('conv'); });
  const role = (u: string, r: string, done: string) => attempt(async () => { await rpc('set_member_role', { c: id, u, r }); await reload('conv'); }, done);
  return (
    <Screen title="Infos du groupe" onBack={() => n.goBack()} scroll>
      <View style={{ alignItems: 'center', gap: 6 }}><View><Zoom shot={{ name: v.title ?? 'Groupe', path: v.avatar_path }}><GroupAvatar id={id} name={v.title ?? ''} path={v.avatar_path} size={110} /></Zoom>{admin && <Pressable accessibilityRole="button" accessibilityLabel="Changer la photo du groupe" hitSlop={8} onPress={() => void setCover(me, 'conversations', id)} style={{ position: 'absolute', right: 0, bottom: 0, width: 40, height: 40, borderRadius: 20, backgroundColor: c.fill, alignItems: 'center', justifyContent: 'center', borderWidth: 3, borderColor: c.bg }}><Camera size={17} color={c.onMain} /></Pressable>}</View><Txt bold style={{ fontSize: 22, lineHeight: 28 }}>{v.title ?? 'Groupe'}</Txt>{!!v.description && <Txt dim style={{ textAlign: 'center' }}>{v.description}</Txt>}</View>
      <Card>{admin && <Item icon={PenLine} label="Modifier le nom et la description" on={() => sheet({ title: 'Modifier le groupe', body: (close) => <Edit v={v} close={close} /> })} />}{(admin || !v.only_admins_add) && <Item icon={UserPlus} label="Ajouter des membres" on={() => sheet({ title: 'Ajouter des membres', body: (close) => <Add v={v} close={close} /> })} />}{(admin || !v.only_admins_add) && <Item icon={Link2} label="Inviter avec un lien" on={() => invite(id, v.title ?? 'Groupe', admin)} />}</Card>
      {admin && <><Head>Permissions</Head><Card><Toggle label="Seuls les administrateurs écrivent" value={v.only_admins_send} on={(x) => void set({ only_admins_send: x })} /><Toggle label="Seuls les administrateurs ajoutent" value={v.only_admins_add} on={(x) => void set({ only_admins_add: x })} /></Card></>}
      <Card><SealItem id={id} /></Card>
      <Shared id={id} />
      <Head>{`${v.members.length} membre${v.members.length > 1 ? 's' : ''}`}</Head>
      <Card>{[...v.members].sort((a, b) => 'owneradminmember'.indexOf(a.role) - 'owneradminmember'.indexOf(b.role)).map((m) => { const p = people?.get(m.user_id), label = m.role === 'owner' ? 'Propriétaire' : m.role === 'admin' ? 'Administrateur' : ''; return <PersonRow key={m.user_id} p={p ? { ...p, name: m.user_id === me ? `${p.name} (vous)` : p.name } : undefined} sub={label} on={m.user_id === me ? undefined : () => sheet({ title: p?.name, actions: [{ label: 'Voir le contact', on: () => n.navigate('Person', { id: m.user_id }) }, ...(owner ? [m.role === 'admin' ? { label: 'Retirer le rôle d\'administrateur', on: () => role(m.user_id, 'member', 'Rôle retiré') } : { label: 'Nommer administrateur', on: () => role(m.user_id, 'admin', 'Nouvel administrateur') }, { label: 'Retirer du groupe', danger: true, on: () => confirm(`Retirer ${p?.name} ?`, 'Cette personne ne verra plus les messages.', 'Retirer', () => role(m.user_id, 'removed', 'Membre retiré')) }] : [])] })} />; })}</Card>
      <Card><Item icon={LogOut} label="Quitter le groupe" danger on={() => confirm('Quitter ce groupe ?', owner ? 'Un autre membre deviendra propriétaire.' : 'Vous ne recevrez plus ses messages.', 'Quitter', () => attempt(async () => { await rpc('leave_conversation', { c: id }); await reload('inbox'); n.popToTop(); }, 'Vous avez quitté le groupe'))} /></Card>
    </Screen>
  );
}
export const sharedQ = (id: string) => queryOptions({ queryKey: ['shared', id], queryFn: async (): Promise<Msg[]> => {
  const F = 'id, conversation_id, sender_id, kind, payload, created_at, expires_at', get = () => supabase.from('messages').select(`${F}, sealed, attachments!inner(id)`).eq('conversation_id', id).is('deleted_at', null).order('created_at', { ascending: false }).limit(60);
  // Discussion chiffrée : la base ne sait pas lesquels sont des photos. Le téléphone ouvre les derniers fichiers et garde les photos
  const [plain, closed] = await Promise.all([supabase.from('messages').select(F).eq('conversation_id', id).eq('kind', 'image').is('deleted_at', null).order('created_at', { ascending: false }).limit(18), isSealed(id) ? get().not('sealed', 'is', null) : null]);
  const more = closed ? (await openAll(await myId(), ok(closed) as unknown as Msg[])).filter((m) => m.kind === 'image' && !m.payload.once) : []; return [...more, ...(ok(plain) as unknown as Msg[])].slice(0, 18);
} });
