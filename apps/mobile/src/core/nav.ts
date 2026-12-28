import { createNavigationContainerRef, useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp, NativeStackScreenProps } from '@react-navigation/native-stack';

export type Routes = {
  Home: undefined; Chat: { id: string; draft?: string }; ConvInfo: { id: string }; NewChat: { group?: boolean } | undefined; Person: { id: string }; Requests: undefined; Qr: undefined; Notices: undefined;
  NewCall: undefined; Calls: undefined; Stories: undefined; Search: undefined; Salon: { id: string; name: string; community: string }; AiVoice: undefined; StoryNew: undefined; StoryView: { user: string }; Community: { id: string }; CommunityNew: undefined; CommunityManage: { id: string };
  Settings: { page: string }; EditProfile: undefined; Plans: undefined; Admin: undefined; Forward: { ids: string[]; from: string }; Lists: undefined; BroadcastList: { id: string };
};
export type S<K extends keyof Routes> = NativeStackScreenProps<Routes, K>;
/** Onglet demandé depuis un autre écran. */
export const goTab = { set: (_: string) => {} };
export const nav = createNavigationContainerRef<Routes>();
export const useNav = () => useNavigation<NativeStackNavigationProp<Routes>>();
