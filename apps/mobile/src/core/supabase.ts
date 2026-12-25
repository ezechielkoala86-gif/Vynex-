import 'react-native-url-polyfill/auto';
import { createClient, type Session } from '@supabase/supabase-js';
import * as SecureStore from 'expo-secure-store';
import { AppState } from 'react-native';
import { chunkedStore } from './chunkedStore';

const url = process.env.EXPO_PUBLIC_SUPABASE_URL, key = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY, vault = chunkedStore(SecureStore), KEY = 'vynex.session';
export const configured = !!url && !!key;
/** Un réseau qui ne répond plus ne doit jamais bloquer l'app : chaque demande a une limite de temps. */
const patient: typeof fetch = (input, init) => {
  const a = new AbortController(), s = init?.signal, slow = /\/storage\/v1\/object\/(?!sign|list)/.test(String((input as Request).url ?? input)), stop = () => a.abort();
  if (s?.aborted) stop(); else s?.addEventListener('abort', stop);
  const t = setTimeout(stop, slow ? 120_000 : 15_000);
  return fetch(input, { ...init, signal: a.signal }).finally(() => { clearTimeout(t); s?.removeEventListener('abort', stop); });
};
export const supabase = createClient(url || 'https://a-configurer.supabase.co', key || 'a-configurer', {
  global: { fetch: patient },
  auth: { storage: vault, storageKey: KEY, persistSession: true, autoRefreshToken: true, detectSessionInUrl: false, flowType: 'pkce' },
});
/** Session gardée dans le téléphone, lue sans passer par internet. */
export async function savedSession(): Promise<Session | null> { try { const s = JSON.parse((await vault.getItem(KEY)) ?? 'null') as Session | null; return s?.user?.id && s.refresh_token ? s : null; } catch { return null; } }
// Le jeton ne se renouvelle que lorsque l'app est visible : moins de batterie
AppState.addEventListener('change', (s) => { if (s === 'active') void supabase.auth.startAutoRefresh(); else void supabase.auth.stopAutoRefresh(); });

/** Quelles connexions sont activées dans Supabase ? On n'affiche que celles-là. */
export async function enabledProviders(): Promise<{ google: boolean; apple: boolean; phone: boolean }> {
  const r = await fetch(`${url}/auth/v1/settings`, { headers: { apikey: key! } });
  const { external } = await r.json();
  return { google: !!external?.google, apple: !!external?.apple, phone: !!external?.phone };
}
