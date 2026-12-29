import { useQuery } from '@tanstack/react-query';
import { Check } from 'lucide-react-native';
import { useState } from 'react';
import { FlatList, Pressable, View } from 'react-native';
import { fetchFriends, isOnline, type Profile } from '../../core/profiles';
import { DIM, useTheme } from '../../core/theme';
import { Empty, SearchBar, Txt } from '../../core/ui';
import { useCalls } from '../calls/CallProvider';
import { Avatar, PlusMark } from '../calls/ui';
import { Zoom } from './PhotoView';

export const useFriends = () => { const { me } = useCalls(); return useQuery({ queryKey: ['friends'], queryFn: () => fetchFriends(me) }); };
export function PersonRow({ p, sub, on, hold, right, picked, lead }: { lead?: React.ReactNode; hold?: () => void; p?: Profile; sub?: string; on?: () => void; right?: React.ReactNode; picked?: boolean }) {
  const c = useTheme();
  return <Pressable accessibilityRole="button" accessibilityState={{ selected: picked }} disabled={!on} onPress={on} onLongPress={hold} style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 13, paddingHorizontal: 16, paddingVertical: 8, minHeight: 68, opacity: pressed ? 0.65 : 1 })}>{p?.avatar_url && on && picked === undefined ? <Zoom shot={{ name: p.name, uri: p.avatar_url, who: p }}><Avatar p={p} size={DIM.avatar} online={isOnline(p)} /></Zoom> : <Avatar p={p} size={DIM.avatar} online={isOnline(p)} />}<View style={{ flex: 1 }}><View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}><Txt bold n={1} style={{ flexShrink: 1 }}>{p?.name || 'Utilisateur'}</Txt><PlusMark p={p} /></View>{!!sub && <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>{lead}<Txt dim n={1} style={{ fontSize: 14, flexShrink: 1 }}>{sub}</Txt></View>}</View>{right}{picked !== undefined && <View style={{ width: 28, height: 28, borderRadius: 14, borderWidth: picked ? 0 : 2, borderColor: c.dim, backgroundColor: picked ? c.fill : 'transparent', alignItems: 'center', justifyContent: 'center' }}>{picked && <Check size={17} color={c.onMain} strokeWidth={3} />}</View>}</Pressable>;
}
export function FriendList({ picked, onPick, skip, header, empty }: { picked?: string[]; onPick: (p: Profile) => void; skip?: string[]; header?: React.ReactElement; empty?: { label: string; on: () => void } }) {
  const q = useFriends(), [t, setT] = useState(''), data = (q.data ?? []).filter((p) => !skip?.includes(p.id) && `${p.name} ${p.username}`.toLowerCase().includes(t.trim().toLowerCase()));
  return <><SearchBar value={t} on={setT} placeholder="Rechercher un ami" /><FlatList data={data} keyExtractor={(p) => p.id} keyboardShouldPersistTaps="handled" ListHeaderComponent={header} contentContainerStyle={{ paddingVertical: 10 }} renderItem={({ item: p }) => <PersonRow p={p} sub={p.username ? `@${p.username}` : ''} on={() => onPick(p)} picked={picked ? picked.includes(p.id) : undefined} />} ListEmptyComponent={<Empty q={q} title={t ? 'Aucun ami trouvé' : 'Aucun ami pour le moment'} text={t ? undefined : 'Retrouvez vos contacts ou ajoutez quelqu\'un avec son @identifiant.'} action={t ? undefined : empty} />} /></>;
}
