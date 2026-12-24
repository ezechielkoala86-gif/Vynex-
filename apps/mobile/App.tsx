import { Inter_400Regular } from '@expo-google-fonts/inter/400Regular';
import { Inter_600SemiBold } from '@expo-google-fonts/inter/600SemiBold';
import { useFonts } from '@expo-google-fonts/inter/useFonts';
import { NavigationContainer } from '@react-navigation/native';
import { focusManager, QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useState } from 'react';
import { AppState, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import type { Profile } from './src/core/profiles';
import { registerPush } from './src/core/push';
import { useTheme } from './src/core/theme';
import { Button, Logo, Page, Title, Txt } from './src/core/ui';
import { AuthNavigator, NewPassword } from './src/features/auth/AuthScreens';
import { useAuth } from './src/features/auth/store';
import { CallOverlay } from './src/features/calls/CallOverlay';
import { CallProvider } from './src/features/calls/CallProvider';
import { Chat } from './src/features/home/Chat';
import { Home } from './src/features/home/Home';
import { ProfileSetup } from './src/features/profile/ProfileSetup';

const client = new QueryClient({ defaultOptions: { queries: { staleTime: 30_000, retry: 2 } } });
AppState.addEventListener('change', (s) => focusManager.setFocused(s === 'active'));

export default function App() {
  const [fonts, failed] = useFonts({ Inter_400Regular, Inter_600SemiBold }), c = useTheme(), start = useAuth((s) => s.start);
  useEffect(start, [start]);
  return (
    <GestureHandlerRootView style={{ flex: 1, backgroundColor: c.bg }}>
      <SafeAreaProvider><QueryClientProvider client={client}><StatusBar style={c.isDark ? 'light' : 'dark'} />{fonts || failed ? <Gate /> : null}</QueryClientProvider></SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
function Gate() {
  const c = useTheme(), { status, session, refresh, signOut } = useAuth(), id = session?.user.id;
  useEffect(() => { if (!id) client.clear(); }, [id]); // aucune donnée d'un compte ne reste pour le suivant
  if (status === 'loading') return <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: c.bg }}><Logo size={96} /></View>;
  if (status === 'signedOut') return <NavigationContainer><AuthNavigator /></NavigationContainer>;
  if (status === 'recovering') return <NewPassword />;
  if (status === 'onboarding') return <ProfileSetup key={id} />;
  if (status === 'suspended') return <Page center><Title>Compte suspendu</Title><Txt dim>Ton compte est suspendu pour le moment après un signalement.</Txt><Button label="Vérifier à nouveau" onPress={() => void refresh()} /><Button label="Se déconnecter" kind="link" onPress={() => void signOut()} /></Page>;
  if (status === 'offline' || !id) return <Page center><Title>Connexion impossible</Title><Txt dim>Tu restes connecté à ton compte. Vérifie ton réseau puis réessaie.</Txt><Button label="Réessayer" onPress={() => void refresh()} /></Page>;
  return <Main key={id} me={id} />;
}
function Main({ me }: { me: string }) {
  const [chat, setChat] = useState<{ p: Profile; draft?: string } | null>(null), open = useCallback((p: Profile, draft?: string) => setChat({ p, draft }), []);
  useEffect(() => { void registerPush(); }, []);
  return <CallProvider me={me} onOpenChat={open}>{chat ? <Chat key={chat.p.id + (chat.draft ?? '')} {...chat} me={me} onBack={() => setChat(null)} /> : <Home me={me} onOpen={open} />}<CallOverlay /></CallProvider>;
}
