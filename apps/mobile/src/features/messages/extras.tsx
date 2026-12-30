import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Linking, Pressable, ScrollView, useWindowDimensions, View } from 'react-native';
import { ok, rpc, usePeople, usePicture } from '../../core/db';
import { attempt } from '../../core/dialog';
import { useNav, type S } from '../../core/nav';
import { Play, Link2 } from '../../core/icones';
import { Pic } from '../../core/pic';
import { dayName, hour } from '../../core/profiles';
import { supabase } from '../../core/supabase';
import { useTheme } from '../../core/theme';
import { Button, Card, Empty, Item, Screen, Segment, Txt } from '../../core/ui';
import { useCalls } from '../calls/CallProvider';
import { preview, useInbox, type Msg } from './data';
import { LINK } from './links';
import { Doc, openView, useClear } from './parts';
import { myId, openAll } from './scelle';

const FIELDS = '*, message_reactions(user_id, emoji), message_receipts(user_id, delivered_at, read_at), poll_votes(user_id, choice)';
const opened = async (l: Msg[]) => (l.some((m) => m.sealed) ? openAll(await myId(), l) : l);

/** Une case de la grille. Dans une discussion chiffrée, la photo est ouverte sur ce téléphone. */
function Thumb({ m, size }: { m: Msg; size: number }) {
  const film = m.kind === 'video', shut = !!m.payload.fk, small = m.thumb ?? m.payload.thumb;
  const plain = usePicture('attachments', m.payload.path, !film && !shut), clear = useClear(m, !film && shut), url = (shut ? clear : plain).data;
  return <Pressable accessibilityRole="imagebutton" accessibilityLabel={film ? 'Lire la vidéo' : 'Agrandir la photo'} onPress={() => openView(m)} style={{ width: size, height: size, backgroundColor: '#172444', alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }}>
    {!!small && <Pic uri={`data:image/jpeg;base64,${small}`} style={{ position: 'absolute', width: size, height: size }} fit="cover" label="" />}
    {!film && !!url && <Pic uri={url} style={{ width: size, height: size }} fit="cover" keep={!m.expires_at} label="" />}
    {film && <View style={{ width: 38, height: 38, borderRadius: 19, backgroundColor: 'rgba(10,22,51,0.7)', alignItems: 'center', justifyContent: 'center' }}><Play size={18} color="#fff" /></View>}
  </Pressable>;
}
type Tab = 'media' | 'docs' | 'links';
/** « Médias, liens et documents » d'une discussion, parmi ses derniers messages. */
export function Shared({ navigation: n, route: { params: { id, since } } }: S<'Shared'>) {
  const c = useTheme(), { width } = useWindowDimensions(), [tab, setTab] = useState<Tab>('media');
  const q = useQuery({ queryKey: ['medias', id, since], refetchOnMount: 'always', queryFn: async () => {
    let r = supabase.from('messages').select(FIELDS).eq('conversation_id', id).is('deleted_at', null).or('kind.in.(image,video,file),sealed.not.is.null,body.ilike.%http%,body.ilike.%www.%').order('created_at', { ascending: false }).limit(300);
    if (since) r = r.gt('created_at', since);
    return opened(ok(await r) as unknown as Msg[]);
  } });
  const l = (q.data ?? []).filter((m) => !m.locked && !m.payload.once);
  const media = l.filter((m) => (m.kind === 'image' || m.kind === 'video') && m.payload.path), docs = l.filter((m) => m.kind === 'file' && m.payload.path);
  const links = l.flatMap((m) => (m.body.match(LINK) ?? []).map((url, i) => ({ key: m.id + i, url, at: m.created_at })));
  const size = Math.floor((width - 4) / 3), shown = tab === 'media' ? media : tab === 'docs' ? docs : links;
  return <Screen title="Médias, liens et documents" onBack={() => n.goBack()} pad={false}>
    <Segment<Tab> options={[['media', 'Médias'], ['docs', 'Documents'], ['links', 'Liens']]} value={tab} on={setTab} />
    <ScrollView contentContainerStyle={{ paddingVertical: 12, gap: 2 }}>
      {!shown.length ? <Empty q={q.data ? undefined : q} title="Rien à afficher pour le moment" />
        : tab === 'media' ? <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 2 }}>{media.map((m) => <Thumb key={m.id} m={m} size={size} />)}</View>
        : tab === 'docs' ? docs.map((m) => <View key={m.id} style={{ paddingHorizontal: 16, paddingVertical: 8, gap: 2 }}><Doc m={m} fg={c.text} /><Txt dim style={{ fontSize: 12 }}>{`${dayName(m.created_at)}, ${hour(m.created_at)}`}</Txt></View>)
        : links.map((x) => <Item key={x.key} icon={Link2} label={x.url} sub={`${dayName(x.at)}, ${hour(x.at)}`} on={() => void Linking.openURL(x.url.startsWith('http') ? x.url : `https://${x.url}`)} />)}
    </ScrollView>
  </Screen>;
}
/** Mes messages importants. */
export const starsQ = { queryKey: ['stars'], queryFn: async () => (ok(await supabase.from('starred_messages').select('message_id')) as { message_id: string }[]).map((x) => x.message_id) };
export const useStars = () => useQuery({ ...starsQ, staleTime: 60_000 }).data;
export function Starred({ navigation: n }: S<'Starred'>) {
  const c = useTheme(), nav = useNav(), { me } = useCalls(), inbox = useInbox().data;
  const q = useQuery({ queryKey: ['starred'], refetchOnMount: 'always', queryFn: async () => {
    const rows = ok(await supabase.from('starred_messages').select(`created_at, messages(${FIELDS})`).order('created_at', { ascending: false }).limit(200)) as unknown as { messages: Msg | null }[];
    return opened(rows.flatMap((r) => (r.messages && !r.messages.deleted_at ? [r.messages] : [])));
  } });
  const people = usePeople([...new Set((q.data ?? []).flatMap((m) => (m.sender_id ? [m.sender_id] : [])))].sort()).data;
  const remove = (m: Msg) => void attempt(async () => { await rpc('star_message', { m: m.id, starred: false }); await q.refetch(); });
  return <Screen title="Messages importants" onBack={() => n.goBack()} scroll>
    {!q.data?.length ? <Empty q={q.data ? undefined : q} title="Aucun message important" text="Appuyez longtemps sur un message, puis « Marquer comme important »." />
      : q.data.map((m) => {
        const row = inbox?.find((r) => r.id === m.conversation_id), who = m.sender_id === me ? 'Vous' : people?.get(m.sender_id ?? '')?.name ?? 'Utilisateur';
        return <Card key={m.id} style={{ marginBottom: 10, padding: 12, gap: 6 }}>
          <Txt bold style={{ fontSize: 14, color: c.main }}>{row?.title ? `${who} · ${row.title}` : who}</Txt>
          <Txt n={6}>{m.locked ? preview(m.kind, null) : m.kind === 'text' ? m.body : preview(m.kind, m.body)}</Txt>
          <Txt dim style={{ fontSize: 12 }}>{`${dayName(m.created_at)}, ${hour(m.created_at)}`}</Txt>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}><Button label="Ouvrir la discussion" kind="link" onPress={() => nav.navigate('Chat', { id: m.conversation_id })} /><Button label="Retirer" kind="link" onPress={() => remove(m)} /></View>
        </Card>;
      })}
  </Screen>;
}
