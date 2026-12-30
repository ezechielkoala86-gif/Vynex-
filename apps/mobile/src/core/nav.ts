import { createNavigationContainerRef, useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp, NativeStackScreenProps } from '@react-navigation/native-stack';
import { create } from 'zustand';

export type Routes = {
  Home: undefined; Contacts: { tab?: 'friends' | 'asks' | 'ideas' } | undefined; Me: undefined; Channel: { id: string }; ChannelNew: undefined; Support: undefined; Chat: { id: string; draft?: string }; ConvInfo: { id: string }; Secret: { id: string }; NewChat: { group?: boolean } | undefined; Person: { id: string }; Requests: undefined; Qr: undefined; Notices: undefined;
  NewCall: undefined; Stories: undefined; Search: undefined; Salon: { id: string; name: string; community: string }; AiVoice: undefined; StoryNew: undefined; StoryView: { user: string }; Community: { id: string }; CommunityNew: undefined; CommunityManage: { id: string };
  Settings: { page: string }; EditProfile: undefined; Plans: undefined; Admin: undefined; Forward: { ids: string[]; from: string }; Lists: undefined; Shared: { id: string; since: string | null }; Starred: undefined; Tontine: { id: string }; BroadcastList: { id: string }; Legal: { page: 'confidentialite' | 'conditions' | 'enfants' | 'suppression' };
};
export type S<K extends keyof Routes> = NativeStackScreenProps<Routes, K>;
export type Tab = 'chats' | 'groups' | 'channels' | 'ai' | 'calls' | 'settings';
/** Onglet demandé depuis un autre écran. */
export const goTab = { set: (_: Tab) => {} };
/** Onglet affiché. Les autres restent en mémoire, cachés. */
export const useTab = create<{ tab: Tab }>()(() => ({ tab: 'chats' }));
export const nav = createNavigationContainerRef<Routes>();
export const useNav = () => useNavigation<NativeStackNavigationProp<Routes>>();
