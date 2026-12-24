import { supabase } from './supabase';

export type Profile = { id: string; name: string; username: string | null; avatar_url: string | null; bio: string | null; is_friend: boolean };
type Row = Omit<Profile, 'avatar_url'> & { avatar_path: string | null };
const FIELDS = 'id, name, username, avatar_path, bio, is_friend';
const signed = new Map<string, { url: string; until: number }>();

/** Les photos sont privées : on demande des liens valables une heure, gardés en mémoire. */
export async function withPhotos(rows: Row[]): Promise<Profile[]> {
  const now = Date.now(), need = [...new Set(rows.flatMap((r) => (r.avatar_path && (signed.get(r.avatar_path)?.until ?? 0) < now ? [r.avatar_path] : [])))];
  if (need.length) {
    const { data } = await supabase.storage.from('avatars').createSignedUrls(need, 3600);
    data?.forEach((d) => { if (d.path && d.signedUrl) signed.set(d.path, { url: d.signedUrl, until: now + 3_000_000 }); });
  }
  return rows.map(({ avatar_path, ...r }) => ({ ...r, avatar_url: avatar_path ? signed.get(avatar_path)?.url ?? null : null }));
}
/** Chaque identifiant demandé a une entrée, même si la personne est supprimée ou nous bloque. */
export async function fetchProfiles(ids: string[]): Promise<Map<string, Profile>> {
  const unique = [...new Set(ids)], out = new Map<string, Profile>(unique.map((id) => [id, { id, name: 'Utilisateur', username: null, avatar_url: null, bio: null, is_friend: false }]));
  if (!unique.length) return out;
  const { data, error } = await supabase.from('visible_profiles').select(FIELDS).in('id', unique);
  if (error) throw error;
  (await withPhotos(data as Row[])).forEach((p) => out.set(p.id, p));
  return out;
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
