import { AsYouType, parsePhoneNumberFromString, type CountryCode } from 'libphonenumber-js/min';
export const nameError = (v: string) => (v.trim().length < 2 ? 'Entrez au moins 2 lettres.' : '');
export const cleanUsername = (v: string) => v.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9_.]/g, '').slice(0, 24);
export const usernameError = (v: string) => (/^[a-z0-9_.]{3,24}$/.test(v) ? '' : '3 à 24 caractères : lettres, chiffres, point ou _.');

/** Numéro international de n'importe quel pays, ou null. Le zéro du début est retiré là où il ne fait pas partie du numéro (France), gardé ailleurs (Côte d'Ivoire). */
export function phoneE164(v: string, iso = 'BF'): string | null {
  const p = parsePhoneNumberFromString(v.trim().replace(/^00/, '+'), iso as CountryCode); return p?.isPossible() ? p.number : null;
}
/** Pays d'un numéro tapé avec son indicatif. */
export const phoneIso = (v: string): string | undefined => { const s = v.trim().replace(/^00/, '+'); if (s[0] !== '+') return undefined; const t = new AsYouType(); t.input(s); return t.getCountry(); };
export const phonePretty = (e164: string) => {
  const x = parsePhoneNumberFromString(e164[0] === '+' ? e164 : `+${e164}`)?.formatInternational() ?? e164;
  // En arabe, sans ces marques invisibles, les groupes de chiffres s'afficheraient dans l'ordre inverse
  return globalThis.__rtl ? `\u202a${x}\u202c` : x;
};
export const typeDate = (v: string) => { const d = v.replace(/\D/g, '').slice(0, 8); return [d.slice(0, 2), d.slice(2, 4), d.slice(4)].filter(Boolean).join('/'); };
/** JJ/MM/AAAA vers AAAA-MM-JJ, en refusant les dates impossibles et les moins de 13 ans. */
export function birthDate(v: string, today = new Date()): { iso?: string; error?: string } {
  const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(v);
  if (!m) return { error: 'Écrivez la date sous la forme JJ/MM/AAAA.' };
  const [d, mo, y] = [Number(m[1]), Number(m[2]), Number(m[3])], t = new Date(Date.UTC(y, mo - 1, d));
  if (t.getUTCDate() !== d || t.getUTCMonth() !== mo - 1 || y < 1900 || t.getTime() > today.getTime()) return { error: "Cette date n'existe pas." };
  const age = today.getFullYear() - y - (today.getMonth() + 1 < mo || (today.getMonth() + 1 === mo && today.getDate() < d) ? 1 : 0);
  return age < 13 ? { error: 'Vynex est réservé aux personnes de 13 ans et plus.' } : { iso: `${m[3]}-${m[2]}-${m[1]}` };
}

const MESSAGES: Record<string, string> = {
  phone_provider_disabled: 'L\'inscription par numéro n\'est pas activée.', otp_expired: 'Code incorrect ou expiré. Demandez-en un nouveau.', otp_disabled: 'Les inscriptions sont fermées pour le moment.', signup_disabled: 'Les inscriptions sont fermées pour le moment.',
  mfa_verification_failed: 'Code incorrect. Attendez le suivant et réessayez.', mfa_challenge_expired: 'Code expiré. Réessayez.', user_banned: 'Ce compte est suspendu.', validation_failed: 'Ce numéro n\'est pas accepté. Vérifiez-le.',
  over_sms_send_rate_limit: 'Trop de codes demandés. Attendez une minute, puis réessayez.', over_request_rate_limit: 'Trop d\'essais. Attendez quelques minutes.',
  sms_send_failed: 'Le SMS n\'est pas parti. Vérifiez le numéro et le pays. L\'envoi n\'est peut-être pas encore ouvert vers ce pays.',
};
export function authMessage(e: unknown): string {
  const x = e as { code?: string; name?: string; message?: string; status?: number };
  // Compte Twilio en essai : seuls les numéros déclarés chez Twilio reçoivent un code. Autant le dire clairement
  if (/unverified|trial account/i.test(x?.message ?? '')) return 'Vynex est encore en période d\'essai : les codes n\'arrivent qu\'aux numéros autorisés par le responsable. Demandez-lui d\'ajouter le vôtre.';
  if (x?.code && MESSAGES[x.code]) return MESSAGES[x.code];
  if (x?.status === 0 || /network|fetch|abort/i.test(`${x?.name} ${x?.message}`)) return 'Connexion impossible. Vérifiez votre réseau.';
  return 'Une erreur est survenue. Réessayez dans un instant.';
}
