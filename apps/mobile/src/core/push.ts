import Constants from 'expo-constants';
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import { supabase } from './supabase';

// App ouverte : bannière pour les messages. Pour un appel, l'écran d'appel s'affiche déjà.
Notifications.setNotificationHandler({
  handleNotification: async (n) => { const show = n.request.content.data?.kind === 'message'; return { shouldPlaySound: false, shouldSetBadge: false, shouldShowBanner: show, shouldShowList: show }; },
});

let current = '';
/** À la déconnexion, ce téléphone ne doit plus sonner pour ce compte. */
export async function unregisterPush() {
  if (current) await supabase.from('device_tokens').delete().eq('token', current);
  current = '';
}

export async function registerPush() {
  try {
    // Le son des messages est joué par l'app, selon les réglages
    if (Platform.OS === 'android') await Notifications.setNotificationChannelAsync('messages', { name: 'Messages', importance: Notifications.AndroidImportance.HIGH, sound: null });
    if (Platform.OS === 'android')
      await Notifications.setNotificationChannelAsync('appels', {
        name: 'Appels entrants', importance: Notifications.AndroidImportance.MAX, sound: 'sonnerie.wav',
        vibrationPattern: [0, 500, 300, 500, 300, 500], lockscreenVisibility: Notifications.AndroidNotificationVisibility.PUBLIC,
      });
    await Notifications.setNotificationCategoryAsync('appel', [
      { identifier: 'accepter', buttonTitle: 'Accepter', options: { opensAppToForeground: true } },
      { identifier: 'refuser', buttonTitle: 'Refuser', options: { opensAppToForeground: true, isDestructive: true } },
    ]);
    if (!Device.isDevice || !(await Notifications.requestPermissionsAsync()).granted) return;
    const projectId = Constants.expoConfig?.extra?.eas?.projectId;
    const { data: token } = await Notifications.getExpoPushTokenAsync({ projectId });
    const { data } = await supabase.auth.getSession();
    if (!data.session) return;
    current = token;
    await supabase.from('device_tokens').upsert({ token, user_id: data.session.user.id, platform: Platform.OS, updated_at: new Date().toISOString() });
  } catch (e) {
    console.warn('Notifications indisponibles', e);
  }
}
