import { Compass, Plus } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { FlatList, Pressable, View } from 'react-native';
import { reload } from '../../core/db';
import { sheet } from '../../core/dialog';
import { useNav } from '../../core/nav';
import { DIM, useTheme } from '../../core/theme';
import { Brand, Empty, Ico, Line, SearchBar, Tabs, Txt } from '../../core/ui';
import { GroupAvatar } from '../messages/Chat';
import { JoinForm, joinPublic } from './Communities';
import { CATS, useExplore, type Cat, type Found } from './data';

const Sep = () => <Line inset={81} />;
export function CommunityRow({ x }: { x: Found }) {
  const c = useTheme(), n = useNav(), [busy, setBusy] = useState(false), open = () => n.navigate('Community', { id: x.id }), k = Number(x.members);
  return <Pressable accessibilityRole="button" accessibilityLabel={x.name} onPress={open} style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 13, paddingHorizontal: 16, paddingVertical: 9, opacity: pressed ? 0.65 : 1 })}>
    <GroupAvatar id={x.id} name={x.name} path={x.avatar_path} size={DIM.avatar} /><View style={{ flex: 1 }}><Txt bold n={1}>{x.name}</Txt><Txt dim n={1} style={{ fontSize: 14 }}>{`${k.toLocaleString('fr-FR')} membre${k > 1 ? 's' : ''}${x.is_public ? '' : ', privée'}`}</Txt></View>
    {x.joined ? <Txt dim style={{ fontSize: 14 }}>Membre</Txt> : <Pressable accessibilityRole="button" accessibilityLabel={`Rejoindre ${x.name}`} disabled={busy} hitSlop={6} onPress={async () => { setBusy(true); await joinPublic(x.id, open); setBusy(false); }} style={({ pressed }) => ({ minHeight: 38, justifyContent: 'center', borderRadius: 12, borderWidth: 1.5, borderColor: c.main, paddingHorizontal: 14, opacity: busy || pressed ? 0.5 : 1 })}><Txt bold style={{ fontSize: 14, color: c.main }}>Rejoindre</Txt></Pressable>}
  </Pressable>;
}
export function Explorer() {
  const c = useTheme(), n = useNav(), [text, setText] = useState(''), [q, setQ] = useState(''), [cat, setCat] = useState<Cat | ''>(''), r = useExplore(q, cat);
  useEffect(() => { const t = setTimeout(() => setQ(text.trim()), 300); return () => clearTimeout(t); }, [text]);
  const plus = () => sheet({ title: 'Communautés', actions: [{ label: 'Créer une communauté', main: true, on: () => n.navigate('CommunityNew') }, { label: 'Rejoindre avec un code', on: () => sheet({ title: 'Rejoindre une communauté', body: (close) => <JoinForm close={close} open={(id) => n.navigate('Community', { id })} /> }) }] });
  return <View style={{ flex: 1 }}><Brand title="Explorer"><Ico icon={Plus} label="Créer ou rejoindre une communauté" on={plus} color={c.main} /></Brand><SearchBar value={text} on={setText} placeholder="Rechercher des communautés" /><View style={{ height: 6 }} />
    <Tabs value={cat} on={setCat} options={[['', 'Tous'], ...CATS]} />
    <FlatList data={r.data ?? []} keyExtractor={(x) => x.id} keyboardShouldPersistTaps="handled" refreshing={false} onRefresh={() => void reload('communities')} contentContainerStyle={{ paddingVertical: 4, paddingBottom: 24 }} ItemSeparatorComponent={Sep} renderItem={({ item }) => <CommunityRow x={item} />}
      ListEmptyComponent={<Empty q={r} rows icon={Compass} title={q ? 'Aucun résultat' : 'Aucune communauté pour le moment'} text={q ? 'Essayez un autre mot ou une autre catégorie.' : 'Créez la première, avec ses salons, ses rôles et ses événements.'} action={q ? undefined : { label: 'Créer une communauté', on: () => n.navigate('CommunityNew') }} />} /></View>;
}
