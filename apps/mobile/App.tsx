import { DefaultTheme, NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { focusManager, QueryClientProvider } from '@tanstack/react-query';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { AppState, Platform } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { client } from './src/core/db';
import { attempt, closeSheet, Dialogs } from './src/core/dialog';
import { Under } from './src/core/layer';
import { Live } from './src/core/Live';
import { nav, type Routes } from './src/core/nav';
import type { Profile } from './src/core/profiles';
import { usePolices } from './src/core/polices';
import { registerPush, watchPush } from './src/core/push';
import { ThemeRoot, usePrefs, useRootTheme, useTheme } from './src/core/theme';
import { Safe } from './src/core/Safe';
import { noteStart, sendJournal } from './src/core/journal';
import { watchNet } from './src/core/reseau';
import { offerContacts } from './src/features/people/offer';
import { Button, Page, Title, Txt } from './src/core/ui';
import { AuthNavigator, MfaCode, Splash } from './src/features/auth/AuthScreens';
import { forCall, useAuth } from './src/features/auth/store';
import { CallOverlay } from './src/features/calls/CallOverlay';
import { CallProvider, useCalls } from './src/features/calls/CallProvider';
import { Admin } from './src/features/admin/Admin';
import { Community, CommunityManage, CommunityNew } from './src/features/communities/Communities';
import { Home } from './src/features/home/Home';
import { Chat } from './src/features/messages/Chat';
import { PhotoView } from './src/features/people/PhotoView';
import { SaveBanner, Viewer } from './src/features/messages/parts';
import { Preview } from './src/features/messages/preview';
import { ConvInfo } from './src/features/messages/ConvInfo';
import { Secret } from './src/features/messages/Secret';
import { openDirect } from './src/features/messages/data';
import { Forward, NewChat } from './src/features/messages/NewChat';
import { Tontine } from './src/features/groups/Tontine';
import { Shared, Starred } from './src/features/messages/extras';
import { BroadcastList, Lists } from './src/features/messages/Lists';
import { useLiveShare } from './src/features/messages/live';
import { useOutbox } from './src/features/messages/outbox';
import { tidyFiles } from './src/features/messages/save';
import { Notices } from './src/features/messages/Notices';
import { Contacts, Requests } from './src/features/people/Contacts';
import { Channel, ChannelNew } from './src/features/channels/Channel';
import { Person } from './src/features/people/Person';
import { Qr } from './src/features/people/Qr';
import { EditProfile, MyProfile } from './src/features/profile/MyProfile';
import { Legal } from './src/features/legal/Legal';
import { LockScreen } from './src/features/settings/lock';
import { Plans } from './src/features/settings/Plans';
import { Settings } from './src/features/settings/Settings';
import { Support } from './src/features/settings/Support';
import { Salon } from './src/features/communities/Salon';
import { Search } from './src/features/home/Search';
import { AiVoice } from './src/features/ai/Voice';
import { NewCall } from './src/features/calls/NewCall';
import { StoryReady } from './src/features/stories/ready';
import { Stories, StoryNew, StoryView } from './src/features/stories/Stories';
import { ProfileSetup } from './src/features/profile/ProfileSetup';

const Stack = createNativeStackNavigator<Routes>();
AppState.addEventListener('change', (s) => focusManager.setFocused(s === 'active'));
watchNet();

export default function App() {
  const fonts = usePolices(), c = useRootTheme(), start = useAuth((s) => s.start);
  useEffect(start, [start]);
  return (
    <GestureHandlerRootView style={{ flex: 1, backgroundColor: c.bg }}>
      <ThemeRoot value={c}><SafeAreaProvider><QueryClientProvider client={client}><StatusBar style={c.isDark ? 'light' : 'dark'} />{fonts ? <Safe><Gate /></Safe> : null}</QueryClientProvider></SafeAreaProvider></ThemeRoot>
    </GestureHandlerRootView>
  );
}
function Gate() {
  const c = useTheme(), { status, session, refresh, signOut } = useAuth(), id = session?.user.id;
  useEffect(() => { if (!id) client.clear(); }, [id]); // aucune donnée d'un compte ne reste pour le suivant
  if (status === 'loading') return <Wait />;
  if (status === 'signedOut') return <><NavigationContainer theme={{ ...DefaultTheme, colors: { ...DefaultTheme.colors, background: c.bg } }}><AuthNavigator /></NavigationContainer><Dialogs /></>;
  if (status === 'mfa') return <><MfaCode /><Dialogs /></>;
  if (status === 'onboarding') return <><ProfileSetup key={id} /><Dialogs /></>;
  if (status === 'suspended') return <Page center><Title>Compte suspendu</Title><Txt dim>Votre compte est suspendu pour le moment après un signalement.</Txt><Button label="Vérifier à nouveau" onPress={() => void refresh()} /><Button label="Se déconnecter" kind="link" onPress={() => void signOut()} /></Page>;
  if (status === 'offline' || !id) return <Page center><Title>Connexion impossible</Title><Txt dim>Vous restez connecté à votre compte. Vérifiez votre réseau puis réessayez.</Txt><Button label="Réessayer" onPress={() => void refresh()} /></Page>;
  return <Main key={id} me={id} />;
}
/** Démarrage : si le réseau tarde, on le dit au lieu de laisser le logo seul. */
function Wait() {
  const [slow, setSlow] = useState(false);
  useEffect(() => { const t = setTimeout(() => setSlow(true), 5000); return () => clearTimeout(t); }, []);
  return <Splash slow={slow} />;
}
/** Ouverte pour décrocher : les pages attendent que l'appel soit lancé, tout le téléphone travaille pour lui. */
function Pages({ children }: { children: ReactNode }) {
  const { call, minimized } = useCalls(), [wait, setWait] = useState(forCall.on), soon = call.phase === 'live' ? 1500 : call.phase === 'idle' ? 2500 : call.phase === 'ended' ? 0 : 12_000;
  useEffect(() => { if (!wait) return; const t = setTimeout(() => { forCall.on = false; setWait(false); }, minimized ? 0 : soon); return () => clearTimeout(t); }, [wait, minimized, soon]);
  return wait ? null : children;
}
/** Un appel qui arrive passe devant : un panneau resté ouvert ne doit pas cacher ses boutons. */
function Aside() { const { call } = useCalls(), on = call.phase === 'incoming'; useEffect(() => { if (on) closeSheet(); }, [on]); return null; }
function Main({ me }: { me: string }) {
  const c = useTheme(), motion = usePrefs((s) => s.motion);
  useLiveShare(me);
  // Depuis un appel : ouvre la discussion privée avec cette personne
  const open = useCallback((p: Profile, draft?: string) => { void attempt(async () => { const id = await openDirect(p.id); nav.navigate('Chat', { id, draft }); }); }, []);
  useEffect(() => { void registerPush(); return watchPush(); }, []);
  // Une seule fois par compte : proposer de retrouver les personnes du répertoire
  useEffect(() => { const t = setTimeout(() => void offerContacts(me), 2500); return () => clearTimeout(t); }, [me]);
  useEffect(() => { noteStart(); const t = setTimeout(() => void sendJournal(), 9000), m = setTimeout(() => void tidyFiles(useOutbox.getState().list.flatMap((x) => (x.file ? [x.file.uri] : []))), 45_000); return () => { clearTimeout(t); clearTimeout(m); }; }, []);
  return (
    <CallProvider me={me} onOpenChat={open}>
      <Pages><Under><NavigationContainer ref={nav} theme={{ ...DefaultTheme, dark: c.isDark, colors: { ...DefaultTheme.colors, background: c.bg, card: c.bg, text: c.text, border: c.line, primary: c.main } }}>
        <Stack.Navigator screenOptions={{ headerShown: false, animation: !motion ? 'none' : Platform.OS === 'android' ? 'fade' : 'default', animationDuration: 200, contentStyle: { backgroundColor: c.bg } }}>
          <Stack.Screen name="Home" component={Home} /><Stack.Screen name="Chat" component={Chat} getId={({ params }) => params.id} /><Stack.Screen name="ConvInfo" component={ConvInfo} /><Stack.Screen name="Shared" component={Shared} /><Stack.Screen name="Starred" component={Starred} /><Stack.Screen name="Tontine" component={Tontine} /><Stack.Screen name="Secret" component={Secret} /><Stack.Screen name="NewChat" component={NewChat} /><Stack.Screen name="Forward" component={Forward} /><Stack.Screen name="Notices" component={Notices} /><Stack.Screen name="Lists" component={Lists} /><Stack.Screen name="BroadcastList" component={BroadcastList} getId={({ params }) => params.id} />
          <Stack.Screen name="Person" component={Person} getId={({ params }) => params.id} /><Stack.Screen name="Requests" component={Requests} /><Stack.Screen name="Qr" component={Qr} /><Stack.Screen name="NewCall" component={NewCall} /><Stack.Screen name="Contacts" component={Contacts} /><Stack.Screen name="Me" component={MyProfile} /><Stack.Screen name="Channel" component={Channel} getId={({ params }) => params.id} /><Stack.Screen name="ChannelNew" component={ChannelNew} /><Stack.Screen name="Search" component={Search} /><Stack.Screen name="Salon" component={Salon} /><Stack.Screen name="AiVoice" component={AiVoice} options={{ animation: 'fade' }} /><Stack.Screen name="Stories" component={Stories} /><Stack.Screen name="StoryNew" component={StoryNew} /><Stack.Screen name="StoryView" component={StoryView} options={{ animation: 'none' }} />
          <Stack.Screen name="Community" component={Community} getId={({ params }) => params.id} /><Stack.Screen name="CommunityNew" component={CommunityNew} /><Stack.Screen name="CommunityManage" component={CommunityManage} /><Stack.Screen name="Settings" component={Settings} getId={({ params }) => params.page} /><Stack.Screen name="Support" component={Support} /><Stack.Screen name="Legal" component={Legal} getId={({ params }) => params.page} /><Stack.Screen name="EditProfile" component={EditProfile} /><Stack.Screen name="Plans" component={Plans} /><Stack.Screen name="Admin" component={Admin} />
        </Stack.Navigator>
      </NavigationContainer></Under>
      <Live me={me} /><StoryReady /><SaveBanner /></Pages><PhotoView /><Viewer /><Preview /><LockScreen /><CallOverlay /><Aside /><Dialogs />
    </CallProvider>
  );
}
