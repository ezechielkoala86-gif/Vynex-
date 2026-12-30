import { majuscules } from './langue';
import { kept } from './pic';
import { supabase } from './supabase';

export type Profile = { id: string; name: string; username: string | null; avatar_url: string | null; bio: string | null; is_friend: boolean; cover_path?: string | null; phone?: string | null; presence?: string | null; status_text?: string | null; last_seen_at?: string | null; plus?: boolean };
type Row = Omit<Profile, 'avatar_url'> & { avatar_path: string | null };
const FIELDS = 'id, name, username, avatar_path, bio, is_friend, cover_path, phone, presence, status_text, last_seen_at, plus';
const signed = new Map<string, { url: string; until: number }>();

/** Les photos sont privées : on demande des liens valables une heure, gardés en mémoire. */
export async function withPhotos(rows: Row[]): Promise<Profile[]> {
  const now = Date.now(), need = [...new Set(rows.flatMap((r) => (r.avatar_path && (signed.get(r.avatar_path)?.until ?? 0) < now ? [r.avatar_path] : [])))];
  await Promise.all(need.map(async (p) => { const url = await kept('avatars', p); if (url) signed.set(p, { url, until: now + 3_000_000 }); }));
  const ask = need.filter((p) => (signed.get(p)?.until ?? 0) < now);
  if (ask.length) {
    const { data } = await supabase.storage.from('avatars').createSignedUrls(ask, 3600);
    data?.forEach((d) => { if (d.path && d.signedUrl) signed.set(d.path, { url: d.signedUrl, until: now + 3_000_000 }); });
  }
  return rows.map(({ avatar_path, ...r }) => ({ ...r, avatar_url: avatar_path ? signed.get(avatar_path)?.url ?? null : null }));
}
/** Les demandes faites au même moment par plusieurs écrans partent en une seule : moins d'allers-retours, surtout sur un réseau lent. */
let group: { ids: Set<string>; done: Promise<Map<string, Profile>> } | null = null;
function gather(ids: string[]) {
  if (!group) { const set = new Set<string>(); group = { ids: set, done: new Promise((r) => setTimeout(r, 12)).then(() => { group = null; return load([...set]); }) }; }
  for (const id of ids) group.ids.add(id);
  return group.done;
}
async function load(ids: string[]): Promise<Map<string, Profile>> {
  const out = new Map<string, Profile>();
  for (let i = 0; i < ids.length; i += 150) { // l'adresse de la demande reste courte
    const { data, error } = await supabase.from('visible_profiles').select(FIELDS).in('id', ids.slice(i, i + 150));
    if (error) throw error;
    (await withPhotos(data as Row[])).forEach((p) => out.set(p.id, p));
  }
  return out;
}
/** Chaque identifiant demandé a une entrée, même si la personne est supprimée ou nous bloque. */
export async function fetchProfiles(ids: string[]): Promise<Map<string, Profile>> {
  const unique = [...new Set(ids)]; if (!unique.length) return new Map();
  const all = await gather(unique);
  return new Map(unique.map((id) => [id, all.get(id) ?? { id, name: 'Utilisateur', username: null, avatar_url: null, bio: null, is_friend: false }]));
}
export async function fetchFriends(me: string): Promise<Profile[]> {
  const { data, error } = await supabase.from('friendships').select('a, b');
  if (error) throw error;
  const all = await fetchProfiles((data ?? []).map((f) => (f.a === me ? f.b : f.a)));
  return [...all.values()].sort((x, y) => x.name.localeCompare(y.name));
}
export async function searchProfiles(q: string): Promise<Profile[]> {
  const { data, error } = await supabase.rpc('search_profiles', { q }).select(FIELDS);
  if (error) throw error;
  return withPhotos(data as unknown as Row[]);
}

/** « En ligne » seulement si la personne le partage et si son app a donné signe de vie il y a moins de 2 minutes. */
export const isOnline = (p?: Profile) => !!p?.presence && p.presence !== 'invisible' && !!p.last_seen_at && Date.now() - Date.parse(p.last_seen_at) < 120_000;
export function seenText(p?: Profile): string {
  if (!p) return '';
  if (isOnline(p)) return ({ away: 'Absent', busy: 'Occupé', dnd: 'Ne pas déranger' } as Record<string, string>)[p.presence!] ?? 'En ligne';
  return p.last_seen_at ? `Vu ${ago(p.last_seen_at)}` : '';
}
// Écrites à la main : le calendrier intégré d'Android est lent, et une discussion affiche des dizaines d'heures
const two = (n: number) => String(n).padStart(2, '0'), DAYS = ['Dimanche', 'Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi'], MONTHS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
export const hour = (d: string | number) => { const x = new Date(d); return `${two(x.getHours())}:${two(x.getMinutes())}`; };
const days = new Map<string | number, string>(); let until = 0;
/** Retenu jusqu'à minuit : une discussion demande sans cesse le jour des mêmes messages. */
export function dayName(d: string | number): string {
  const now = Date.now(); if (now >= until || days.size > 3000) { days.clear(); const t = new Date(now); until = new Date(t.getFullYear(), t.getMonth(), t.getDate() + 1).getTime(); }
  let x = days.get(d); if (x === undefined) days.set(d, x = dayOf(d)); return x;
}
function dayOf(d: string | number): string {
  const x = new Date(d), t = new Date(), n = Math.round((new Date(t.getFullYear(), t.getMonth(), t.getDate()).getTime() - new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime()) / 864e5);
  return n <= 0 ? "Aujourd'hui" : n === 1 ? 'Hier' : n < 7 ? DAYS[x.getDay()] : `${x.getDate()}${x.getDate() === 1 ? 'er' : ''} ${MONTHS[x.getMonth()]}${x.getFullYear() === t.getFullYear() ? '' : ` ${x.getFullYear()}`}`;
}
// Dans certaines langues, les jours et les mois gardent leur majuscule
const low = (n: string) => (majuscules && n !== 'Hier' ? n : n.toLowerCase());
export const ago = (d: string) => { const n = dayName(d); return (n === "Aujourd'hui" ? '' : low(n) + ' ') + 'à ' + hour(d); };
