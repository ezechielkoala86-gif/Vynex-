import 'react-native-url-polyfill/auto';
import { createClient } from '@supabase/supabase-js';
import * as SecureStore from 'expo-secure-store';
import { AppState } from 'react-native';
import { chunkedStore } from './chunkedStore';

const url = process.env.EXPO_PUBLIC_SUPABASE_URL, key = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;
export const configured = !!url && !!key;
export const supabase = createClient(url || 'https://a-configurer.supabase.co', key || 'a-configurer', {
  auth: { storage: chunkedStore(SecureStore), storageKey: 'vynex.session', persistSession: true, autoRefreshToken: true, detectSessionInUrl: false, flowType: 'pkce' },
});
// Le jeton ne se renouvelle que lorsque l'app est visible : moins de batterie
AppState.addEventListener('change', (s) => { if (s === 'active') void supabase.auth.startAutoRefresh(); else void supabase.auth.stopAutoRefresh(); });

/** Quelles connexions sont activées dans Supabase ? On n'affiche que celles-là. */
export async function enabledProviders(): Promise<{ google: boolean; apple: boolean; phone: boolean }> {
  const r = await fetch(`${url}/auth/v1/settings`, { headers: { apikey: key! } });
  const { external } = await r.json();
  return { google: !!external?.google, apple: !!external?.apple, phone: !!external?.phone };
}
