import { useQuery } from '@tanstack/react-query';
import { Image as Img, Megaphone, Send } from 'lucide-react-native';
import { useState } from 'react';
import { View } from 'react-native';
import { client, ok, reload, usePeople } from '../../core/db';
import { attempt, confirm, toast } from '../../core/dialog';
import type { S } from '../../core/nav';
import { supabase } from '../../core/supabase';
import { useTheme } from '../../core/theme';
import { Button, Card, Empty, Field, Item, Screen, Txt } from '../../core/ui';
import { useCalls } from '../calls/CallProvider';
import { FriendList } from '../people/Picker';
import { openDirect } from './data';
import { pickMedia } from './media';
import { useOutbox, type LocalFile } from './outbox';

type List = { id: string; name: string; members: string[] };
const useLists = () => useQuery({ queryKey: ['lists'], queryFn: async () => ok(await supabase.from('broadcast_lists').select('id, name, members').order('created_at')) as List[] });
const count = (n: number) => `${n} destinataire${n > 1 ? 's' : ''}`;

export function Lists({ navigation: n }: S<'Lists'>) {
  const q = useLists(), [make, setMake] = useState(false), [pick, setPick] = useState<string[]>([]), [name, setName] = useState(''), [busy, setBusy] = useState(false);
  const create = async () => { setBusy(true); if (await attempt(async () => { const { error } = await supabase.from('broadcast_lists').insert({ name: name.trim(), members: pick }); if (error) throw error; await client.invalidateQueries({ queryKey: ['lists'] }); }, 'Liste créée')) { setMake(false); setPick([]); setName(''); } setBusy(false); };
  if (make) return <Screen title="Nouvelle liste" onBack={() => setMake(false)}><View style={{ paddingHorizontal: 18, paddingVertical: 12, gap: 10 }}><Field label="Nom de la liste" value={name} onChangeText={setName} maxLength={60} /><Txt dim style={{ fontSize: 14 }}>{pick.length ? count(pick.length) : 'Choisissez les destinataires, 50 au maximum.'}</Txt></View><View style={{ flex: 1 }}><FriendList picked={pick} onPick={(p) => setPick((l) => (l.includes(p.id) ? l.filter((x) => x !== p.id) : l.length < 50 ? [...l, p.id] : l))} /></View><View style={{ padding: 16 }}><Button label="Créer la liste" busy={busy} disabled={!name.trim() || !pick.length} onPress={() => void create()} /></View></Screen>;
  return <Screen title="Listes de diffusion" onBack={() => n.goBack()} scroll>
    <Txt dim style={{ fontSize: 14 }}>Un même message envoyé à plusieurs personnes. Chacune le reçoit dans sa discussion avec vous, sans voir les autres.</Txt>
    {q.data?.length ? <Card>{q.data.map((l) => <Item key={l.id} icon={Megaphone} label={l.name} sub={count(l.members.length)} on={() => n.navigate('BroadcastList', { id: l.id })} />)}</Card> : <Empty q={q} title="Aucune liste" />}
    <Button label="Nouvelle liste" onPress={() => setMake(true)} />
  </Screen>;
}
export function BroadcastList({ navigation: n, route: { params: { id } } }: S<'BroadcastList'>) {
  const c = useTheme(), { me } = useCalls(), list = useLists().data?.find((x) => x.id === id), people = usePeople(list?.members ?? []).data, [text, setText] = useState(''), [busy, setBusy] = useState(false);
  const send = async (kind: 'text' | 'image' | 'video', body: string, file?: LocalFile) => {
    let sent = 0;
    for (const to of list!.members) try { const conv = await openDirect(to); useOutbox.getState().add({ me, conv, kind, body, file }); sent++; } catch { /* cette personne n'accepte plus vos messages */ }
    await reload('inbox');
    toast(sent === list!.members.length ? `Envoi à ${count(sent)}` : `Envoi à ${sent} sur ${list!.members.length}. Les autres n'acceptent pas vos messages ou sont injoignables.`);
    return sent > 0;
  };
  const go = async (media: boolean) => {
    setBusy(true);
    await attempt(async () => {
      if (!media) { if (await send('text', text.trim())) setText(''); return; }
      const [x] = await pickMedia(['images', 'videos'], false); if (x && (await send(x.kind, text.trim(), x.file))) setText('');
    });
    setBusy(false);
  };
  const remove = () => confirm('Supprimer cette liste ?', 'Les messages déjà envoyés restent dans vos discussions.', 'Supprimer', () => attempt(async () => { const { error } = await supabase.from('broadcast_lists').delete().eq('id', id); if (error) throw error; await client.invalidateQueries({ queryKey: ['lists'] }); n.goBack(); }));
  if (!list) return <Screen title="Liste de diffusion" onBack={() => n.goBack()}><View /></Screen>;
  return <Screen title={list.name} sub={count(list.members.length)} onBack={() => n.goBack()} scroll>
    <Txt dim style={{ fontSize: 14 }}>{list.members.map((m) => people?.get(m)?.name).filter(Boolean).join(', ')}</Txt>
    <Field label="Message" value={text} onChangeText={setText} multiline maxLength={4000} />
    <Button label="Envoyer à toute la liste" icon={<Send size={20} color={c.onMain} />} busy={busy} disabled={!text.trim()} onPress={() => void go(false)} />
    <Button label="Envoyer une photo ou une vidéo" icon={<Img size={20} color={c.text} />} kind="soft" busy={busy} onPress={() => void go(true)} />
    <Button label="Supprimer la liste" kind="link" onPress={remove} />
  </Screen>;
}
