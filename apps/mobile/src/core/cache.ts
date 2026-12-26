import AsyncStorage from '@react-native-async-storage/async-storage';
import type { InfiniteData } from '@tanstack/react-query';
import { client } from './db';
import { forgetPics, noToken } from './pic';

/** Copie locale des discussions récentes : l'app s'ouvre tout de suite, même sans réseau, puis se met à jour. */
const KEY = 'vynex.cache', KEEP = ['inbox', 'people', 'friends', 'conv', 'msgs', 'stories', 'requests', 'notices', 'suggestions', 'communities', 'calls', 'plans', 'role', 'ai-models', 'ai-chats', 'services', 'privacy', 'community'], MAX = 1_200_000;
type Entry = [key: unknown[], data: unknown];
const pack = (k: string, v: unknown) => (v instanceof Map ? { __map: [...v] } : k === 'avatar_url' && typeof v === 'string' ? noToken(v) : v);
const open = (_: string, v: unknown) => (v && typeof v === 'object' && '__map' in v ? new Map((v as { __map: [string, unknown][] }).__map) : v);
let owner = '', timer: ReturnType<typeof setTimeout> | undefined;

function collect(): Entry[] {
  const all = client.getQueryCache().getAll().filter((q) => KEEP.includes(String(q.queryKey[0])) && q.state.data !== undefined).sort((a, b) => b.state.dataUpdatedAt - a.state.dataUpdatedAt);
  let chats = 0, groups = 0;
  return all.flatMap((q): Entry[] => {
    const k = q.queryKey as unknown[], d = q.state.data;
    if (k[0] === 'people') return groups++ < 20 && d instanceof Map ? [[k, new Map([...d].map(([id, p]) => [id, { ...p, avatar_url: p.avatar_url && noToken(p.avatar_url), last_seen_at: null }]))]] : []; // photo relue sur le téléphone
    if (k[0] === 'friends') return Array.isArray(d) ? [[k, d.map((p) => ({ ...p, avatar_url: p.avatar_url && noToken(p.avatar_url), last_seen_at: null }))]] : [];
    if (k[0] === 'msgs') { const i = d as InfiniteData<unknown>; return chats++ < 10 && i?.pages ? [[k, { pages: i.pages.slice(0, 1), pageParams: i.pageParams.slice(0, 1) }]] : []; }
    if (k[0] === 'communities') return k[1] ? [] : [[k, d]]; // pas les recherches
    if (k[0] === 'ai-chats') return Array.isArray(d) ? [[k, d.slice(0, 15)]] : [];
    return [[k, d]];
  });
}
async function save() {
  if (!owner) return;
  const list = collect(); let s = JSON.stringify({ owner, list }, pack);
  if (s.length > MAX) s = JSON.stringify({ owner, list }, (k, v) => (k === 'thumb' ? undefined : pack(k, v))); // les aperçus reviendront avec le réseau
  if (s.length > MAX) s = JSON.stringify({ owner, list: list.filter(([k]) => k[0] !== 'msgs') }, pack);
  if (s.length <= MAX) await AsyncStorage.setItem(KEY, s).catch(() => {});
}
client.getQueryCache().subscribe((e) => { if (!owner || timer || e.type !== 'updated' || e.action.type !== 'success' || !KEEP.includes(String(e.query.queryKey[0]))) return; timer = setTimeout(() => { timer = undefined; void save(); }, 4000); });

/** Le compte est prêt : on garde désormais ses données. */
export const keepFor = (id: string) => { owner = id; };
/** Lit la copie de ce compte. Renvoie faux si elle appartient à un autre, ou n'existe pas. */
export async function restore(id: string): Promise<(() => void) | null> {
  try {
    const c = JSON.parse((await AsyncStorage.getItem(KEY)) ?? 'null', open) as { owner: string; list: Entry[] } | null;
    if (c?.owner !== id) return null;
    const now = Date.now(), fresh = (m: { expires_at?: string | null }) => !m.expires_at || Date.parse(m.expires_at) > now; // un message temporaire périmé ne revient pas
    return () => { for (const [k, d] of c.list) client.setQueryData(k, k[0] === 'msgs' ? { ...(d as InfiniteData<{ expires_at?: string | null }[]>), pages: (d as InfiniteData<{ expires_at?: string | null }[]>).pages.map((x) => x.filter(fresh)) } : k[0] === 'stories' ? (d as { expires_at?: string | null }[]).filter(fresh) : d, { updatedAt: 1 }); };
  } catch { return null; }
}
export async function wipe() { owner = ''; clearTimeout(timer); timer = undefined; await AsyncStorage.removeItem(KEY).catch(() => {}); await forgetPics(); }
