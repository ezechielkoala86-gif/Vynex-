import { Archive, BellOff, Check, CheckCheck, Heart, Pin, SquarePen, Bell } from 'lucide-react-native';
import { useMemo, useState } from 'react';
import { FlatList, Pressable, ScrollView, View } from 'react-native';
import { usePeople } from '../../core/db';
import { attempt, confirm, sheet } from '../../core/dialog';
import { useNav } from '../../core/nav';
import { dayName, hour, isOnline } from '../../core/profiles';
import { supabase } from '../../core/supabase';
import { useTheme } from '../../core/theme';
import { Chips, Empty, Ico, Logo, SearchBar, Txt } from '../../core/ui';
import { useCalls } from '../calls/CallProvider';
import { Avatar } from '../calls/ui';
import { block, report } from '../people/actions';
import { Ring, useStories } from '../stories/data';
import { GroupAvatar } from './Chat';
import { isMuted, preview, setState, useInbox, type Row } from './data';
import { useOutbox } from './outbox';
import { useNotices } from './Notices';

type F = 'all' | 'new' | 'group' | 'fav' | 'com' | 'arch';
export function Inbox({ onCommunities }: { onCommunities: () => React.ReactElement }) {
  const c = useTheme(), n = useNav(), { me } = useCalls(), q = useInbox(), [f, setF] = useState<F>('all'), [t, setT] = useState(''), people = usePeople(q.data?.flatMap((r) => [r.other_id ?? '', r.type === 'group' ? r.last_sender ?? '' : '']) ?? []).data, stories = useStories(), notices = useNotices(), out = useOutbox((s) => s.list);
  const name = (r: Row) => (r.type === 'direct' ? people?.get(r.other_id!)?.name || 'Utilisateur' : r.title || 'Groupe'), rows = q.data ?? [], news = rows.filter((r) => r.unread && !r.archived_at).length, arch = rows.some((r) => r.archived_at);
  const shown = useMemo(() => rows.filter((r) => (f === 'arch' ? r.archived_at : !r.archived_at || (f === 'all' && !!t)) && (f !== 'new' || r.unread) && (f !== 'group' || r.type === 'group') && (f !== 'fav' || r.favorite) && (!t || name(r).toLowerCase().includes(t.trim().toLowerCase()) || (r.last_body ?? '').toLowerCase().includes(t.trim().toLowerCase()))), [rows, f, t, people]);
  const menu = (r: Row) => { const set = (p: object, done: string) => attempt(() => setState(me, r.id, p), done), now = new Date().toISOString(), x = r.other_id ? people?.get(r.other_id) : undefined; sheet({ title: name(r), actions: [
    { label: r.pinned_at ? 'Ne plus épingler' : 'Épingler en haut', on: () => set({ pinned_at: r.pinned_at ? null : now }, r.pinned_at ? 'Retirée du haut' : 'Épinglée') }, { label: r.favorite ? 'Retirer des favoris' : 'Ajouter aux favoris', on: () => set({ favorite: !r.favorite }, 'Enregistré') },
    { label: isMuted(r) ? 'Réactiver les alertes' : 'Mettre en sourdine', on: () => sheet({ title: 'Sourdine', actions: isMuted(r) ? [{ label: 'Réactiver', main: true, on: () => set({ muted_until: null }, 'Alertes réactivées') }] : ([[8, '8 heures'], [168, '1 semaine'], [8e5, 'Toujours']] as [number, string][]).map(([h, l]) => ({ label: l, on: () => set({ muted_until: new Date(Date.now() + h * 36e5).toISOString() }, 'En sourdine') })) }) },
    r.unread ? { label: 'Marquer comme lu', on: () => attempt(async () => { const { error } = await supabase.rpc('mark_read', { c: r.id }); if (error) throw error; await q.refetch(); }) } : { label: 'Marquer comme non lu', on: () => set({ marked_unread: true }, 'Marquée non lue') },
    { label: r.archived_at ? 'Désarchiver' : 'Archiver', on: () => set({ archived_at: r.archived_at ? null : now }, r.archived_at ? 'Remise dans les messages' : 'Archivée') },
    ...(x ? [{ label: 'Signaler', on: () => report('user', x.id) }, { label: 'Bloquer', danger: true, on: () => block(me, x.id, x.name) }] : []),
    { label: 'Supprimer de ma liste', danger: true, on: () => confirm('Supprimer cette discussion ?', 'Elle est vidée chez toi seulement. Elle reviendra si un nouveau message arrive.', 'Supprimer', () => set({ cleared_at: now, pinned_at: null }, 'Supprimée')) }] }); };
  const top = (
    <View style={{ gap: 6 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 11, paddingHorizontal: 18, paddingTop: 12, paddingBottom: 8 }}><Logo size={40} /><Txt bold style={{ fontSize: 27, lineHeight: 34, flex: 1 }}>Vynex</Txt><View><Ico icon={Bell} label="Notifications" on={() => n.navigate('Notices')} color={c.text} />{!!notices.data?.some((x) => !x.read_at) && <View style={{ position: 'absolute', right: 9, top: 9, width: 11, height: 11, borderRadius: 6, backgroundColor: c.danger }} />}</View><Ico icon={SquarePen} label="Nouvelle discussion" on={() => n.navigate('NewChat')} color={c.text} /></View>
      <SearchBar value={t} on={setT} placeholder="Rechercher une conversation" />
      {!!stories.others.length && !t && <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 14, paddingHorizontal: 18, paddingTop: 10 }}>{stories.others.map((s) => <Pressable key={s.user} accessibilityRole="button" accessibilityLabel={`Story de ${s.p?.name}`} onPress={() => n.navigate('StoryView', { user: s.user })} style={{ width: 70, alignItems: 'center', gap: 5 }}><Ring on={!s.seen}><Avatar p={s.p} size={56} /></Ring><Txt n={1} style={{ fontSize: 13 }}>{s.p?.name?.split(' ')[0] ?? ''}</Txt></Pressable>)}</ScrollView>}
      <Txt bold style={{ fontSize: 24, lineHeight: 30, paddingHorizontal: 18, marginTop: 10 }}>Messages</Txt>
      <Chips value={f} on={setF} options={[['all', 'Tous'], ['new', news ? `Non lus (${news})` : 'Non lus'], ['group', 'Groupes'], ['fav', 'Favoris'], ['com', 'Communautés'], ...(arch ? [['arch', 'Archivées'] as [F, string]] : [])]} />
    </View>
  );
  if (f === 'com') return <ScrollView keyboardShouldPersistTaps="handled">{top}{onCommunities()}</ScrollView>;
  return (
    <FlatList data={shown} keyExtractor={(r) => r.id} ListHeaderComponent={top} keyboardShouldPersistTaps="handled" refreshing={q.isRefetching && !q.isPending} onRefresh={() => void q.refetch()} contentContainerStyle={{ paddingBottom: 20 }}
      ListEmptyComponent={<Empty q={q} title={t ? 'Aucun résultat' : { all: 'Aucune discussion', new: 'Tout est lu', group: 'Aucun groupe', fav: 'Aucun favori', com: '', arch: 'Aucune archive' }[f]} text={t ? undefined : { all: 'Ajoute un ami, puis écris-lui.', new: 'Tu es à jour.', group: 'Crée un groupe avec tes amis.', fav: 'Appuie longuement sur une discussion pour l\'ajouter.', com: '', arch: '' }[f]} action={t || (f !== 'all' && f !== 'group') ? undefined : f === 'group' ? { label: 'Créer un groupe', on: () => n.navigate('NewChat', { group: true }) } : { label: 'Nouvelle discussion', on: () => n.navigate('NewChat') }} />}
      renderItem={({ item: r }) => { const p = r.other_id ? people?.get(r.other_id) : undefined, wait = out.find((o) => o.conv === r.id && o.me === me), S = r.last_state === 'sent' ? Check : CheckCheck, at = r.last_message_at; return (
        <Pressable accessibilityRole="button" accessibilityLabel={`${name(r)}${r.unread ? `, ${r.unread} non lus` : ''}`} onPress={() => n.navigate('Chat', { id: r.id })} onLongPress={() => menu(r)} style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 13, paddingHorizontal: 18, paddingVertical: 11, backgroundColor: pressed ? c.bg2 : 'transparent' })}>
          {r.type === 'direct' ? <Avatar p={p} size={56} online={isOnline(p)} /> : <GroupAvatar id={r.id} name={name(r)} path={r.avatar_path} size={56} />}
          <View style={{ flex: 1, gap: 2 }}><View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}><Txt bold n={1} style={{ flexShrink: 1, fontSize: 17 }}>{name(r)}</Txt>{!!r.pinned_at && <Pin size={14} color={c.dim} />}{r.favorite && <Heart size={14} color={c.dim} />}{isMuted(r) && <BellOff size={14} color={c.dim} />}{!!r.archived_at && <Archive size={14} color={c.dim} />}</View>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>{r.last_state && !wait && !r.last_deleted && <S size={16} color={r.last_state === 'read' ? c.main : c.dim} />}<Txt n={1} bold={!!r.unread} dim={!r.unread} style={{ flex: 1, fontSize: 15 }}>{wait ? `En attente : ${preview(wait.kind, wait.body)}` : (r.type === 'group' && r.last_kind && r.last_sender ? `${r.last_sender === me ? 'Toi' : people?.get(r.last_sender)?.name?.split(' ')[0] ?? ''} : ` : '') + preview(r.last_kind, r.last_body, r.last_deleted)}</Txt></View></View>
          <View style={{ alignItems: 'flex-end', gap: 6 }}><Txt style={{ fontSize: 13, color: r.unread ? c.main : c.dim }}>{dayName(at) === "Aujourd'hui" ? hour(at) : dayName(at).split(' ').slice(0, 2).join(' ')}</Txt>{!!r.unread && <View style={{ minWidth: 24, height: 24, borderRadius: 12, paddingHorizontal: 7, backgroundColor: isMuted(r) ? c.dim : c.main, alignItems: 'center', justifyContent: 'center' }}><Txt bold style={{ fontSize: 13, lineHeight: 17, color: c.onMain }}>{r.unread > 99 ? '99+' : String(r.unread)}</Txt></View>}</View>
        </Pressable>); }} />
  );
}
