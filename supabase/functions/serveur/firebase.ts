// Alertes par Firebase : lit la clé du compte de service, un secret Supabase, puis demande à Google un accès d'une heure.
import { importPKCS8, SignJWT } from 'npm:jose@5';
export type Sa = { project_id: string; client_email: string; private_key: string; token_uri?: string };
/** Clé collée depuis un téléphone : accolade oubliée ou guillemets changés, les trois champs sont retrouvés quand même. Le journal dit ce qui manque, jamais les valeurs. */
export const sa = (): Sa | null => {
  const t = (Deno.env.get('FIREBASE_SERVICE_ACCOUNT') ?? '').replace(/[\u201c\u201d\u00ab\u00bb]/g, '"'), get = (k: string) => new RegExp('"' + k + '"\\s*:\\s*"([^"]+)"').exec(t)?.[1]?.trim() ?? '';
  const a = { project_id: get('project_id'), client_email: get('client_email'), private_key: get('private_key').replace(/\\n/g, '\n') };
  const miss = [!a.project_id && 'project_id', !a.client_email && 'client_email', !/BEGIN PRIVATE KEY[\s\S]+END PRIVATE KEY/.test(a.private_key) && 'private_key'].filter(Boolean);
  if (t && miss.length) console.log('Firebase, il manque :', miss.join(', '), '; longueur du texte :', t.length);
  return miss.length ? null : a;
};
let bearer = { v: '', until: 0 };
export async function google(a: Sa) {
  if (bearer.until > Date.now()) return bearer.v;
  const aud = 'https://oauth2.googleapis.com/token', key = await importPKCS8(a.private_key.replace(/\\n/g, '\n'), 'RS256');
  const jwt = await new SignJWT({ scope: 'https://www.googleapis.com/auth/firebase.messaging' }).setProtectedHeader({ alg: 'RS256' }).setIssuer(a.client_email).setAudience(aud).setIssuedAt().setExpirationTime('1h').sign(key);
  const r = await fetch(aud, { method: 'POST', body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: jwt }), signal: AbortSignal.timeout(8000) }), j = await r.json();
  if (!j.access_token) throw new Error('Firebase refuse la clé : ' + r.status);
  bearer = { v: j.access_token, until: Date.now() + 50 * 60_000 }; return bearer.v;
}
