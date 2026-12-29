import 'react-native-url-polyfill/auto';
import { createClient, type Session } from '@supabase/supabase-js';
import * as SecureStore from 'expo-secure-store';
import { AppState } from 'react-native';
import { chunkedStore } from './chunkedStore';
import { clear, doubt, fresh, heard, loaded, measured, onBack, rankOf, turn } from './reseau';

const url = process.env.EXPO_PUBLIC_SUPABASE_URL, key = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY, vault = chunkedStore(SecureStore), KEY = 'vynex.session';
export const configured = !!url && !!key;
const WAITING = 'Network request failed: session en cours de renouvellement';
/** Rend le tour quand la réponse est lue en entier : sur une connexion lente, c'est la lecture qui prend du temps. */
function whenRead(r: Response, end: () => void): Response {
  if (r.status === 204 || r.status === 304) { end(); return r; }
  for (const k of ['text', 'json', 'arrayBuffer', 'blob'] as const) { const read = r[k].bind(r) as () => Promise<never>; try { r[k] = (() => read().finally(end)) as never; } catch { end(); } }
  return r;
}
/** Un réseau qui ne répond plus ne doit jamais bloquer l'app : chaque demande a une limite de temps. Celles qui peuvent attendre laissent passer les messages. */
const patient: typeof fetch = async (input, init) => {
  const u = String((input as Request).url ?? input), s = init?.signal, slow = /\/storage\/v1\/object\/(?!sign|list)/.test(u), rank = rankOf(u), end = rank ? await turn(rank, s) : () => {};
  const a = new AbortController(), stop = () => a.abort(), at = Date.now();
  if (s?.aborted) stop(); else s?.addEventListener('abort', stop);
  let late = false; const t = setTimeout(() => { late = true; stop(); }, slow ? 180_000 : 30_000);
  const ask = slow ? undefined : setTimeout(() => doubt(at), 15_000); if (slow) loaded(true);
  try {
    const r = await fetch(input, { ...init, signal: a.signal }); if (!slow && /\/rest\/v1\//.test(u)) measured(Date.now() - at); else heard();
    if (init?.method === 'HEAD') { end(); return r; }
    return rank ? whenRead(r, end) : r;
  } catch (e) { end(); if (late) { measured(6000, true); fresh(); } throw e; } finally { clearTimeout(t); clearTimeout(ask); if (slow) loaded(false); s?.removeEventListener('abort', stop); }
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
  realtime: { timeout: 40_000 }, // dix secondes d'origine : trop court en 2G, la liaison directe recommençait sans fin
});
// Le réseau revient : la liaison directe repart tout de suite, sans attendre son prochain essai
onBack(async () => {
  const r = supabase.realtime; if (AppState.currentState !== 'active') return; await clear(6000); if (!r.isConnected()) return r.connect(); // un message qui attend passe d'abord
  // Elle se croit peut-être encore reliée : sans réponse à ce signe de vie en huit secondes, elle se rouvre
  void r.sendHeartbeat(); setTimeout(() => { if (r.isConnected() && r.pendingHeartbeatRef) void r.sendHeartbeat(); }, 8000);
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

