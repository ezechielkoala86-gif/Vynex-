import { Compass, MessageCircle, Sparkles, User, Users } from 'lucide-react-native';
import { useFocusEffect } from '@react-navigation/native';
import { useCallback, useEffect, useState } from 'react';
import { BackHandler, Keyboard, Pressable, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { refreshOld } from '../../core/db';
import { goTab, type S } from '../../core/nav';
import { useTheme } from '../../core/theme';
import { Txt } from '../../core/ui';
import { Ai } from '../ai/Ai';
import { useServices } from '../ai/api';
import { Explorer } from '../communities/Explorer';
import { Inbox } from '../messages/Inbox';
import { useInbox } from '../messages/data';
import { useNotices } from '../messages/Notices';
import { Friends, useRequests } from '../people/Contacts';
import { useStories } from '../stories/data';
import { useCalls } from '../calls/CallProvider';
import { warmPages } from './warm';
import { MyProfile } from '../profile/MyProfile';

const TABS = [['chats', 'Accueil', MessageCircle], ['friends', 'Amis', Users], ['ai', 'Vynex AI', Sparkles], ['explore', 'Explorer', Compass], ['profile', 'Profil', User]] as const;
type Tab = (typeof TABS)[number][0];
// Éléments fixes : changer d'onglet ne redessine pas les autres pages
const PAGES: Record<Tab, React.ReactElement> = { chats: <Inbox />, friends: <Friends />, ai: <Ai />, explore: <Explorer />, profile: <MyProfile /> };
const FRESH: Record<Tab, string[]> = { chats: ['inbox'], friends: ['friends', 'requests', 'suggestions', 'stories'], ai: ['ai-chats', 'ai-models'], explore: ['communities'], profile: ['notices'] };
export function Home(_: S<'Home'>) {
  const c = useTheme(), { me } = useCalls(), [tab, setTab] = useState<Tab>('chats'), [been, setBeen] = useState<Set<Tab>>(new Set(['chats'])), [typing, setTyping] = useState(false), inbox = useInbox().data, asks = useRequests().data, news = useNotices().data, stories = useStories(); useServices(); // état des appels et de l'IA connu dès l'ouverture
  const badge: Partial<Record<Tab, number>> = { chats: inbox?.filter((r) => r.unread && !r.archived_at).length, friends: (asks?.received.length ?? 0) + stories.others.filter((x) => !x.seen).length, profile: news?.filter((x) => !x.read_at && x.kind !== 'friend_request').length };
  // La page s'affiche tout de suite avec ce qu'elle a, puis se met à jour
  const go = (t: Tab) => { Keyboard.dismiss(); setTab(t); void refreshOld(FRESH[t], 3000); setBeen((s) => new Set(s).add(t)); };
  useEffect(() => { goTab.set = (t) => go(t as Tab); const a = Keyboard.addListener('keyboardDidShow', () => setTyping(true)), b = Keyboard.addListener('keyboardDidHide', () => setTyping(false)); return () => { a.remove(); b.remove(); }; }, []);
  // Les autres onglets se préparent un par un après l'ouverture : le premier toucher est immédiat
  useEffect(() => { const t = (['friends', 'profile', 'explore', 'ai'] as Tab[]).map((k, i) => setTimeout(() => setBeen((s) => (s.has(k) ? s : new Set(s).add(k))), 700 + i * 400)); return () => t.forEach(clearTimeout); }, []);
  useEffect(() => { const t = setTimeout(() => void warmPages(me), 2600); return () => clearTimeout(t); }, [me]);
  // Bouton retour d'Android : revient à l'accueil avant de quitter l'app
  useFocusEffect(useCallback(() => { if (tab === 'chats') return; const b = BackHandler.addEventListener('hardwareBackPress', () => { go('chats'); return true; }); return () => b.remove(); }, [tab]));
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }}>
      {/* chaque onglet reste en mémoire : revenir dessus ne recharge rien */}
      <View style={{ flex: 1 }}>{TABS.map(([k]) => been.has(k) && <View key={k} style={{ flex: 1, display: tab === k ? 'flex' : 'none' }}>{PAGES[k]}</View>)}</View>
      {!typing && <View accessibilityRole="tablist" style={{ flexDirection: 'row', borderTopWidth: StyleSheet.hairlineWidth, borderColor: c.line, backgroundColor: c.bg, paddingTop: 7, paddingBottom: 4 }}>{TABS.map(([k, t, I]) => { const on = tab === k, b = badge[k] ?? 0; return <Pressable key={k} accessibilityRole="tab" accessibilityLabel={b ? `${t}, ${b} nouveauté${b > 1 ? 's' : ''}` : t} accessibilityState={{ selected: on }} onPress={() => go(k)} style={{ flex: 1, minHeight: 50, alignItems: 'center', justifyContent: 'center', gap: 3 }}><View style={{ width: 56, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? `${c.main}26` : 'transparent' }}><I size={22} color={on ? c.main : c.tab} strokeWidth={on ? 2.1 : 1.8} />{b > 0 && <View style={{ position: 'absolute', right: 6, top: -3, minWidth: 17, height: 17, borderRadius: 9, paddingHorizontal: 4, backgroundColor: c.main, alignItems: 'center', justifyContent: 'center' }}><Txt fixed bold style={{ fontSize: 10.5, lineHeight: 13, color: c.onMain }}>{b > 9 ? '9+' : String(b)}</Txt></View>}</View><Txt fixed bold={on} n={1} style={{ fontSize: 11.5, lineHeight: 15, color: on ? c.main : c.tab }}>{t}</Txt></Pressable>; })}</View>}
    </SafeAreaView>
  );
}
