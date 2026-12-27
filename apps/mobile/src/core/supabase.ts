import 'react-native-url-polyfill/auto';
import { createClient, type Session } from '@supabase/supabase-js';
import * as SecureStore from 'expo-secure-store';
import { AppState } from 'react-native';
import { chunkedStore } from './chunkedStore';

const url = process.env.EXPO_PUBLIC_SUPABASE_URL, key = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY, vault = chunkedStore(SecureStore), KEY = 'vynex.session';
export const configured = !!url && !!key;
const WAITING = 'Network request failed: session en cours de renouvellement';
/** Un réseau qui ne répond plus ne doit jamais bloquer l'app : chaque demande a une limite de temps. */
const patient: typeof fetch = (input, init) => {
  const a = new AbortController(), s = init?.signal, slow = /\/storage\/v1\/object\/(?!sign|list)/.test(String((input as Request).url ?? input)), stop = () => a.abort();
  if (s?.aborted) stop(); else s?.addEventListener('abort', stop);
  const t = setTimeout(stop, slow ? 180_000 : 30_000);
  return fetch(input, { ...init, signal: a.signal }).finally(() => { clearTimeout(t); s?.removeEventListener('abort', stop); });
};
/** Renouvellement de session pendant une coupure : on réessaie toutes les 2 secondes, sinon Supabase espace ses essais et l'app reste muette longtemps après le retour du réseau. */
const steady: typeof fetch = async (input, init) => {
  // Session pas encore renouvelée : Supabase enverrait la demande sans elle, et le serveur la refuserait. On la traite comme une coupure, elle sera refaite
  if (/\/(rest|storage|functions)\/v1\//.test(String((input as Request).url ?? input)) && new Headers(init?.headers).get('Authorization') === `Bearer ${key}` && (await savedSession())) throw new TypeError(WAITING);
  const renew = /\/auth\/v1\/token\?grant_type=refresh_token/.test(String((input as Request).url ?? input)), end = Date.now() + 25_000;
  for (;;) try { return await patient(input, init); } catch (e) { if (!renew || init?.signal?.aborted || Date.now() > end) throw e; await new Promise((r) => setTimeout(r, 2000)); }
};
export const supabase = createClient(url || 'https://a-configurer.supabase.co', key || 'a-configurer', {
  global: { fetch: steady },
  auth: { storage: vault, storageKey: KEY, persistSession: true, autoRefreshToken: true, detectSessionInUrl: false, flowType: 'pkce' },
});
/** Session gardée dans le téléphone, lue sans passer par internet. */
export async function savedSession(): Promise<Session | null> { try { const s = JSON.parse((await vault.getItem(KEY)) ?? 'null') as Session | null; return s?.user?.id && s.refresh_token ? s : null; } catch { return null; } }
/** Jeton à joindre aux demandes faites sans Supabase. Lève une coupure s'il est encore en cours de renouvellement. */
export async function token(): Promise<string> {
  const t = (await supabase.auth.getSession()).data.session?.access_token;
  if (!t && (await savedSession())) throw new TypeError(WAITING);
  return t ?? '';
}
// Le jeton ne se renouvelle que lorsque l'app est visible : moins de batterie
AppState.addEventListener('change', (s) => { if (s === 'active') void supabase.auth.startAutoRefresh(); else void supabase.auth.stopAutoRefresh(); });

