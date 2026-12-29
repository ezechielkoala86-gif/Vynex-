import { BellOff, Lock, Megaphone, Pin, Plus, Search } from '../../core/icones';
import { memo, useEffect, useMemo, useState } from 'react';
import { FlatList, Pressable, View } from 'react-native';
import { reload, rpc } from '../../core/db';
import { attempt, sheet } from '../../core/dialog';
import { nav, useNav } from '../../core/nav';
import { tabSeen, useSeenQuery } from '../../core/seen';
import { DIM, useTheme } from '../../core/theme';
import { Brand, Chips, Count, Empty, Fab, Ico, Line, SearchBar, Segment, Txt } from '../../core/ui';
import { JoinForm } from '../communities/Communities';
import { CATS, type Cat } from '../communities/data';
import { GroupAvatar } from '../messages/Chat';
import { isMuted, preview, setState, warmChats } from '../messages/data';
import { when } from '../messages/Inbox';
import { useCalls } from '../calls/CallProvider';
import { StoryRow } from '../stories/Stories';
import { channelsQ, subs, useFoundChannels, type Chan, type FoundChan } from './data';
import { leave, shareChannel } from './Channel';

const Sep = () => <Line inset={81} />;
export const follow = (x: { id: string; conversation_id?: string }, open = true) => attempt(async () => { await rpc('join_public', { c: x.id }); await reload('channels', 'channels-explore', 'channel'); if (open && x.conversation_id) nav.navigate('Chat', { id: x.conversation_id }); }, 'Abonnement ajouté');
/** Canal public, avec son bouton d'abonnement. */
export function FoundRow({ x }: { x: FoundChan }) {
  const c = useTheme(), n = useNav(), { me } = useCalls(), [busy, setBusy] = useState(false);
  return <Pressable accessibilityRole="button" accessibilityLabel={x.name} onPress={() => n.navigate('Channel', { id: x.id })} style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 13, paddingHorizontal: 16, paddingVertical: 10, opacity: pressed ? 0.65 : 1 })}>
    <GroupAvatar id={x.id} name={x.name} path={x.avatar_path} size={DIM.avatar} /><View style={{ flex: 1 }}><Txt bold n={1}>{x.name}</Txt><Txt dim n={1} style={{ fontSize: 14 }}>{subs(x.members)}</Txt></View>
    {x.joined ? <Txt dim style={{ fontSize: 14 }}>{x.owner_id === me ? 'Propriétaire' : 'Abonné'}</Txt> : <Pressable accessibilityRole="button" accessibilityLabel={`S'abonner à ${x.name}`} disabled={busy} hitSlop={6} onPress={async () => { setBusy(true); await follow(x, false); setBusy(false); }} style={({ pressed }) => ({ minHeight: 38, justifyContent: 'center', borderRadius: 19, backgroundColor: c.fill, paddingHorizontal: 15, opacity: busy || pressed ? 0.5 : 1 })}><Txt bold style={{ fontSize: 14, color: c.onMain }}>S'abonner</Txt></Pressable>}
  </Pressable>;
}
const MyRow = memo(function MyRow({ x }: { x: Chan }) {
  const c = useTheme(), n = useNav(), { me } = useCalls(), now = new Date().toISOString();
  const set = (p: object, done: string) => attempt(async () => { await setState(me, x.conversation_id, p); await reload('channels'); }, done);
  const menu = () => sheet({ title: x.name, actions: [{ label: 'Infos du canal', on: () => n.navigate('Channel', { id: x.id }) }, { label: x.pinned_at ? 'Ne plus épingler' : 'Épingler en haut', on: () => set({ pinned_at: x.pinned_at ? null : now }, x.pinned_at ? 'Retiré du haut' : 'Épinglé') }, { label: isMuted(x) ? 'Réactiver les alertes' : 'Couper les alertes', on: () => set({ muted_until: isMuted(x) ? null : '2099-01-01' }, isMuted(x) ? 'Alertes réactivées' : 'Alertes coupées') }, { label: 'Partager', on: () => shareChannel(x) }, ...(x.owner_id === me ? [] : [{ label: 'Se désabonner', danger: true, on: () => leave(x) }])] });
  return <Pressable accessibilityRole="button" accessibilityLabel={`${x.name}${x.unread ? `, ${x.unread} non lus` : ''}`} onPress={() => n.navigate('Chat', { id: x.conversation_id })} onLongPress={menu} style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 13, paddingHorizontal: 16, paddingVertical: 10, backgroundColor: pressed ? c.bg2 : 'transparent' })}>
    <GroupAvatar id={x.id} name={x.name} path={x.avatar_path} size={DIM.avatar} />
    <View style={{ flex: 1, gap: 2 }}><View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}><Txt bold n={1} style={{ flexShrink: 1, fontSize: 17 }}>{x.name}</Txt>{!x.is_public && <Lock size={13} color={c.dim} />}{!!x.pinned_at && <Pin size={14} color={c.dim} />}{isMuted(x) && <BellOff size={14} color={c.dim} />}</View><Txt n={1} bold={!!x.unread} dim={!x.unread} style={{ fontSize: 15 }}>{x.last_kind ? preview(x.last_kind, x.last_body, x.last_deleted) : x.staff ? 'Publiez votre premier message' : 'Aucune publication pour le moment'}</Txt></View>
    <View style={{ alignItems: 'flex-end', gap: 5 }}><Txt style={{ fontSize: 13, color: x.unread ? c.main : c.dim }}>{x.last_kind ? when(x.last_at) : ''}</Txt><Count n={x.unread} dim={isMuted(x)} /></View>
  </Pressable>;
});
const drawMine = ({ item }: { item: Chan }) => <MyRow x={item} />, drawFound = ({ item }: { item: FoundChan }) => <FoundRow x={item} />;
type V = 'mine' | 'find';
/** Onglet Canaux : les stories de mes contacts, mes abonnements, puis les canaux publics à découvrir. */
export function Channels() {
  const n = useNav(), { me } = useCalls(), [v, setV] = useState<V>('mine'), [text, setText] = useState(''), [q, setQ] = useState(''), [cat, setCat] = useState<Cat | ''>(''), mine = useSeenQuery(channelsQ(), tabSeen('channels')), found = useFoundChannels(q, cat);
  useEffect(() => { const t = setTimeout(() => setQ(text.trim()), 300); return () => clearTimeout(t); }, [text]);
  // Les publications sont prêtes avant qu'on ouvre le canal
  useEffect(() => { if (!mine.data?.length) return; const t = setTimeout(() => void warmChats(me, mine.data!.slice(0, 12).map((x) => ({ id: x.conversation_id, type: 'channel', cleared_at: null, last_id: x.last_id }) as never)), 900); return () => clearTimeout(t); }, [mine.data?.map((x) => x.last_id ?? x.id).join()]);
  const plus = () => sheet({ title: 'Canaux', text: 'Dans un canal, vous publiez et vos abonnés lisent et réagissent.', actions: [{ label: 'Créer un canal', main: true, on: () => n.navigate('ChannelNew') }, { label: 'Rejoindre avec un code', on: () => sheet({ title: 'Rejoindre avec un code', body: (close) => <JoinForm close={close} /> }) }] });
  const head = useMemo(() => <View style={{ paddingBottom: 4 }}><Brand title="Canaux"><Ico icon={Search} label="Rechercher partout" on={() => n.navigate('Search')} /></Brand><StoryRow /><Segment value={v} on={setV} options={[['mine', 'Abonnements'], ['find', 'Découvrir']]} />{v === 'find' && <><View style={{ height: 12 }} /><SearchBar value={text} on={setText} placeholder="Rechercher un canal" /><View style={{ height: 4 }} /><Chips value={cat} on={setCat} options={[['', 'Tous'], ...CATS]} /></>}<View style={{ height: 6 }} /></View>, [v, text, cat, n]);
  return <View style={{ flex: 1 }}>
    {v === 'mine' ? <FlatList key="mine" data={mine.data ?? []} keyExtractor={(x) => x.id} ListHeaderComponent={head} ItemSeparatorComponent={Sep} refreshing={false} onRefresh={() => void reload('channels', 'stories')} contentContainerStyle={{ paddingBottom: 88 }} renderItem={drawMine} ListEmptyComponent={<Empty q={mine} icon={Megaphone} title="Aucun abonnement" text="Suivez des canaux publics, ou créez le vôtre." action={{ label: 'Découvrir des canaux', on: () => setV('find') }} />} />
      : <FlatList key="find" data={found.data ?? []} keyExtractor={(x) => x.id} ListHeaderComponent={head} ItemSeparatorComponent={Sep} keyboardShouldPersistTaps="handled" refreshing={false} onRefresh={() => void reload('channels-explore')} contentContainerStyle={{ paddingBottom: 88 }} renderItem={drawFound} ListEmptyComponent={<Empty q={found} icon={Megaphone} title={q || cat ? 'Aucun résultat' : 'Aucun canal public pour le moment'} text={q || cat ? 'Essayez un autre mot ou une autre catégorie.' : 'Créez le premier, tout le monde pourra le suivre.'} action={q || cat ? undefined : { label: 'Créer un canal', on: () => n.navigate('ChannelNew') }} />} />}
    <Fab icon={Plus} label="Créer ou rejoindre un canal" on={plus} />
  </View>;
}
