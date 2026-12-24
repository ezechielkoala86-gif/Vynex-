import { useQuery } from '@tanstack/react-query';
import { CircleDashed, ContactRound, MessageCircle, Phone, Sparkles, UserRound, Video } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { FlatList, Pressable, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { S } from '../../core/nav';
import { useNav } from '../../core/nav';
import { ago } from '../../core/profiles';
import { useTheme } from '../../core/theme';
import { Button, Empty, Ico, Txt } from '../../core/ui';
import { Ai } from '../ai/Ai';
import { useServices } from '../ai/api';
import { loadHistory } from '../calls/api';
import { useCalls } from '../calls/CallProvider';
import { clock, names } from '../calls/ui';
import { CommunityList } from '../communities/Communities';
import { Inbox } from '../messages/Inbox';
import { useInbox } from '../messages/data';
import { Contacts, useRequests } from '../people/Contacts';
import { PersonRow } from '../people/Picker';
import { MyProfile } from '../profile/MyProfile';
import { Stories } from '../stories/Stories';
import { useStories } from '../stories/data';

const TABS = [['chats', 'Messages', MessageCircle], ['calls', 'Appels', Phone], ['stories', 'Stories', CircleDashed], ['ai', 'IA', Sparkles], ['contacts', 'Contacts', ContactRound], ['profile', 'Profil', UserRound]] as const;
type Tab = (typeof TABS)[number][0];
export function Home(_: S<'Home'>) {
  const c = useTheme(), [tab, setTab] = useState<Tab>('chats'), [been, setBeen] = useState<Set<Tab>>(new Set(['chats'])), inbox = useInbox().data, asks = useRequests().data, st = useStories(); useServices(); // état des appels et de l'IA connu dès l'ouverture
  const badge: Partial<Record<Tab, number>> = { chats: inbox?.filter((r) => r.unread && !r.archived_at).length, contacts: asks?.received.length, stories: st.others.filter((s) => !s.seen).length };
  const go = (t: Tab) => { setTab(t); setBeen((s) => new Set(s).add(t)); };
  const page: Record<Tab, () => React.ReactElement> = { chats: () => <Inbox onCommunities={() => <CommunityList />} />, calls: () => <Calls />, stories: () => <Stories />, ai: () => <Ai />, contacts: () => <Contacts />, profile: () => <MyProfile /> };
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }}>
      {/* chaque onglet reste en mémoire : revenir dessus ne recharge rien */}
      <View style={{ flex: 1 }}>{TABS.map(([k]) => been.has(k) && <View key={k} style={{ flex: 1, display: tab === k ? 'flex' : 'none' }}>{page[k]()}</View>)}</View>
      <View accessibilityRole="tablist" style={{ flexDirection: 'row', borderTopWidth: 1, borderColor: c.line, paddingTop: 6, paddingBottom: 4 }}>{TABS.map(([k, t, I]) => { const on = tab === k, b = badge[k] ?? 0; return <Pressable key={k} accessibilityRole="tab" accessibilityLabel={b ? `${t}, ${b} nouveautés` : t} accessibilityState={{ selected: on }} onPress={() => go(k)} style={{ flex: 1, minHeight: 52, alignItems: 'center', justifyContent: 'center', gap: 3 }}><View><I size={23} color={on ? c.main : c.dim} strokeWidth={on ? 2.5 : 2} />{b > 0 && <View style={{ position: 'absolute', right: -9, top: -5, minWidth: 18, height: 18, borderRadius: 9, paddingHorizontal: 4, backgroundColor: c.danger, alignItems: 'center', justifyContent: 'center' }}><Txt bold style={{ fontSize: 11, lineHeight: 14, color: c.isDark ? '#15131F' : '#fff' }}>{b > 9 ? '9+' : String(b)}</Txt></View>}</View><Txt bold={on} n={1} style={{ fontSize: 11.5, lineHeight: 15, color: on ? c.main : c.dim }}>{t}</Txt></Pressable>; })}</View>
    </SafeAreaView>
  );
}
function Calls() {
  const c = useTheme(), n = useNav(), { me, start, call } = useCalls(), idle = call.phase === 'idle', svc = useServices(), off = svc.data?.appels === false, q = useQuery({ queryKey: ['calls'], queryFn: () => loadHistory(me) });
  useEffect(() => { if (idle) void q.refetch(); }, [idle]);
  return <FlatList data={q.data ?? []} keyExtractor={(x) => x.id} refreshing={false} onRefresh={() => void q.refetch()} contentContainerStyle={{ paddingBottom: 24 }}
    ListHeaderComponent={<View style={{ gap: 10, paddingBottom: 6 }}><Txt bold style={{ fontSize: 26, lineHeight: 33, padding: 18, paddingBottom: 4 }}>Appels</Txt><Button label="Nouvel appel" icon={<Phone size={20} color={c.onMain} />} onPress={() => n.navigate('NewCall')} style={{ marginHorizontal: 18 }} />{off && <View style={{ marginHorizontal: 18, padding: 16, borderRadius: 20, backgroundColor: c.bg2 }}><Txt bold>Les appels ne sont pas encore activés</Txt><Txt dim style={{ fontSize: 15 }}>Le responsable de Vynex doit ajouter les clés LiveKit dans Supabase, ou les corriger.</Txt><Button label="Vérifier à nouveau" kind="link" busy={svc.isFetching} onPress={() => void svc.refetch()} /></View>}</View>}
    ListEmptyComponent={<Empty q={q} title="Aucun appel pour le moment" text="Touche « Nouvel appel » pour appeler un ami." />}
    renderItem={({ item: x }) => <PersonRow p={x.people.length ? { ...x.people[0], name: names(x.people) } : undefined} on={() => x.people[0] && n.navigate('Person', { id: x.people[0].id })} sub={(x.out ? 'Sortant' : x.missed ? 'Manqué' : 'Entrant') + (x.seconds ? `, ${clock(x.seconds)}` : x.out && x.missed ? ', sans réponse' : '') + `, ${ago(x.at)}`} right={<Ico icon={x.video ? Video : Phone} label="Rappeler" color={x.missed && !x.out ? c.danger : c.main} on={() => start(x.people, x.video)} size={44} />} />} />;
}
