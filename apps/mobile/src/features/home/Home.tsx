import { useFocusEffect } from '@react-navigation/native';
import { Megaphone, MessageCircle, Phone, Settings as Gear, Sparkles, UsersRound } from 'lucide-react-native';
import { useCallback, useEffect, useState } from 'react';
import { BackHandler, Keyboard, Pressable, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { refreshOld } from '../../core/db';
import { goTab, useTab, type S, type Tab } from '../../core/nav';
import { useTheme } from '../../core/theme';
import { Txt } from '../../core/ui';
import { Ai } from '../ai/Ai';
import { useServices } from '../ai/api';
import { useCalls } from '../calls/CallProvider';
import { Calls } from '../calls/History';
import { Channels } from '../channels/Channels';
import { useChannels } from '../channels/data';
import { Groups } from '../groups/Groups';
import { isMuted, useInbox } from '../messages/data';
import { Inbox } from '../messages/Inbox';
import { useNotices } from '../messages/Notices';
import { SettingsHome } from '../settings/Home';
import { useStories } from '../stories/data';
import { warmPages } from './warm';

const TABS = [['chats', 'Messages', MessageCircle], ['groups', 'Groupes', UsersRound], ['channels', 'Canaux', Megaphone], ['ai', 'IA', Sparkles], ['calls', 'Appels', Phone], ['settings', 'Réglages', Gear]] as const;
// Éléments fixes : changer d'onglet ne redessine pas les autres pages
const PAGES: Record<Tab, React.ReactElement> = { chats: <Inbox />, groups: <Groups />, channels: <Channels />, ai: <Ai />, calls: <Calls />, settings: <SettingsHome /> };
const FRESH: Record<Tab, string[]> = { chats: ['inbox'], groups: ['inbox', 'communities'], channels: ['channels', 'channels-explore', 'stories'], ai: ['ai-chats', 'ai-models'], calls: ['calls'], settings: ['notices'] };
export function Home(_: S<'Home'>) {
  const c = useTheme(), { me } = useCalls(), tab = useTab((s) => s.tab), [been, setBeen] = useState<Set<Tab>>(new Set(['chats'])), [typing, setTyping] = useState(false), inbox = useInbox().data, news = useNotices().data, chans = useChannels().data, stories = useStories(); useServices(); // état des appels et de l'IA connu dès l'ouverture
  const open = inbox?.filter((r) => r.unread && !r.archived_at && !isMuted(r)) ?? [];
  const badge: Partial<Record<Tab, number>> = { chats: open.length, groups: open.filter((r) => r.type === 'group').length, channels: (chans?.filter((x) => x.unread && !isMuted(x)).length ?? 0) + stories.others.filter((x) => !x.seen).length, calls: news?.filter((x) => !x.read_at && x.kind === 'missed_call').length };
  // La page s'affiche tout de suite avec ce qu'elle a, puis se met à jour
  const go = (t: Tab) => { Keyboard.dismiss(); useTab.setState({ tab: t }); void refreshOld(FRESH[t], 3000); setBeen((s) => new Set(s).add(t)); };
  useEffect(() => { useTab.setState({ tab: 'chats' }); goTab.set = go; const a = Keyboard.addListener('keyboardDidShow', () => setTyping(true)), b = Keyboard.addListener('keyboardDidHide', () => setTyping(false)); return () => { a.remove(); b.remove(); }; }, []);
  // Les autres onglets se préparent un par un après l'ouverture : le premier toucher est immédiat
  useEffect(() => { const t = (['groups', 'channels', 'calls', 'settings', 'ai'] as Tab[]).map((k, i) => setTimeout(() => setBeen((s) => (s.has(k) ? s : new Set(s).add(k))), 700 + i * 400)); return () => t.forEach(clearTimeout); }, []);
  useEffect(() => { const t = setTimeout(() => void warmPages(me), 2600); return () => clearTimeout(t); }, [me]);
  // Bouton retour d'Android : revient aux messages avant de quitter l'app
  useFocusEffect(useCallback(() => { if (tab === 'chats') return; const b = BackHandler.addEventListener('hardwareBackPress', () => { go('chats'); return true; }); return () => b.remove(); }, [tab]));
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }}>
      {/* chaque onglet reste en mémoire : revenir dessus ne recharge rien */}
      <View style={{ flex: 1 }}>{TABS.map(([k]) => been.has(k) && <View key={k} style={{ flex: 1, display: tab === k ? 'flex' : 'none' }}>{PAGES[k]}</View>)}</View>
      {!typing && <View accessibilityRole="tablist" style={{ flexDirection: 'row', borderTopWidth: StyleSheet.hairlineWidth, borderColor: c.line, backgroundColor: c.panel, paddingTop: 7, paddingBottom: 5, paddingHorizontal: 2 }}>{TABS.map(([k, t, I]) => { const on = tab === k, b = badge[k] ?? 0; return <Pressable key={k} accessibilityRole="tab" accessibilityLabel={b ? `${t}, ${b} nouveauté${b > 1 ? 's' : ''}` : t} accessibilityState={{ selected: on }} onPress={() => go(k)} style={{ flex: 1, minHeight: 50, alignItems: 'center', justifyContent: 'center', gap: 3 }}><View style={{ width: 48, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? c.fill : 'transparent' }}><I size={21} color={on ? c.onMain : c.tab} strokeWidth={on ? 2.1 : 1.8} />{b > 0 && <View style={{ position: 'absolute', right: 1, top: -4, minWidth: 18, height: 18, borderRadius: 9, paddingHorizontal: 4, backgroundColor: on ? '#fff' : c.fill, borderWidth: 1.5, borderColor: c.panel, alignItems: 'center', justifyContent: 'center' }}><Txt fixed bold style={{ fontSize: 10, lineHeight: 13, color: on ? '#0B3FD1' : c.onMain }}>{b > 9 ? '9+' : String(b)}</Txt></View>}</View><Txt fixed bold={on} n={1} style={{ fontSize: 11, lineHeight: 15, color: on ? c.main : c.tab }}>{t}</Txt></Pressable>; })}</View>}
    </SafeAreaView>
  );
}
