import { AsYouType, parsePhoneNumberFromString, type CountryCode } from 'libphonenumber-js/min';
export const nameError = (v: string) => (v.trim().length < 2 ? 'Entrez au moins 2 lettres.' : '');
export const emailError = (v: string) => (/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v.trim()) ? '' : 'Adresse e-mail incorrecte.');
export const passwordError = (v: string) => (v.length < 8 ? '8 caractères au minimum.' : !/\p{L}/u.test(v) || !/\d/.test(v) ? 'Mettez au moins une lettre et un chiffre.' : '');
export const cleanUsername = (v: string) => v.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9_.]/g, '').slice(0, 24);
export const usernameError = (v: string) => (/^[a-z0-9_.]{3,24}$/.test(v) ? '' : '3 à 24 caractères : lettres, chiffres, point ou _.');

/** Numéro international de n'importe quel pays, ou null. Le zéro du début est retiré là où il ne fait pas partie du numéro (France), gardé ailleurs (Côte d'Ivoire). */
export function phoneE164(v: string, iso = 'BF'): string | null {
  const p = parsePhoneNumberFromString(v.trim().replace(/^00/, '+'), iso as CountryCode); return p?.isPossible() ? p.number : null;
}
/** Pays d'un numéro tapé avec son indicatif. */
export const phoneIso = (v: string): string | undefined => { const s = v.trim().replace(/^00/, '+'); if (s[0] !== '+') return undefined; const t = new AsYouType(); t.input(s); return t.getCountry(); };
export const phonePretty = (e164: string) => parsePhoneNumberFromString(e164[0] === '+' ? e164 : `+${e164}`)?.formatInternational() ?? e164;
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
  invalid_credentials: 'E-mail ou mot de passe incorrect.', email_not_confirmed: 'Cet e-mail n\'est pas encore confirmé. Touchez le lien reçu, puis réessayez.', email_address_not_authorized: 'Vynex ne peut pas encore envoyer d\'e-mail à cette adresse. Le responsable doit configurer l\'envoi.', email_address_invalid: 'Cette adresse e-mail n\'est pas acceptée.', phone_provider_disabled: 'La connexion par numéro n\'est pas activée.', user_already_exists: 'Un compte existe déjà avec cette adresse.', email_exists: 'Un compte existe déjà avec cette adresse.',
  otp_expired: 'Code incorrect ou expiré. Demandez-en un nouveau.', otp_disabled: 'Aucun compte avec ce numéro. Créez un compte avec votre e-mail.', mfa_verification_failed: 'Code incorrect. Attendez le suivant et réessayez.', mfa_challenge_expired: 'Code expiré. Réessayez.', weak_password: 'Mot de passe trop facile à deviner.', same_password: 'Choisissez un mot de passe différent de l\'ancien.', user_banned: 'Ce compte est suspendu.',
  over_email_send_rate_limit: 'Trop d\'e-mails envoyés. Attendez quelques minutes.', over_sms_send_rate_limit: 'Trop de SMS envoyés. Attendez quelques minutes.', over_request_rate_limit: 'Trop d\'essais. Attendez quelques minutes.',
  sms_send_failed: 'Le SMS n\'est pas parti. Vérifiez le numéro et le pays. L\'envoi n\'est peut-être pas encore ouvert vers ce pays.', signup_disabled: 'Les inscriptions sont fermées pour le moment.', email_provider_disabled: 'La connexion par e-mail n\'est pas activée.',
};
export type AuthField = '' | 'email' | 'password' | 'phone' | 'code';
const FIELD: Record<string, AuthField> = { invalid_credentials: 'password', weak_password: 'password', same_password: 'password', user_already_exists: 'email', email_exists: 'email', email_address_not_authorized: 'email', email_address_invalid: 'email', otp_expired: 'code', mfa_verification_failed: 'code', mfa_challenge_expired: 'code', otp_disabled: 'phone', sms_send_failed: 'phone' };
/** Champ sous lequel montrer l'erreur ; vide pour une panne générale. */
export const authField = (e: unknown): AuthField => FIELD[(e as { code?: string })?.code ?? ''] ?? '';
export function authMessage(e: unknown): string {
  const x = e as { code?: string; name?: string; message?: string; status?: number };
  if (x?.code && MESSAGES[x.code]) return MESSAGES[x.code];
  if (x?.status === 0 || /network|fetch|abort/i.test(`${x?.name} ${x?.message}`)) return 'Connexion impossible. Vérifiez votre réseau.';
  return 'Une erreur est survenue. Réessayez dans un instant.';
}
