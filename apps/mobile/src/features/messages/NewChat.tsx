import { Megaphone, QrCode, UserPlus, UsersRound } from 'lucide-react-native';
import { useState } from 'react';
import { View } from 'react-native';
import { randomUUID } from 'expo-crypto';
import { client, reload, rpc } from '../../core/db';
import { attempt, toast } from '../../core/dialog';
import { goTab, type S } from '../../core/nav';
import { tell } from '../../core/push';
import { supabase } from '../../core/supabase';
import { Button, Card, Field, Item, Screen, Txt } from '../../core/ui';
import { useCalls } from '../calls/CallProvider';
import { FriendList } from '../people/Picker';
import { openDirect, titleOf, useInbox, type Msg } from './data';
import { useOutbox } from './outbox';
import { usePeople } from '../../core/db';

export function NewChat({ navigation: n, route }: S<'NewChat'>) {
  const [group, setGroup] = useState(!!route.params?.group), [pick, setPick] = useState<string[]>([]), [name, setName] = useState(''), [busy, setBusy] = useState(false);
  const create = async () => { setBusy(true); if (!(await attempt(async () => { const id = await rpc<string>('create_group', { p_title: name.trim(), p_members: pick }), { count } = await supabase.from('conversation_members').select('*', { count: 'exact', head: true }).eq('conversation_id', id); await reload('inbox'); if ((count ?? 0) - 1 < pick.length) toast('Certaines personnes n\'acceptent pas d\'être ajoutées à un groupe.'); n.replace('Chat', { id }); }))) setBusy(false); };
  if (group) return <Screen title="Nouveau groupe" onBack={() => (route.params?.group ? n.goBack() : setGroup(false))}><View style={{ paddingHorizontal: 18, paddingBottom: 12, gap: 12 }}><Field label="Nom du groupe" value={name} onChangeText={setName} maxLength={80} /><Txt dim style={{ fontSize: 14 }}>{pick.length ? `${pick.length} personne${pick.length > 1 ? 's' : ''} choisie${pick.length > 1 ? 's' : ''}` : 'Choisissez les membres, ou ajoutez-les plus tard.'}</Txt></View><View style={{ flex: 1 }}><FriendList picked={pick} onPick={(p) => setPick((l) => (l.includes(p.id) ? l.filter((x) => x !== p.id) : [...l, p.id]))} /></View><View style={{ padding: 16 }}><Button label="Créer le groupe" busy={busy} disabled={!name.trim()} onPress={() => void create()} /></View></Screen>;
  return <Screen title="Nouvelle conversation" onBack={() => n.goBack()}><FriendList empty={{ label: 'Trouver des amis', on: () => { n.popToTop(); goTab.set('friends'); } }} onPick={(p) => void attempt(async () => n.replace('Chat', { id: await openDirect(p.id) }))} header={<Card style={{ marginHorizontal: 18, marginBottom: 10 }}><Item icon={UsersRound} label="Nouveau groupe" on={() => setGroup(true)} /><Item icon={Megaphone} label="Listes de diffusion" on={() => n.navigate('Lists')} /><Item icon={UserPlus} label="Nouvelle communauté" on={() => n.navigate('CommunityNew')} /><Item icon={QrCode} label="Scanner un QR code" on={() => n.navigate('Qr')} /></Card>} /></Screen>;
}
/** Transférer : le fichier est recopié dans la nouvelle discussion, avec ses propres droits d'accès. */
export function Forward({ navigation: n, route: { params: { ids, from } } }: S<'Forward'>) {
  const { me } = useCalls(), q = useInbox(), people = usePeople(q.data?.flatMap((r) => (r.other_id ? [r.other_id] : [])) ?? []).data, [busy, setBusy] = useState(false);
  const go = async (to: string) => { if (busy) return; setBusy(true); const good = await attempt(async () => {
    const list = client.getQueriesData<{ pages: Msg[][] }>({ queryKey: ['msgs', from] }).flatMap(([, d]) => d?.pages.flat() ?? []).filter((m) => ids.includes(m.id));
    for (const m of list) {
      if (m.payload.once) continue; // une vue unique ne se recopie pas
      if (!m.payload.path) { useOutbox.getState().add({ me, conv: to, kind: m.kind, body: m.body, payload: { ...m.payload, live: undefined, fwd: true } }); continue; }
      const id = randomUUID(), path = `${to}/${me}/${id}.${m.payload.path.split('.').pop()}`, { error } = await supabase.storage.from('attachments').copy(m.payload.path, path); if (error) throw error;
      await rpc('send_file', { p_id: id, p_conversation: to, p_kind: m.kind, p_path: path, p_mime: m.payload.mime, p_size: m.payload.size, p_name: m.payload.name ?? null, p_body: m.body, p_width: m.payload.w ?? null, p_height: m.payload.h ?? null, p_duration: m.payload.duration ?? null, ...(m.payload.wave && { p_wave: m.payload.wave }) }); if (m.thumb) await rpc('add_poster', { m: id, p_thumb: m.thumb }).catch(() => {}); void tell('message', id);
    }
    await reload('inbox', 'msgs');
  }, 'Message transféré'); setBusy(false); if (good) n.goBack(); };
  return <Screen title="Transférer à" onBack={() => n.goBack()} scroll><Card>{q.data?.map((r) => <Item key={r.id} label={r.type === 'direct' ? people?.get(r.other_id!)?.name ?? 'Utilisateur' : r.title ?? 'Groupe'} sub={r.type === 'group' ? 'Groupe' : undefined} off={busy} on={() => void go(r.id)} />)}</Card></Screen>;
}
