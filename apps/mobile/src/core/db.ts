import { QueryClient, useQuery } from '@tanstack/react-query';
import { fetchProfiles, type Profile } from './profiles';
import { kept } from './pic';
import { supabase } from './supabase';

export const client = new QueryClient({ defaultOptions: { queries: { staleTime: 30_000, retry: 2 } } });
/** Redemande seulement ce qui a vieilli ou échoué. Évite de tout charger deux fois à l'ouverture. */
export const refreshOld = (keys?: string[], ms = 15_000) => client.invalidateQueries({ predicate: (q) => (!keys || keys.includes(String(q.queryKey[0]))) && q.state.fetchStatus !== 'fetching' && (q.state.status === 'error' || Date.now() - q.state.dataUpdatedAt > ms) });
/** Relit ces données en arrière-plan. L'action est déjà faite : on ne fait pas attendre la personne. */
export const reload = async (...keys: string[]) => { for (const k of keys) void client.invalidateQueries({ queryKey: [k] }); };
/** L'écran change tout de suite, le serveur suit. S'il refuse, l'écran revient comme avant et l'erreur s'affiche. */
export async function quick(changes: [key: unknown[], change: (d: any) => unknown][], run: () => Promise<unknown>, ...after: string[]) {
  await Promise.all(changes.map(([k]) => client.cancelQueries({ queryKey: k }))); const old = changes.flatMap(([k]) => client.getQueriesData({ queryKey: k }));
  for (const [k, f] of changes) client.setQueriesData({ queryKey: k }, (d: unknown) => (d === undefined || d === null ? d : f(d)));
  try { return await run(); } catch (e) { for (const [k, d] of old) client.setQueryData(k, d); throw e; } finally { for (const [k] of changes) void client.invalidateQueries({ queryKey: k }); void reload(...after); }
}
/** Appelle une fonction de la base et lève son erreur. */
export async function rpc<T = unknown>(fn: string, args?: object): Promise<T> { const { data, error } = await supabase.rpc(fn, args); if (error) throw error; return data as T; }
export function ok<T>(r: { data: T; error: unknown }): NonNullable<T> { if (r.error) throw r.error; return r.data as NonNullable<T>; }

const links = new Map<string, { url: string; until: number }>();
/** Lien temporaire vers un fichier privé, gardé en mémoire moins d'une heure. */
export async function link(bucket: 'attachments' | 'stories' | 'avatars' | 'ia', path: string): Promise<string> {
  const k = bucket + path, old = links.get(k);
  if (old && old.until > Date.now()) return old.url;
  const url = ok(await supabase.storage.from(bucket).createSignedUrl(path, 3600)).signedUrl;
  links.set(k, { url, until: Date.now() + 3_000_000 });
  return url;
}
export const useLink = (bucket: 'attachments' | 'stories' | 'avatars' | 'ia', path?: string | null, on = true) => useQuery({ queryKey: ['link', bucket, path], enabled: !!path && on, staleTime: 2_900_000, retry: 4, queryFn: () => link(bucket, path!) });
/** Photo privée : lue sur le téléphone si elle y est déjà, sinon demandée au serveur. */
export const usePicture = (bucket: 'attachments' | 'stories' | 'avatars' | 'ia', path?: string | null, on = true) => useQuery({ queryKey: ['pic', bucket, path], enabled: !!path && on, staleTime: 2_900_000, retry: 4, queryFn: async () => (await kept(bucket, path!)) ?? link(bucket, path!) });
/** Profils déjà vus sur un autre écran : le nom et la photo s'affichent sans attendre. */
export function known(ids: string[]): Map<string, Profile> | undefined {
  const maps = client.getQueriesData<Map<string, Profile>>({ queryKey: ['people'] }).map(([, d]) => d), friends = client.getQueryData<Profile[]>(['friends']), out = new Map<string, Profile>();
  for (const id of ids) { const p = maps.find((m) => m instanceof Map && m.get(id)?.username)?.get(id) ?? friends?.find((f) => f.id === id); if (!p) return undefined; out.set(id, p); }
  return out;
}
/** Profils demandés par plusieurs écrans : une entrée par personne. */
export const usePeople = (ids: string[]) => { const list = [...new Set(ids.filter(Boolean))].sort(); return useQuery({ queryKey: ['people', list.join()], enabled: !!list.length, staleTime: 60_000, placeholderData: (x) => known(list) ?? x, queryFn: () => fetchProfiles(list) }); };
export const usePerson = (id?: string | null): Profile | undefined => usePeople(id ? [id] : []).data?.get(id ?? '');
