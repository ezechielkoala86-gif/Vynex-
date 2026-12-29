import { useFocusEffect } from '@react-navigation/native';
import { useQuery } from '@tanstack/react-query';
import { Megaphone, MessageCircle, Phone, Settings as Gear, Sparkles, UsersRound, type IconType } from '../../core/icones';
import { memo, useCallback, useEffect, useState } from 'react';
import { BackHandler, Keyboard, Pressable, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { refreshOld } from '../../core/db';
import { goTab, nav, useTab, type S, type Tab } from '../../core/nav';
import { useTheme } from '../../core/theme';
import { Txt } from '../../core/ui';
import { Ai } from '../ai/Ai';
import { useServices } from '../ai/api';
import { useCalls } from '../calls/CallProvider';
import { Calls } from '../calls/History';
import { Channels } from '../channels/Channels';
import { channelsQ, type Chan } from '../channels/data';
import { Groups } from '../groups/Groups';
import { inboxQ, isMuted, type Row } from '../messages/data';
import { Inbox } from '../messages/Inbox';
import { noticesQ } from '../messages/Notices';
import { langue } from '../../core/langue';
import { SettingsHome } from '../settings/Home';
import { useFreshStories } from '../stories/data';
import { warmPages } from './warm';

const TABS = [['chats', 'Messages', MessageCircle], ['groups', 'Groupes', UsersRound], ['channels', 'Canaux', Megaphone], ['ai', 'IA', Sparkles], ['calls', 'Appels', Phone], ['settings', 'Réglages', Gear]] as const;
// Éléments fixes : changer d'onglet ne redessine pas les autres pages
const PAGES: Record<Tab, React.ReactElement> = { chats: <Inbox />, groups: <Groups />, channels: <Channels />, ai: <Ai />, calls: <Calls />, settings: <SettingsHome /> };
const FRESH: Record<Tab, string[]> = { chats: ['inbox'], groups: ['inbox', 'communities'], channels: ['channels', 'channels-explore', 'stories'], ai: ['ai-chats', 'ai-models'], calls: ['calls'], settings: ['notices'] };
export function Home(_: S<'Home'>) {
  const c = useTheme(), { me } = useCalls(), tab = useTab((s) => s.tab), [been, setBeen] = useState<Set<Tab>>(new Set(['chats'])); useServices(); // état des appels et de l'IA connu dès l'ouverture
  // La page s'affiche tout de suite avec ce qu'elle a. Sa mise à jour part juste après, sans retarder l'affichage
  const show = (t: Tab) => setBeen((s) => (s.has(t) ? s : new Set(s).add(t))), go = useCallback((t: Tab) => { Keyboard.dismiss(); show(t); useTab.setState({ tab: t }); setTimeout(() => void refreshOld(FRESH[t], 3000), 60); }, []);
  useEffect(() => { useTab.setState({ tab: 'chats' }); goTab.set = go; }, []);
  // Les autres onglets se préparent un par un après l'ouverture : le premier toucher est immédiat
  useEffect(() => { const t = (['groups', 'channels', 'calls', 'settings', 'ai'] as Tab[]).map((k, i) => setTimeout(() => show(k), 900 + i * 600)); return () => t.forEach(clearTimeout); }, []);
  useEffect(() => { const t = setTimeout(() => void warmPages(me), 4500); return () => clearTimeout(t); }, [me]);
  // Bouton retour d'Android : revient aux messages avant de quitter l'app
  useFocusEffect(useCallback(() => { if (tab === 'chats') return; const b = BackHandler.addEventListener('hardwareBackPress', () => { go('chats'); return true; }); return () => b.remove(); }, [tab]));
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }}>
      {/* chaque onglet reste en mémoire : revenir dessus ne recharge rien */}
      <View style={{ flex: 1 }}>{TABS.map(([k]) => been.has(k) && <View key={k} style={tab === k ? SHOWN : HIDDEN}>{PAGES[k]}</View>)}</View>
      <Bar tab={tab} go={go} />
    </SafeAreaView>
  );
}
const SHOWN = { flex: 1, display: 'flex' } as const, HIDDEN = { flex: 1, display: 'none' } as const;
const unread = (l: Row[]) => { const open = l.filter((r) => r.unread && !r.archived_at && !isMuted(r)); return { chats: open.length, groups: open.filter((r) => r.type === 'group').length }; }, news = (l: Chan[]) => l.filter((x) => x.unread && !isMuted(x)).length, missed = (l: { read_at: string | null; kind: string }[]) => l.filter((x) => !x.read_at && x.kind === 'missed_call').length;
/** Barre du bas. Elle ne se redessine que si l'onglet ou une pastille change. */
const Bar = memo(function Bar({ tab, go }: { tab: Tab; go: (t: Tab) => void }) {
  const c = useTheme(), [typing, setTyping] = useState(false), open = useQuery({ ...inboxQ(), select: unread }).data, chans = useQuery({ ...channelsQ(), select: news }).data ?? 0, calls = useQuery({ ...noticesQ(), select: missed }).data, stories = useFreshStories();
  const badge: Partial<Record<Tab, number>> = { chats: open?.chats, groups: open?.groups, channels: chans + stories, calls };
  useEffect(() => { const a = Keyboard.addListener('keyboardDidShow', () => { if (!nav.getRootState()?.index) setTyping(true); }), b = Keyboard.addListener('keyboardDidHide', () => setTyping(false)); return () => { a.remove(); b.remove(); }; }, []);
  if (typing) return null;
  return <View accessibilityRole="tablist" style={{ flexDirection: 'row', borderTopWidth: StyleSheet.hairlineWidth, borderColor: c.line, backgroundColor: c.panel, paddingTop: 7, paddingBottom: 5, paddingHorizontal: 2 }}>{TABS.map(([k, t, I]) => <TabButton key={k} k={k} t={t} I={I} on={tab === k} b={badge[k] ?? 0} go={go} />)}</View>;
});
/** En portugais et en indonésien, un mot du bas serait coupé sur un petit écran. */
const SMALL = langue === 'pt' || langue === 'id' ? 10 : 11;
const TabButton = memo(function TabButton({ k, t, I, on, b, go }: { k: Tab; t: string; I: IconType; on: boolean; b: number; go: (t: Tab) => void }) {
  const c = useTheme();
  return <Pressable accessibilityRole="tab" accessibilityLabel={b ? `${t}, ${b} nouveauté${b > 1 ? 's' : ''}` : t} accessibilityState={{ selected: on }} onPress={() => go(k)} style={{ flex: 1, minHeight: 50, alignItems: 'center', justifyContent: 'center', gap: 3 }}><View style={{ width: 48, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? c.fill : 'transparent' }}><I size={21} color={on ? c.onMain : c.tab} strokeWidth={on ? 2.1 : 1.8} />{b > 0 && <View style={{ position: 'absolute', right: 1, top: -4, minWidth: 18, height: 18, borderRadius: 9, paddingHorizontal: 4, backgroundColor: on ? '#fff' : c.fill, borderWidth: 1.5, borderColor: c.panel, alignItems: 'center', justifyContent: 'center' }}><Txt fixed bold style={{ fontSize: 10, lineHeight: 13, color: on ? '#0B3FD1' : c.onMain }}>{b > 9 ? '9+' : String(b)}</Txt></View>}</View><Txt fixed bold={on} n={1} style={{ fontSize: SMALL, lineHeight: 15, color: on ? c.main : c.tab }}>{t}</Txt></Pressable>;
});
