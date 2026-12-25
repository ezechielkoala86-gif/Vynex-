import { supabase } from './supabase';

export const BASE = process.env.EXPO_PUBLIC_API_URL?.replace(/\/$/, '');

// AbortSignal.timeout n'existe pas dans le moteur de l'app
const timeout = (ms: number) => { const a = new AbortController(); setTimeout(() => a.abort(), ms); return a.signal; };
/** Appelle le serveur Vynex avec la session en cours. */
export async function api<T>(method: 'GET' | 'POST' | 'DELETE', path: string, body?: object, ms = 20_000): Promise<T> {
  if (!BASE) throw new Error('Serveur Vynex non configuré.');
  const { data } = await supabase.auth.getSession();
  let r: Response;
  try {
    r = await fetch(BASE + path, { method, signal: timeout(ms), headers: { apikey: process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ?? '', 'Content-Type': 'application/json', Authorization: `Bearer ${data.session?.access_token ?? ''}` }, body: body && JSON.stringify(body) });
  } catch { throw new Error('Connexion impossible. Vérifiez votre réseau.'); }
  const json = await r.json().catch(() => null);
  if (!r.ok) throw new Error(typeof json?.message === 'string' ? json.message : 'Erreur du serveur. Réessayez dans un instant.');
  return json as T;
}
