import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import { AppState, Platform } from 'react-native';
import { alertes, configureAlertes } from './alertes';
import { api } from './api';
import { client } from './db';
import { supabase } from './supabase';
import { usePrefs } from './theme';

const front = () => AppState.currentState === 'active';
// App à l'écran : bannière pour les messages, le son est joué par l'app. Sinon, Android fait sonner selon le canal.
Notifications.setNotificationHandler({
  handleNotification: async (n) => { const d = n.request.content.data, show = !front() || (d?.kind === 'message' && !d?.push); return { shouldPlaySound: !front(), shouldSetBadge: false, shouldShowBanner: show, shouldShowList: show }; },
});

/** Un canal Android garde son réglage pour toujours : un canal par façon de prévenir. */
export const msgChannel = () => { const { notif: n } = usePrefs.getState(); return n.silent || (!n.sound && !n.vibrate) ? 'msg-muet' : n.sound ? (usePrefs.getState().msgTone === 'tel' ? 'msg-tel' : 'msg-vynex') : 'msg-vibre'; };
let current = '';
/** Vrai si ce téléphone peut être prévenu app fermée. Le serveur s'en charge alors, inutile de sonner deux fois. */
export const pushOn = () => !!current && client.getQueryData<{ notifs?: boolean }>(['services'])?.notifs === true;
/** À la déconnexion, ce téléphone ne doit plus sonner pour ce compte. */
export async function unregisterPush() {
  if (current) await supabase.from('device_tokens').delete().eq('token', current);
  current = ''; alertes?.forget();
}
/** Demande au serveur de prévenir l'autre personne si son app est fermée. */
export async function tell(type: 'message' | 'ami' | 'fin', id: string) {
  if (client.getQueryData<{ notifs?: boolean }>(['services'])?.notifs === false) return;
  await api('POST', '/notifier', { type, id }).catch(() => {});
}
async function save(token: string) {
  const { data } = await supabase.auth.getSession(); if (!data.session || !token) return;
  const { error } = await supabase.rpc('save_device_token', { p_token: token, p_platform: Platform.OS }); if (!error) current = token;
}
async function channels() {
  const I = Notifications.AndroidImportance, set = Notifications.setNotificationChannelAsync, buzz = [0, 250, 150, 250];
  if (alertes) { configureAlertes(); for (const old of ['messages', 'msg-son', 'appels']) await Notifications.deleteNotificationChannelAsync(old).catch(() => {}); return; } // créés par le service Android
  await set('msg-vynex', { name: 'Messages', importance: I.HIGH, sound: 'message.wav', vibrationPattern: buzz });
  await set('msg-vibre', { name: 'Messages, vibration seule', importance: I.HIGH, sound: null, vibrationPattern: buzz });
  await set('msg-muet', { name: 'Messages sans son', importance: I.DEFAULT, sound: null, enableVibrate: false });
  await set('appel-audio', { name: 'Appels entrants', importance: I.MAX, sound: 'sonnerie.wav', vibrationPattern: [0, 500, 300, 500, 300, 500], lockscreenVisibility: Notifications.AndroidNotificationVisibility.PUBLIC });
  await Notifications.deleteNotificationChannelAsync('messages').catch(() => {}); // ancien canal, toujours muet
}
export async function registerPush() {
  try {
    if (Platform.OS === 'android') await channels();
    await Notifications.setNotificationCategoryAsync('appel', [
      { identifier: 'accepter', buttonTitle: 'Accepter', options: { opensAppToForeground: true } },
      { identifier: 'refuser', buttonTitle: 'Refuser', options: { opensAppToForeground: true, isDestructive: true } },
    ]);
    if (!Device.isDevice || !(await Notifications.requestPermissionsAsync()).granted) return;
    await save(String((await Notifications.getDevicePushTokenAsync()).data)); // échoue tant que Firebase n'est pas dans l'app
  } catch (e) {
    console.warn('Notifications app fermée indisponibles', e);
  }
}
export const watchPush = () => { const s = Notifications.addPushTokenListener((t) => void save(String(t.data))); return () => s.remove(); };
