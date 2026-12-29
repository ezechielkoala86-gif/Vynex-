import { dit } from './erreurs';
import { heard, loaded } from './reseau';
import { token } from './supabase';

export const BASE = process.env.EXPO_PUBLIC_API_URL?.replace(/\/$/, '');

// AbortSignal.timeout n'existe pas dans le moteur de l'app
const timeout = (ms: number) => { const a = new AbortController(); setTimeout(() => a.abort(), ms); return a.signal; };
/** Appelle le serveur Vynex avec la session en cours. */
export async function api<T>(method: 'GET' | 'POST' | 'DELETE', path: string, body?: object, ms = 45_000): Promise<T> {
  if (!BASE) throw new Error('Serveur Vynex non configuré.');
  let r: Response, t: string;
  try { t = await token(); } catch { throw new Error('Connexion impossible. Vérifiez votre réseau.'); }
  const sent = body && JSON.stringify(body), big = (sent?.length ?? 0) > 40_000; if (big) loaded(true); // une photo pour l'IA, par exemple
  try {
    r = await fetch(BASE + path, { method, signal: timeout(ms), headers: { apikey: process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ?? '', 'Content-Type': 'application/json', Authorization: `Bearer ${t}` }, body: sent }); heard();
  } catch { throw new Error('Connexion impossible. Vérifiez votre réseau.'); } finally { if (big) loaded(false); }
  const json = await r.json().catch(() => null);
  if (!r.ok) throw new Error(typeof json?.message === 'string' ? dit(json.message) : 'Erreur du serveur. Réessayez dans un instant.');
  return json as T;
}
