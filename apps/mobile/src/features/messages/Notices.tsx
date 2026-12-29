import { queryOptions, useQuery } from '@tanstack/react-query';
import { Bell, Megaphone, PhoneMissed, Settings2, ShieldAlert, Smartphone, Trash2, UserCheck, UserPlus, UsersRound, Video, type IconType } from '../../core/icones';
import { useEffect } from 'react';
import { FlatList, Pressable, View } from 'react-native';
import { client, ok, usePeople } from '../../core/db';
import { attempt, confirm } from '../../core/dialog';
import { nav, type S } from '../../core/nav';
import { ago } from '../../core/profiles';
import { supabase } from '../../core/supabase';
import { useTheme } from '../../core/theme';
import { Empty, Ico, Screen, Txt } from '../../core/ui';
import { Avatar } from '../calls/ui';

export type Notice = { id: string; kind: string; actor_id: string | null; data: { conv?: string; canal?: string; title?: string; device?: string; what?: string; video?: boolean; group?: boolean } | null; created_at: string; read_at: string | null };
export const useNotices = () => useQuery(noticesQ());
const SAFE: Record<string, [string, string]> = { mfa_on: ['Double authentification activée', 'Un second code protège maintenant votre compte.'], mfa_off: ['Double authentification désactivée', 'Si ce n\'est pas vous, déconnectez les autres appareils.'], phone: ['Numéro de téléphone changé', 'La connexion se fait maintenant avec le nouveau numéro.'] };
/** Icône, texte et page de chaque sorte d'avis. */
function look(x: Notice, who: string): { icon: IconType; label: string; sub?: string; go?: () => void; red?: boolean } {
  const d = x.data ?? {}, t = d.title ?? '', page = (p: string) => () => nav.navigate('Settings', { page: p }), person = () => { if (x.actor_id) nav.navigate('Person', { id: x.actor_id }); };
  switch (x.kind) {
    case 'friend_request': return { icon: UserPlus, label: `${who} veut devenir votre ami`, go: () => nav.navigate('Requests') };
    case 'friend_accepted': return { icon: UserCheck, label: `${who} a accepté votre demande`, go: person };
    case 'group_added': return { icon: UsersRound, label: `${who} vous a ajouté au groupe « ${t} »`, go: () => { if (d.conv) nav.navigate('Chat', { id: d.conv }); } };
    case 'channel_admin': return { icon: Megaphone, label: `${who} vous a nommé administrateur du canal « ${t} »`, go: () => { if (d.canal) nav.navigate('Channel', { id: d.canal }); } };
    case 'missed_call': return { icon: d.video ? Video : PhoneMissed, label: d.video ? `Appel vidéo manqué de ${who}` : `Appel audio manqué de ${who}`, sub: d.group ? 'Appel de groupe' : undefined, go: person, red: true };
    case 'login': return { icon: Smartphone, label: 'Nouvelle connexion à votre compte', sub: d.device || 'Appareil non identifié', go: page('appareils') };
    case 'security': return { icon: ShieldAlert, label: SAFE[d.what ?? '']?.[0] ?? 'Sécurité du compte', sub: SAFE[d.what ?? '']?.[1], go: page('securite') };
    default: return { icon: Bell, label: 'Nouvelle notification' };
  }
}
/** Historique des notifications : invitations, groupes, canaux, appels manqués et sécurité du compte. */
export function Notices({ navigation: n }: S<'Notices'>) {
  const c = useTheme(), q = useNotices(), people = usePeople(q.data?.flatMap((x) => (x.actor_id ? [x.actor_id] : [])) ?? []).data;
  useEffect(() => { if (q.data?.some((x) => !x.read_at)) void supabase.from('notifications').update({ read_at: new Date().toISOString() }).is('read_at', null).then(() => client.invalidateQueries({ queryKey: ['notices'], refetchType: 'none' })); }, [q.data]);
  const clear = () => confirm('Effacer les notifications ?', 'Seul cet historique est effacé. Vos messages, vos appels et vos invitations restent.', 'Tout effacer', () => attempt(async () => { const { error } = await supabase.from('notifications').delete().not('id', 'is', null); if (error) throw error; await q.refetch(); }, 'Notifications effacées'));
  return <Screen title="Notifications" onBack={() => n.goBack()} right={<><Ico icon={Settings2} label="Réglages des notifications" on={() => n.navigate('Settings', { page: 'notifications' })} />{!!q.data?.length && <Ico icon={Trash2} label="Effacer les notifications" on={clear} />}</>}><FlatList data={q.data ?? []} keyExtractor={(x) => x.id} refreshing={false} onRefresh={() => void q.refetch()} contentContainerStyle={{ paddingVertical: 6 }} ListEmptyComponent={<Empty q={q} icon={Bell} title="Rien de nouveau" text="Invitations, groupes, canaux, appels manqués et sécurité de votre compte apparaîtront ici." />}
    renderItem={({ item: x }) => { const p = people?.get(x.actor_id ?? ''), v = look(x, p?.name ?? 'Quelqu\'un'), I = v.icon, col = v.red ? c.danger : c.main; return (
      <Pressable accessibilityRole="button" disabled={!v.go} onPress={v.go} style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 13, paddingHorizontal: 16, paddingVertical: 11, backgroundColor: pressed ? c.bg2 : !x.read_at ? `${c.main}14` : 'transparent' })}>
        <View>{p ? <Avatar p={p} size={48} /> : <View style={{ width: 48, height: 48, borderRadius: 24, backgroundColor: `${col}22`, alignItems: 'center', justifyContent: 'center' }}><I size={22} color={col} strokeWidth={1.9} /></View>}{p && <View style={{ position: 'absolute', right: -3, bottom: -3, width: 23, height: 23, borderRadius: 12, borderWidth: 2, borderColor: c.bg, backgroundColor: v.red ? '#E33C4C' : c.fill, alignItems: 'center', justifyContent: 'center' }}><I size={11} color="#fff" strokeWidth={2.4} /></View>}</View>
        <View style={{ flex: 1 }}><Txt bold={!x.read_at} style={{ fontSize: 15.5 }}>{v.label}</Txt><Txt dim style={{ fontSize: 13.5 }}>{[v.sub, ago(x.created_at)].filter(Boolean).join(', ')}</Txt></View>
      </Pressable>); }} /></Screen>;
}
export const noticesQ = () => queryOptions({ queryKey: ['notices'], queryFn: async () => ok(await supabase.from('notifications').select('id, kind, actor_id, data, created_at, read_at').order('created_at', { ascending: false }).limit(100)) as Notice[] });
