import { Archive, ArrowLeft, BellOff, Check, CheckCheck, Heart, MessageCircle, Pin, Search, UsersRound } from 'lucide-react-native';
import { useEffect, useMemo, useState } from 'react';
import { FlatList, Pressable, View } from 'react-native';
import { usePeople, usePulse } from '../../core/db';
import { NetLine } from '../../core/NetLine';
import { attempt, confirm, sheet } from '../../core/dialog';
import { useNav } from '../../core/nav';
import { dayName, hour, isOnline } from '../../core/profiles';
import { supabase } from '../../core/supabase';
import { DIM, useTheme } from '../../core/theme';
import { Brand, Empty, Ico, Item, Line, SearchBar, Tabs, Txt } from '../../core/ui';
import { useCalls } from '../calls/CallProvider';
import { Avatar, PlusMark } from '../calls/ui';
import { Zoom } from '../people/PhotoView';
import { block, report } from '../people/actions';
import { GroupAvatar } from './Chat';
import { isMuted, lastLine, preview, setState, useInbox, warmChats, type Row } from './data';
import { useOutbox } from './outbox';

const Sep = () => <Line inset={81} />;
type F = 'all' | 'new' | 'group' | 'fav' | 'arch';
export function Inbox() {
  usePulse();
  const c = useTheme(), n = useNav(), { me } = useCalls(), q = useInbox(), [pull, setPull] = useState(false), [f, setF] = useState<F>('all'), [t, setT] = useState(''), people = usePeople(q.data?.flatMap((r) => [r.other_id ?? '', r.type === 'group' ? r.last_sender ?? '' : '']) ?? []).data, out = useOutbox((s) => s.list);
  useEffect(() => { if (!q.data?.length) return; const t = setTimeout(() => void warmChats(me, q.data!), 500); return () => clearTimeout(t); }, [q.data?.slice(0, 30).map((r) => r.last_id ?? r.id).join()]);
  const name = (r: Row) => (r.type === 'direct' ? people?.get(r.other_id!)?.name || 'Utilisateur' : r.title || 'Groupe'), rows = q.data ?? [], arch = rows.filter((r) => r.archived_at).length, fav = rows.filter((r) => r.favorite && !r.archived_at).length;
  const shown = useMemo(() => rows.filter((r) => (f === 'arch' ? r.archived_at : !r.archived_at || (f === 'all' && !!t)) && (f !== 'new' || r.unread) && (f !== 'group' || r.type === 'group') && (f !== 'fav' || r.favorite) && (!t || name(r).toLowerCase().includes(t.trim().toLowerCase()) || (r.last_body ?? '').toLowerCase().includes(t.trim().toLowerCase()))), [rows, f, t, people]);
  const menu = (r: Row) => { const set = (p: object, done: string) => attempt(() => setState(me, r.id, p), done), now = new Date().toISOString(), x = r.other_id ? people?.get(r.other_id) : undefined; sheet({ title: name(r), actions: [
    { label: r.pinned_at ? 'Ne plus épingler' : 'Épingler en haut', on: () => set({ pinned_at: r.pinned_at ? null : now }, r.pinned_at ? 'Retirée du haut' : 'Épinglée') }, { label: r.favorite ? 'Retirer des favoris' : 'Ajouter aux favoris', on: () => set({ favorite: !r.favorite }, 'Enregistré') },
    { label: isMuted(r) ? 'Réactiver les alertes' : 'Mettre en sourdine', on: () => sheet({ title: 'Sourdine', actions: isMuted(r) ? [{ label: 'Réactiver', main: true, on: () => set({ muted_until: null }, 'Alertes réactivées') }] : ([[8, '8 heures'], [168, '1 semaine'], [8e5, 'Toujours']] as [number, string][]).map(([h, l]) => ({ label: l, on: () => set({ muted_until: new Date(Date.now() + h * 36e5).toISOString() }, 'En sourdine') })) }) },
    r.unread ? { label: 'Marquer comme lu', on: () => attempt(async () => { const { error } = await supabase.rpc('mark_read', { c: r.id }); if (error) throw error; await q.refetch(); }) } : { label: 'Marquer comme non lu', on: () => set({ marked_unread: true }, 'Marquée non lue') },
    { label: r.archived_at ? 'Désarchiver' : 'Archiver', on: () => set({ archived_at: r.archived_at ? null : now }, r.archived_at ? 'Remise dans les messages' : 'Archivée') },
    ...(x ? [{ label: 'Signaler', on: () => report('user', x.id) }, { label: 'Bloquer', danger: true, on: () => block(me, x.id, x.name) }] : []),
    { label: 'Supprimer de ma liste', danger: true, on: () => confirm('Supprimer cette discussion ?', 'Elle est vidée chez vous seulement. Elle reviendra si un nouveau message arrive.', 'Supprimer', () => set({ cleared_at: now, pinned_at: null }, 'Supprimée')) }] }); };
  const side = f === 'fav' || f === 'arch'; // ouverts depuis le bas de la liste
  const top = (
    <View style={{ paddingBottom: 4 }}>
      <Brand /><NetLine />
      <SearchBar value={t} on={setT} placeholder="Rechercher" />
      <View style={{ height: 6 }} />
      {side ? <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 6 }}><Ico icon={ArrowLeft} label="Toutes les conversations" on={() => setF('all')} /><Txt bold>{f === 'fav' ? 'Favoris' : 'Archivées'}</Txt></View> : <Tabs value={f} on={setF} options={[['all', 'Tous'], ['new', 'Non lus'], ['group', 'Groupes']]} />}
    </View>
  );
  const foot = f === 'group' && !t && shown.length ? <Item icon={UsersRound} label="Nouveau groupe" on={() => n.navigate('NewChat', { group: true })} /> : t.trim().length > 1 ? <Item icon={Search} label={`Chercher « ${t.trim()} » partout`} sub="Personnes, communautés et messages" on={() => n.navigate('Search')} /> : f === 'all' && (fav || arch) ? <>{!!fav && <Item icon={Heart} label={`Favoris (${fav})`} on={() => setF('fav')} />}{!!arch && <Item icon={Archive} label={`Archivées (${arch})`} on={() => setF('arch')} />}</> : undefined;
  return (
    <FlatList windowSize={9} initialNumToRender={12} data={shown} keyExtractor={(r) => r.id} ListHeaderComponent={top} ListFooterComponent={foot} ItemSeparatorComponent={Sep} keyboardShouldPersistTaps="handled" refreshing={pull} onRefresh={() => { setPull(true); void q.refetch().finally(() => setPull(false)); }} contentContainerStyle={{ paddingBottom: 20 }}
      ListEmptyComponent={<Empty q={q} icon={t ? Search : f === 'group' ? UsersRound : f === 'arch' ? Archive : f === 'fav' ? Heart : MessageCircle} title={t ? 'Aucun résultat' : { all: 'Aucune conversation', new: 'Tout est lu', group: 'Aucun groupe', fav: 'Aucun favori', arch: 'Aucune archive' }[f]} text={t ? undefined : { all: 'Ajoutez un ami, puis écrivez-lui.', new: 'Vous êtes à jour.', group: 'Créez un groupe avec vos amis.', fav: 'Appuyez longuement sur une discussion pour l\'ajouter.', arch: '' }[f]} action={t || (f !== 'all' && f !== 'group') ? undefined : f === 'group' ? { label: 'Créer un groupe', on: () => n.navigate('NewChat', { group: true }) } : { label: 'Nouvelle conversation', on: () => n.navigate('NewChat') }} />}
      renderItem={({ item: r }) => { const p = r.other_id ? people?.get(r.other_id) : undefined, wait = out.find((o) => o.conv === r.id && o.me === me), S = r.last_state === 'sent' ? Check : CheckCheck, at = r.last_message_at; return (
        <Pressable accessibilityRole="button" accessibilityLabel={`${name(r)}${r.unread ? `, ${r.unread} non lus` : ''}`} onPress={() => n.navigate('Chat', { id: r.id })} onLongPress={() => menu(r)} style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 13, paddingHorizontal: 16, paddingVertical: 10, backgroundColor: pressed ? c.bg2 : 'transparent' })}>
          {r.type === 'direct' ? <Zoom shot={{ name: p?.name ?? '', uri: p?.avatar_url, who: p }}><Avatar p={p} size={DIM.avatar} online={isOnline(p)} /></Zoom> : <Zoom shot={{ name: name(r), path: r.avatar_path }}><GroupAvatar id={r.id} name={name(r)} path={r.avatar_path} size={DIM.avatar} /></Zoom>}
          <View style={{ flex: 1, gap: 2 }}><View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}><Txt bold n={1} style={{ flexShrink: 1, fontSize: 17 }}>{name(r)}</Txt>{r.type === 'direct' && <PlusMark p={p} size={13} />}{!!r.pinned_at && <Pin size={14} color={c.dim} />}{r.favorite && <Heart size={14} color={c.dim} />}{isMuted(r) && <BellOff size={14} color={c.dim} />}{!!r.archived_at && <Archive size={14} color={c.dim} />}</View>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>{r.last_state && r.last_kind !== 'system' && !wait && !r.last_deleted && <S size={16} color={r.last_state === 'read' ? c.main : c.dim} />}<Txt n={1} bold={!!r.unread} dim={!r.unread} style={{ flex: 1, fontSize: 15 }}>{wait ? `En attente : ${preview(wait.kind, wait.body)}` : (r.type === 'group' && r.last_kind && r.last_sender ? `${r.last_sender === me ? 'Vous' : people?.get(r.last_sender)?.name?.split(' ')[0] ?? ''} : ` : '') + lastLine(r, me)}</Txt></View></View>
          <View style={{ alignItems: 'flex-end', gap: 6 }}><Txt style={{ fontSize: 13, color: r.unread ? c.main : c.dim }}>{dayName(at) === "Aujourd'hui" ? hour(at) : dayName(at).split(' ').slice(0, 2).join(' ')}</Txt>{!!r.unread && <View accessibilityLabel={`${r.unread} non lus`} style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: isMuted(r) ? c.dim : c.main }} />}</View>
        </Pressable>); }} />
  );
}
