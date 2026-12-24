export const emailError = (v: string) => (/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v.trim()) ? '' : 'Adresse e-mail incorrecte.');
export const passwordError = (v: string) => (v.length < 8 ? '8 caractères au minimum.' : !/\p{L}/u.test(v) || !/\d/.test(v) ? 'Mets au moins une lettre et un chiffre.' : '');
export const cleanUsername = (v: string) => v.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9_.]/g, '').slice(0, 24);
export const usernameError = (v: string) => (/^[a-z0-9_.]{3,24}$/.test(v) ? '' : '3 à 24 caractères : lettres, chiffres, point ou _.');

/** « 70 12 34 56 » devient +22670123456. L'indicatif du Burkina Faso est ajouté aux numéros de 8 chiffres. */
export function phoneE164(v: string): string | null {
  const s = v.replace(/[\s.()-]/g, '').replace(/^00/, '+'), full = /^\d{8}$/.test(s) ? '+226' + s : s;
  return /^\+[1-9]\d{7,14}$/.test(full) ? full : null;
}
export const typeDate = (v: string) => { const d = v.replace(/\D/g, '').slice(0, 8); return [d.slice(0, 2), d.slice(2, 4), d.slice(4)].filter(Boolean).join('/'); };
/** JJ/MM/AAAA vers AAAA-MM-JJ, en refusant les dates impossibles et les moins de 13 ans. */
export function birthDate(v: string, today = new Date()): { iso?: string; error?: string } {
  const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(v);
  if (!m) return { error: 'Écris ta date sous la forme JJ/MM/AAAA.' };
  const [d, mo, y] = [Number(m[1]), Number(m[2]), Number(m[3])], t = new Date(Date.UTC(y, mo - 1, d));
  if (t.getUTCDate() !== d || t.getUTCMonth() !== mo - 1 || y < 1900 || t.getTime() > today.getTime()) return { error: "Cette date n'existe pas." };
  const age = today.getFullYear() - y - (today.getMonth() + 1 < mo || (today.getMonth() + 1 === mo && today.getDate() < d) ? 1 : 0);
  return age < 13 ? { error: 'Vynex est réservé aux personnes de 13 ans et plus.' } : { iso: `${m[3]}-${m[2]}-${m[1]}` };
}

const MESSAGES: Record<string, string> = {
  invalid_credentials: 'E-mail ou mot de passe incorrect, ou compte pas encore créé.', email_not_confirmed: 'Ton e-mail n\'est pas encore confirmé. Touche le lien reçu, puis réessaie.', email_address_not_authorized: 'Pendant les essais, seule l\'adresse du compte Supabase peut recevoir l\'e-mail.', phone_provider_disabled: 'L\'inscription par téléphone n\'est pas encore activée.', user_already_exists: 'Un compte existe déjà avec cette adresse.', email_exists: 'Un compte existe déjà avec cette adresse.',
  otp_expired: 'Code incorrect ou expiré. Demandes-en un nouveau.', weak_password: 'Mot de passe trop facile à deviner.', same_password: 'Choisis un mot de passe différent de l\'ancien.', user_banned: 'Ce compte est suspendu.',
  over_email_send_rate_limit: 'Trop d\'e-mails envoyés. Attends quelques minutes.', over_sms_send_rate_limit: 'Trop de SMS envoyés. Attends quelques minutes.', over_request_rate_limit: 'Trop d\'essais. Attends quelques minutes.',
  sms_send_failed: 'Le SMS n\'est pas parti. Vérifie le numéro.', signup_disabled: 'Les inscriptions sont fermées pour le moment.',
};
export function authMessage(e: unknown): string {
  const x = e as { code?: string; name?: string; message?: string; status?: number };
  if (x?.code && MESSAGES[x.code]) return MESSAGES[x.code];
  if (x?.status === 0 || /network|fetch/i.test(`${x?.name} ${x?.message}`)) return 'Connexion impossible. Vérifie ton réseau.';
  return 'Une erreur est survenue. Réessaie dans un instant.';
}
