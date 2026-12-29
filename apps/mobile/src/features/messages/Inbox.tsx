import { Archive, BellOff, Check, CheckCheck, Contact, Heart, MessageCircle, Bell, Pin, Plus, Search, UsersRound } from 'lucide-react-native';
import { useEffect, useMemo, useState } from 'react';
import { FlatList, Pressable, View } from 'react-native';
import { usePeople, usePulse } from '../../core/db';
import { NetLine } from '../../core/NetLine';
import { attempt, confirm, sheet } from '../../core/dialog';
import { useNav } from '../../core/nav';
import { dayName, hour, isOnline } from '../../core/profiles';
import { supabase } from '../../core/supabase';
import { DIM, useTheme } from '../../core/theme';
import { Brand, Chips, Count, Empty, Fab, Ico, IcoCount, Item, Line, SearchBar, Txt } from '../../core/ui';
import { useCalls } from '../calls/CallProvider';
import { Avatar, PlusMark } from '../calls/ui';
import { useRequests } from '../people/Contacts';
import { Zoom } from '../people/PhotoView';
import { block, report } from '../people/actions';
import { GroupAvatar } from './Chat';
import { isMuted, lastLine, preview, setState, useInbox, warmChats, type Row } from './data';
import { useNotices } from './Notices';
import { useOutbox } from './outbox';

const Sep = () => <Line inset={81} />;
/** Date courte d'une liste : l'heure aujourd'hui, le jour sinon. */
export const when = (at: string) => (dayName(at) === "Aujourd'hui" ? hour(at) : dayName(at).split(' ').slice(0, 2).join(' '));
/** Onglet Messages : toutes les discussions, privées et de groupe. */
export function Inbox() {
  const n = useNav(), asks = useRequests().data?.received.length ?? 0, news = useNotices().data?.filter((x) => !x.read_at && x.kind !== 'missed_call').length ?? 0;
  return <View style={{ flex: 1 }}><ChatList top={<><Brand><Ico icon={Search} label="Rechercher partout" on={() => n.navigate('Search')} /><IcoCount icon={Bell} label="Notifications" n={news} on={() => n.navigate('Notices')} /><IcoCount icon={Contact} label="Contacts" n={asks} on={() => n.navigate('Contacts', asks ? { tab: 'asks' } : undefined)} /></Brand><NetLine /></>} /><Fab icon={Plus} label="Nouvelle conversation" on={() => n.navigate('NewChat')} /></View>;
}
type F = 'all' | 'new' | 'fav' | 'arch';
/** Liste de discussions, partagée par les onglets Messages et Groupes. */
export function ChatList({ top, group }: { top: React.ReactElement; group?: boolean }) {
  usePulse();
  const c = useTheme(), n = useNav(), { me } = useCalls(), q = useInbox(), [pull, setPull] = useState(false), [f, setF] = useState<F>('all'), [t, setT] = useState(''), people = usePeople(q.data?.flatMap((r) => [r.other_id ?? '', r.type === 'group' ? r.last_sender ?? '' : '']) ?? []).data, out = useOutbox((s) => s.list);
  useEffect(() => { if (group || !q.data?.length) return; const t = setTimeout(() => void warmChats(me, q.data!), 500); return () => clearTimeout(t); }, [q.data?.slice(0, 30).map((r) => r.last_id ?? r.id).join()]);
  const name = (r: Row) => (r.type === 'direct' ? people?.get(r.other_id!)?.name || 'Utilisateur' : r.title || 'Groupe'), rows = useMemo(() => (q.data ?? []).filter((r) => !group || r.type === 'group'), [q.data, group]), arch = rows.some((r) => r.archived_at), fav = rows.some((r) => r.favorite && !r.archived_at), fresh = rows.filter((r) => r.unread && !r.archived_at).length;
  const shown = useMemo(() => rows.filter((r) => (f === 'arch' ? r.archived_at : !r.archived_at || (f === 'all' && !!t)) && (f !== 'new' || r.unread) && (f !== 'fav' || r.favorite) && (!t || name(r).toLowerCase().includes(t.trim().toLowerCase()) || (r.last_body ?? '').toLowerCase().includes(t.trim().toLowerCase()))), [rows, f, t, people]);
  const menu = (r: Row) => { const set = (p: object, done: string) => attempt(() => setState(me, r.id, p), done), now = new Date().toISOString(), x = r.other_id ? people?.get(r.other_id) : undefined; sheet({ title: name(r), actions: [
    { label: r.pinned_at ? 'Ne plus épingler' : 'Épingler en haut', on: () => set({ pinned_at: r.pinned_at ? null : now }, r.pinned_at ? 'Retirée du haut' : 'Épinglée') }, { label: r.favorite ? 'Retirer des favoris' : 'Ajouter aux favoris', on: () => set({ favorite: !r.favorite }, 'Enregistré') },
    { label: isMuted(r) ? 'Réactiver les alertes' : 'Mettre en sourdine', on: () => sheet({ title: 'Sourdine', actions: isMuted(r) ? [{ label: 'Réactiver', main: true, on: () => set({ muted_until: null }, 'Alertes réactivées') }] : ([[8, '8 heures'], [168, '1 semaine'], [8e5, 'Toujours']] as [number, string][]).map(([h, l]) => ({ label: l, on: () => set({ muted_until: new Date(Date.now() + h * 36e5).toISOString() }, 'En sourdine') })) }) },
    r.unread ? { label: 'Marquer comme lu', on: () => attempt(async () => { const { error } = await supabase.rpc('mark_read', { c: r.id }); if (error) throw error; await q.refetch(); }) } : { label: 'Marquer comme non lu', on: () => set({ marked_unread: true }, 'Marquée non lue') },
    { label: r.archived_at ? 'Désarchiver' : 'Archiver', on: () => set({ archived_at: r.archived_at ? null : now }, r.archived_at ? 'Remise dans les messages' : 'Archivée') },
    ...(x ? [{ label: 'Signaler', on: () => report('user', x.id) }, { label: 'Bloquer', danger: true, on: () => block(me, x.id, x.name) }] : []),
    { label: 'Supprimer de ma liste', danger: true, on: () => confirm('Supprimer cette discussion ?', 'Elle est vidée chez vous seulement. Elle reviendra si un nouveau message arrive.', 'Supprimer', () => set({ cleared_at: now, pinned_at: null }, 'Supprimée')) }] }); };
  // Un filtre vide ne reste pas affiché
  useEffect(() => { if ((f === 'fav' && !fav) || (f === 'arch' && !arch)) setF('all'); }, [f, fav, arch]);
  const head = (
    <View style={{ paddingBottom: 4 }}>
      {top}
      <SearchBar value={t} on={setT} placeholder={group ? 'Rechercher un groupe' : 'Rechercher une discussion'} />
      <View style={{ height: 4 }} />
      <Chips value={f} on={setF} options={[['all', 'Tous'], ['new', fresh ? `Non lus (${fresh})` : 'Non lus'], ...(fav ? [['fav', 'Favoris'] as [F, string]] : []), ...(arch ? [['arch', 'Archivées'] as [F, string]] : [])]} />
    </View>
  );
  return (
    <FlatList windowSize={9} initialNumToRender={12} data={shown} keyExtractor={(r) => r.id} ListHeaderComponent={head} ListFooterComponent={t.trim().length > 1 ? <Item icon={Search} label={`Chercher « ${t.trim()} » partout`} sub="Personnes, canaux et messages" on={() => n.navigate('Search')} /> : undefined} ItemSeparatorComponent={Sep} keyboardShouldPersistTaps="handled" refreshing={pull} onRefresh={() => { setPull(true); void q.refetch().finally(() => setPull(false)); }} contentContainerStyle={{ paddingBottom: 88 }}
      ListEmptyComponent={<Empty q={q} icon={t ? Search : f === 'arch' ? Archive : f === 'fav' ? Heart : group ? UsersRound : MessageCircle} title={t ? 'Aucun résultat' : { all: group ? 'Aucun groupe' : 'Aucune conversation', new: 'Tout est lu', fav: 'Aucun favori', arch: 'Aucune archive' }[f]} text={t ? undefined : { all: group ? 'Créez un groupe pour votre famille, vos amis ou votre équipe.' : 'Retrouvez vos contacts, puis écrivez-leur.', new: 'Vous êtes à jour.', fav: '', arch: '' }[f]} action={t || f !== 'all' ? undefined : group ? { label: 'Créer un groupe', on: () => n.navigate('NewChat', { group: true }) } : { label: 'Nouvelle conversation', on: () => n.navigate('NewChat') }} />}
      renderItem={({ item: r }) => { const p = r.other_id ? people?.get(r.other_id) : undefined, wait = out.find((o) => o.conv === r.id && o.me === me), S = r.last_state === 'sent' ? Check : CheckCheck, at = r.last_message_at; return (
        <Pressable accessibilityRole="button" accessibilityLabel={`${name(r)}${r.unread ? `, ${r.unread} non lus` : ''}`} onPress={() => n.navigate('Chat', { id: r.id })} onLongPress={() => menu(r)} style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 13, paddingHorizontal: 16, paddingVertical: 10, backgroundColor: pressed ? c.bg2 : 'transparent' })}>
          {r.type === 'direct' ? <Zoom shot={{ name: p?.name ?? '', uri: p?.avatar_url, who: p }}><Avatar p={p} size={DIM.avatar} online={isOnline(p)} /></Zoom> : <Zoom shot={{ name: name(r), path: r.avatar_path }}><GroupAvatar id={r.id} name={name(r)} path={r.avatar_path} size={DIM.avatar} /></Zoom>}
          <View style={{ flex: 1, gap: 2 }}><View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}><Txt bold n={1} style={{ flexShrink: 1, fontSize: 17 }}>{name(r)}</Txt>{r.type === 'direct' && <PlusMark p={p} size={13} />}{!!r.pinned_at && <Pin size={14} color={c.dim} />}{r.favorite && <Heart size={14} color={c.dim} />}{isMuted(r) && <BellOff size={14} color={c.dim} />}{!!r.archived_at && <Archive size={14} color={c.dim} />}</View>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>{r.last_state && r.last_kind !== 'system' && !wait && !r.last_deleted && <S size={16} color={r.last_state === 'read' ? c.main : c.dim} />}<Txt n={1} bold={!!r.unread} dim={!r.unread} style={{ flex: 1, fontSize: 15 }}>{wait ? `En attente : ${preview(wait.kind, wait.body)}` : (r.type === 'group' && r.last_kind && r.last_sender ? `${r.last_sender === me ? 'Vous' : people?.get(r.last_sender)?.name?.split(' ')[0] ?? ''} : ` : '') + lastLine(r, me)}</Txt></View></View>
          <View style={{ alignItems: 'flex-end', gap: 5 }}><Txt style={{ fontSize: 13, color: r.unread ? c.main : c.dim }}>{when(at)}</Txt><Count n={r.unread} dim={isMuted(r)} /></View>
        </Pressable>); }} />
  );
}
