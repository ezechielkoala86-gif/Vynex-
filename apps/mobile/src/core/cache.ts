import AsyncStorage from '@react-native-async-storage/async-storage';
import type { InfiniteData } from '@tanstack/react-query';
import { client } from './db';
import { forgetPics, noToken } from './pic';

/** Copie locale des discussions récentes : l'app s'ouvre tout de suite, même sans réseau, puis se met à jour. */
const KEY = 'vynex.cache', KEEP = ['inbox', 'people', 'friends', 'conv', 'msgs', 'stories', 'requests', 'notices', 'suggestions', 'communities', 'calls', 'plans', 'role', 'ai-models', 'ai-chats', 'services', 'privacy', 'community', 'common', 'shared', 'blocked', 'sessions', 'logins', 'usage', 'directs', 'channels', 'channel'], CHAT = 'vynex.chat.', CHATS = 30, MAX = 1_200_000;
type Entry = [key: unknown[], data: unknown];
const pack = (k: string, v: unknown) => (v instanceof Map ? { __map: [...v] } : k === 'avatar_url' && typeof v === 'string' ? noToken(v) : v);
const open = (_: string, v: unknown) => (v && typeof v === 'object' && '__map' in v ? new Map((v as { __map: [string, unknown][] }).__map) : v);
let owner = '', timer: ReturnType<typeof setTimeout> | undefined;

function collect(): Entry[] {
  const all = client.getQueryCache().getAll().filter((q) => KEEP.includes(String(q.queryKey[0])) && q.state.data !== undefined).sort((a, b) => b.state.dataUpdatedAt - a.state.dataUpdatedAt);
  let groups = 0;
  return all.flatMap((q): Entry[] => {
    const k = q.queryKey as unknown[], d = q.state.data;
    if (k[0] === 'people') return groups++ < 20 && d instanceof Map ? [[k, new Map([...d].map(([id, p]) => [id, { ...p, avatar_url: p.avatar_url && noToken(p.avatar_url), last_seen_at: null }]))]] : []; // photo relue sur le téléphone
    if (k[0] === 'friends') return Array.isArray(d) ? [[k, d.map((p) => ({ ...p, avatar_url: p.avatar_url && noToken(p.avatar_url), last_seen_at: null }))]] : [];
    if (k[0] === 'msgs') return []; // rangés à part, une case par discussion
    if (k[0] === 'communities') return k[1] ? [] : [[k, d]]; // pas les recherches
    if (k[0] === 'ai-chats') return Array.isArray(d) ? [[k, d.slice(0, 15)]] : [];
    return [[k, d]];
  });
}
const written = new Map<string, number>(); // discussions déjà copiées, avec leur date
/** Chaque discussion a sa case : seules celles qui ont changé sont réécrites. */
async function saveChats() {
  const id = owner, all = client.getQueryCache().getAll().filter((q) => q.queryKey[0] === 'msgs' && (q.state.data as InfiniteData<unknown> | undefined)?.pages).sort((a, b) => newest(b.state.data) - newest(a.state.data)).slice(0, CHATS), keep = new Set(all.map((q) => CHAT + String(q.queryKey[1])));
  for (const q of all) {
    const at = CHAT + String(q.queryKey[1]); if (written.get(at) === q.state.dataUpdatedAt) continue;
    const i = q.state.data as InfiniteData<unknown>, e = { owner: id, entry: [q.queryKey, { pages: i.pages.slice(0, 1), pageParams: i.pageParams.slice(0, 1) }] }; let s = JSON.stringify(e, pack);
    if (s.length > 120_000) s = JSON.stringify(e, (k, v) => (k === 'thumb' ? undefined : pack(k, v)));
    if (owner !== id) return; if (s.length <= 200_000) { await AsyncStorage.setItem(at, s).catch(() => {}); written.set(at, q.state.dataUpdatedAt); }
  }
  if (owner !== id) return; const old = (await AsyncStorage.getAllKeys().catch(() => [])).filter((k) => k.startsWith(CHAT) && !keep.has(k)); if (old.length && owner === id) await AsyncStorage.multiRemove(old).catch(() => {});
}
const newest = (d: unknown) => Date.parse((d as InfiniteData<{ created_at: string }[]>).pages[0]?.[0]?.created_at ?? '') || 0;
async function save() {
  if (!owner) return; void saveChats();
  const list = collect(); let s = JSON.stringify({ owner, list }, pack);
  if (s.length > MAX) s = JSON.stringify({ owner, list }, (k, v) => (k === 'thumb' ? undefined : pack(k, v))); // les aperçus reviendront avec le réseau
  if (s.length > MAX) s = JSON.stringify({ owner, list: list.filter(([k]) => ['inbox', 'people', 'friends', 'conv', 'directs'].includes(String(k[0]))) }, pack);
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
    const keys = (await AsyncStorage.getAllKeys()).filter((k) => k.startsWith(CHAT));
    for (const [, v] of await AsyncStorage.multiGet(keys)) try { const x = JSON.parse(v ?? 'null', open) as { owner: string; entry: Entry } | null; if (x?.owner === id) c.list.push(x.entry); } catch { /* case abîmée : le serveur la rendra */ }
    const now = Date.now(), fresh = (m: { expires_at?: string | null }) => !m.expires_at || Date.parse(m.expires_at) > now; // un message temporaire périmé ne revient pas
    return () => { for (const [k, d] of c.list) if (client.getQueryData(k) === undefined) client.setQueryData(k, k[0] === 'msgs' ? { ...(d as InfiniteData<{ expires_at?: string | null }[]>), pages: (d as InfiniteData<{ expires_at?: string | null }[]>).pages.map((x) => x.filter(fresh)) } : k[0] === 'stories' ? (d as { expires_at?: string | null }[]).filter(fresh) : d, { updatedAt: 1 }); };
  } catch { return null; }
}
export async function wipe() { owner = ''; clearTimeout(timer); timer = undefined; written.clear(); await AsyncStorage.removeItem(KEY).catch(() => {}); await AsyncStorage.multiRemove((await AsyncStorage.getAllKeys().catch(() => [])).filter((k) => k.startsWith(CHAT))).catch(() => {}); await forgetPics(); }
