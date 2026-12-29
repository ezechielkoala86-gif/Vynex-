import { useQuery } from '@tanstack/react-query';
import { BookUser, Megaphone, QrCode, Send, UserPlus, UsersRound } from '../../core/icones';
import { useEffect, useState } from 'react';
import { ScrollView, View } from 'react-native';
import { randomUUID } from 'expo-crypto';
import { client, reload, rpc } from '../../core/db';
import { attempt, toast } from '../../core/dialog';
import type { S } from '../../core/nav';
import { searchProfiles, type Profile } from '../../core/profiles';
import { tell } from '../../core/push';
import { supabase } from '../../core/supabase';
import { Button, Card, Empty, Field, Head, Item, Line, Screen, SearchBar, Txt } from '../../core/ui';
import { useAuth } from '../auth/store';
import { useCalls } from '../calls/CallProvider';
import { allowContacts, useContacts, useContactsAllowed } from '../people/phonebook';
import { FriendList, PersonRow, useFriends } from '../people/Picker';
import { useChannels } from '../channels/data';
import { openDirect, titleOf, useInbox, type Msg } from './data';
import { useOutbox, type LocalFile } from './outbox';
import { copyOut } from './save';
import { isSealed, sealLoaded, shut, shutMsg, stateOf, turnedOn, withKey } from './scelle';
import { usePeople } from '../../core/db';

export function NewChat({ navigation: n, route }: S<'NewChat'>) {
  const [group, setGroup] = useState(!!route.params?.group), [pick, setPick] = useState<string[]>([]), [name, setName] = useState(''), [busy, setBusy] = useState(false);
  const create = async () => { setBusy(true); if (!(await attempt(async () => { const id = await rpc<string>('create_group', { p_title: name.trim(), p_members: pick }), { count } = await supabase.from('conversation_members').select('*', { count: 'exact', head: true }).eq('conversation_id', id); await reload('inbox'); if ((count ?? 0) - 1 < pick.length) toast('Certaines personnes n\'acceptent pas d\'être ajoutées à un groupe.'); n.replace('Chat', { id }); }))) setBusy(false); };
  if (group) return <Screen title="Nouveau groupe" onBack={() => (route.params?.group ? n.goBack() : setGroup(false))}><View style={{ paddingHorizontal: 18, paddingBottom: 12, gap: 12 }}><Field label="Nom du groupe" value={name} onChangeText={setName} maxLength={80} /><Txt dim style={{ fontSize: 14 }}>{pick.length ? `${pick.length} personne${pick.length > 1 ? 's' : ''} choisie${pick.length > 1 ? 's' : ''}` : 'Choisissez les membres, ou ajoutez-les plus tard.'}</Txt></View><View style={{ flex: 1 }}><FriendList picked={pick} onPick={(p) => setPick((l) => (l.includes(p.id) ? l.filter((x) => x !== p.id) : [...l, p.id]))} /></View><View style={{ padding: 16 }}><Button label="Créer le groupe" busy={busy} disabled={!name.trim()} onPress={() => void create()} /></View></Screen>;
  return <Start n={n} group={() => setGroup(true)} />;
}
/** Nouvelle conversation : amis, personnes du répertoire, ou n'importe qui par son @identifiant. Un toucher ouvre la discussion. */
function Start({ n, group }: { n: S<'NewChat'>['navigation']; group: () => void }) {
  const [text, setText] = useState(''), [q, setQ] = useState(''), friends = useFriends(), phone = useAuth((s) => (s.session?.user.phone_confirmed_at ? s.session.user.phone : undefined)), allowed = useContactsAllowed(), book = useContacts(!!allowed.data, phone);
  useEffect(() => { const t = setTimeout(() => setQ(text.trim()), 300); return () => clearTimeout(t); }, [text]);
  const found = useQuery({ queryKey: ['search', q], enabled: q.length >= 2, placeholderData: (x) => x, queryFn: () => searchProfiles(q) }), has = (p: Profile, as = '') => `${p.name} ${p.username ?? ''} ${as}`.toLowerCase().includes(q.toLowerCase());
  const mine = (friends.data ?? []).filter((p) => has(p)), others = (book.data ?? []).filter((x) => !friends.data?.some((f) => f.id === x.p.id) && has(x.p, x.as)), rest = q.length >= 2 ? (found.data ?? []).filter((p) => !mine.some((x) => x.id === p.id) && !others.some((x) => x.p.id === p.id)) : [];
  const go = (p: Profile) => void attempt(async () => n.replace('Chat', { id: await openDirect(p.id) }));
  const H = ({ t }: { t: string }) => <View style={{ paddingHorizontal: 12, paddingTop: 4 }}><Head>{t}</Head></View>;
  return <Screen title="Nouvelle conversation" onBack={() => n.goBack()}><View style={{ height: 12 }} /><SearchBar value={text} on={setText} placeholder="Nom ou @identifiant" />
    <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingVertical: 10, paddingBottom: 30 }}>
      {!q && <Card style={{ marginHorizontal: 16, marginBottom: 6 }}><Item icon={UsersRound} label="Nouveau groupe" on={group} /><Line inset={64} /><Item icon={Megaphone} label="Nouveau canal" on={() => n.replace('ChannelNew')} /><Line inset={64} /><Item icon={Send} label="Listes de diffusion" on={() => n.navigate('Lists')} /><Line inset={64} /><Item icon={QrCode} label="Scanner un QR code" on={() => n.navigate('Qr')} />{allowed.data === false && <><Line inset={64} /><Item icon={BookUser} label="Trouver mes contacts sur Vynex" sub="Les numéros servent à la recherche et ne sont pas enregistrés" on={() => void attempt(async () => { if (!(await allowContacts())) toast('Autorisez les contacts dans les réglages du téléphone.'); })} /></>}</Card>}
      {!!mine.length && <><H t="Mes amis" />{mine.map((p) => <PersonRow key={p.id} p={p} sub={p.username ? `@${p.username}` : ''} on={() => go(p)} />)}</>}
      {!!others.length && <><H t="Dans vos contacts" />{others.map((x) => <PersonRow key={x.p.id} p={x.p} sub={x.as && x.as !== x.p.name ? `Noté « ${x.as} » dans vos contacts` : x.p.username ? `@${x.p.username}` : ''} on={() => go(x.p)} />)}</>}
      {!!rest.length && <><H t="Sur Vynex" />{rest.map((p) => <PersonRow key={p.id} p={p} sub={p.username ? `@${p.username}` : ''} on={() => go(p)} />)}</>}
      {!mine.length && !others.length && !rest.length && <Empty q={q.length >= 2 ? found : friends} icon={UserPlus} title={q ? 'Personne trouvé' : 'Aucun contact pour le moment'} text={q ? 'Vérifiez le nom, ou demandez son @identifiant.' : 'Cherchez quelqu\'un avec son @identifiant, ou partagez votre QR code.'} />}
    </ScrollView></Screen>;
}
const fileOf = (m: Msg): LocalFile => ({ uri: '', mime: m.payload.mime ?? 'application/octet-stream', size: m.payload.size ?? 1, name: m.payload.name ?? 'fichier', w: m.payload.w ?? undefined, h: m.payload.h ?? undefined, duration: m.payload.duration ?? undefined, wave: m.payload.wave, thumb: m.thumb ?? undefined });
/** Entre une discussion chiffrée et une autre qui ne l'est pas : le téléphone reprend le fichier et l'envoie comme un nouveau. */
const reopen = async (me: string, to: string, m: Msg) => { const uri = await copyOut(m); useOutbox.getState().add({ me, conv: to, kind: m.kind, body: m.body, payload: { fwd: true }, file: { ...fileOf(m), uri } }); };
async function forwardShut(me: string, to: string, m: Msg) {
  const id = randomUUID(), path = `${to}/${me}/${id}.bin`, n = m.payload.size ?? 1, { error } = await supabase.storage.from('attachments').copy(m.payload.path!, path); if (error) throw error;
  await withKey(me, to, async (kid) => { const [a] = await rpc<{ at?: string; code?: string; err?: string }[]>('send_batch', { p: [{ id, conv: to, path, size: n + 16 * Math.ceil(n / 65536), sealed: await shutMsg(me, to, kid, id, { k: m.kind, b: m.body, p: { ...m.payload, path, fwd: true } }) }] }); if (!a?.at) throw Object.assign(new Error(a?.err ?? ''), { code: a?.code }); if (m.thumb) await rpc('sealed_poster', { m: id, p_thumb: await shut(me, to, kid, id, 't', m.thumb) }).catch(() => {}); });
  void tell('message', id);
}
/** Transférer : le fichier est recopié dans la nouvelle discussion, avec ses propres droits d'accès. */
export function Forward({ navigation: n, route: { params: { ids, from } } }: S<'Forward'>) {
  const { me } = useCalls(), q = useInbox(), people = usePeople(q.data?.flatMap((r) => (r.other_id ? [r.other_id] : [])) ?? []).data, [busy, setBusy] = useState(false);
  const go = async (to: string) => { if (busy) return; setBusy(true); const good = await attempt(async () => {
    await sealLoaded();
    const list = client.getQueriesData<{ pages: Msg[][] }>({ queryKey: ['msgs', from] }).flatMap(([, d]) => d?.pages.flat() ?? []).filter((m) => ids.includes(m.id));
    for (const m of list) {
      if (m.payload.once || m.locked) continue; // une vue unique ne se recopie pas
      if (!m.payload.path) { useOutbox.getState().add({ me, conv: to, kind: m.kind, body: m.body, payload: { ...m.payload, live: undefined, fwd: true } }); continue; }
      // D'une discussion chiffrée à une autre : le fichier reste fermé, seule sa clé est confiée aux nouveaux lecteurs
      if (m.payload.fk && isSealed(to)) { await forwardShut(me, to, m); continue; }
      if (m.payload.fk || isSealed(to)) { await reopen(me, to, m); continue; }
      const id = randomUUID(), path = `${to}/${me}/${id}.${m.payload.path.split('.').pop()}`, { error } = await supabase.storage.from('attachments').copy(m.payload.path, path); if (error) throw error;
      try { await rpc('send_file', { p_id: id, p_conversation: to, p_kind: m.kind, p_path: path, p_mime: m.payload.mime, p_size: m.payload.size, p_name: m.payload.name ?? null, p_body: m.body, p_width: m.payload.w ?? null, p_height: m.payload.h ?? null, p_duration: m.payload.duration ?? null, ...(m.payload.wave && { p_wave: m.payload.wave }) }); } catch (e) { const x = e as { code?: string; message?: string }; if (!turnedOn(x.code, x.message)) throw e; await stateOf(me, [to]); void supabase.storage.from('attachments').remove([path]); await reopen(me, to, m); continue; }
      if (m.thumb) await rpc('add_poster', { m: id, p_thumb: m.thumb }).catch(() => {}); void tell('message', id);
    }
    await reload('inbox', 'msgs');
  }, 'Message transféré'); setBusy(false); if (good) n.goBack(); };
  const chans = useChannels().data?.filter((x) => x.staff && x.conversation_id !== from) ?? [];
  return <Screen title="Transférer à" onBack={() => n.goBack()} scroll>{!!chans.length && <><Head>Publier dans mes canaux</Head><Card>{chans.map((x) => <Item key={x.id} icon={Megaphone} label={x.name} off={busy} on={() => void go(x.conversation_id)} />)}</Card><Head>Discussions</Head></>}<Card>{q.data?.map((r) => <Item key={r.id} label={r.type === 'direct' ? people?.get(r.other_id!)?.name ?? 'Utilisateur' : r.title ?? 'Groupe'} sub={r.type === 'group' ? 'Groupe' : undefined} off={busy} on={() => void go(r.id)} />)}</Card></Screen>;
}
