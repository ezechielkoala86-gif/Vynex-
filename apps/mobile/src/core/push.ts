import Constants from 'expo-constants';
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import { supabase } from './supabase';

// App ouverte : l'écran d'appel s'affiche déjà, donc pas de bannière en double
Notifications.setNotificationHandler({
  handleNotification: async () => ({ shouldPlaySound: false, shouldSetBadge: false, shouldShowBanner: false, shouldShowList: false }),
});

let current = '';
/** À la déconnexion, ce téléphone ne doit plus sonner pour ce compte. */
export async function unregisterPush() {
  if (current) await supabase.from('device_tokens').delete().eq('token', current);
  current = '';
}

export async function registerPush() {
  try {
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
