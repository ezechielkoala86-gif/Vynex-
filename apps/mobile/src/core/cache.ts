import AsyncStorage from '@react-native-async-storage/async-storage';
import type { InfiniteData } from '@tanstack/react-query';
import { client } from './db';
import { forgetPics, noToken } from './pic';

/**
 * Copie locale des discussions récentes : l'app s'ouvre tout de suite, même sans réseau, puis se met à jour.
 * Une case par donnée. Seules celles qui ont vraiment changé sont réécrites, une à une, en rendant la main entre deux :
 * tout récrire après chaque message bloquait les boutons une demi-seconde sur un téléphone modeste.
 */
const CASE = 'vynex.k.', KEEP = ['inbox', 'people', 'friends', 'conv', 'msgs', 'stories', 'requests', 'notices', 'suggestions', 'communities', 'calls', 'plans', 'role', 'ai-models', 'ai-chats', 'services', 'privacy', 'blocked', 'community', 'common', 'shared', 'blocked', 'sessions', 'logins', 'usage', 'directs', 'channels', 'channel', 'stars'];
/** Lues avant le premier écran. Le reste suit juste après, sans le retarder. */
const FIRST = ['inbox', 'people', 'friends', 'conv', 'directs', 'channels', 'stories', 'requests', 'notices'];
/** Nombre gardé de chaque sorte, les plus récentes. Android limite l'espace de l'app à 6 Mo : ici, jamais plus de 3,5. */
const MANY: Record<string, number> = { msgs: 30, people: 20, conv: 45, common: 30, shared: 15, community: 10, channel: 20 }, ROOM = 3_500_000;
type Msgs = InfiniteData<{ created_at: string; expires_at?: string | null }[]>;
type Saved = { owner: string; key: unknown[]; data: unknown };
let owner = '', timer: ReturnType<typeof setTimeout> | undefined, saving = false, filling = false;
const breath = () => new Promise<void>((r) => setTimeout(r, 12));
const hash = (s: string) => { let a = 5381, b = 52711; for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = (a * 33) ^ c; b = (b * 31) ^ c; } return `${(a >>> 0).toString(36)}${(b >>> 0).toString(36)}`; };
const place = (k: readonly unknown[]) => { const id = k[0] === 'msgs' ? String(k[1]) : k.slice(1).map((x) => String(x ?? '')).join('|'); return `${CASE}${k[0]}.${id.length <= 60 ? id : hash(id)}`; };
const kind = (at: string) => at.slice(CASE.length).split('.')[0];
const pack = (k: string, v: unknown) => (k === 'avatar_url' && typeof v === 'string' ? noToken(v) : v); // photo relue sur le téléphone

/** Ce qui est écrit pour cette donnée. null : pas gardée. */
function text(key: unknown[], d: unknown): string | null {
  const k = String(key[0]), out = (data: unknown, f?: (k: string, v: unknown) => unknown) => JSON.stringify({ owner, key, data } satisfies Saved, f);
  if (k === 'msgs') {
    const i = d as Msgs, data = { pages: i.pages.slice(0, 1), pageParams: i.pageParams.slice(0, 1) }; let s = out(data);
    if (s.length > 120_000) s = out(data, (x, v) => (x === 'thumb' ? undefined : v)); // les aperçus reviendront avec le réseau
    return s.length <= 200_000 ? s : null;
  }
  if (k === 'people') return d instanceof Map ? out({ __map: [...d].map(([id, p]) => [id, { ...p, last_seen_at: null }]) }, pack) : null;
  if (k === 'friends') return Array.isArray(d) ? out(d.map((p) => ({ ...p, last_seen_at: null })), pack) : null;
  if (k === 'communities') return key[1] ? null : out(d, pack); // pas les recherches
  if (k === 'ai-chats') return Array.isArray(d) ? out(d.slice(0, 15)) : null;
  return out(d, pack);
}
const newest = (d: unknown) => Date.parse((d as Msgs).pages[0]?.[0]?.created_at ?? '') || 0;
/** Une discussion vidée laisse derrière elle ses anciens messages : ils ne doivent pas être écrits. */
const current = (k: readonly unknown[], d: Msgs) => { const v = client.getQueryData<{ cleared_at: string | null } | null>(['conv', k[1]]); return !!d.pages && (!v || (v.cleared_at ?? null) === (k[2] ?? null)); };
/** Déjà écrit : la donnée elle-même, sa taille, et quand. */
const written = new Map<string, { data: unknown; size: number; on: number }>();
async function save() {
  if (!owner) return; if (saving || filling) return again();
  const id = owner; saving = true;
  try {
    const seen: Record<string, number> = {}, all = client.getQueryCache().getAll().filter((q) => KEEP.includes(String(q.queryKey[0])) && q.state.data !== undefined && (q.queryKey[0] !== 'msgs' || current(q.queryKey, q.state.data as Msgs)))
      .map((q) => ({ q, t: q.queryKey[0] === 'msgs' ? newest(q.state.data) : q.state.dataUpdatedAt })).sort((a, b) => b.t - a.t).filter(({ q }) => { const k = String(q.queryKey[0]); seen[k] = (seen[k] ?? 0) + 1; return seen[k] <= (MANY[k] ?? 12); });
    const keep = new Set<string>(); let room = ROOM;
    for (const { q } of [...all.filter((x) => x.q.queryKey[0] !== 'msgs'), ...all.filter((x) => x.q.queryKey[0] === 'msgs')]) {
      const k = String(q.queryKey[0]), at = place(q.queryKey), d = q.state.data, old = written.get(at); if (keep.has(at)) continue;
      // « Vu à » change toutes les 30 secondes et n'est pas gardé : ces listes sont réécrites au plus toutes les 5 minutes
      const same = old && (old.data === d || (['people', 'friends'].includes(k) && Date.now() - old.on < 300_000)); let size = old?.size ?? 0;
      if (!same) { const s = text(q.queryKey as unknown[], d); if (!s) continue; size = s.length; if (size > room) continue; await AsyncStorage.setItem(at, s).catch(() => {}); if (owner !== id) return; written.set(at, { data: d, size, on: Date.now() }); await breath(); if (owner !== id) return; }
      room -= size; keep.add(at);
    }
    const gone = (await AsyncStorage.getAllKeys().catch(() => [])).filter((x) => (x.startsWith(CASE) && !keep.has(x)) || x === 'vynex.cache' || x.startsWith('vynex.chat.')); if (gone.length && owner === id) { await AsyncStorage.multiRemove(gone).catch(() => {}); gone.forEach((x) => written.delete(x)); }
  } finally { saving = false; }
}
function again() { timer ??= setTimeout(() => { timer = undefined; void save(); }, 4000); }
client.getQueryCache().subscribe((e) => { if (owner && !timer && e.type === 'updated' && e.action.type === 'success' && KEEP.includes(String(e.query.queryKey[0]))) again(); });

/** Le compte est prêt : on garde désormais ses données. */
export const keepFor = (id: string) => { owner = id; };
const fresh = (m: { expires_at?: string | null }) => !m.expires_at || Date.parse(m.expires_at) > Date.now(); // un message temporaire périmé ne revient pas
/** Remet une donnée en place, sauf si le serveur l'a déjà donnée. */
function put(at: string, v: string | null, id: string) {
  try {
    const x = JSON.parse(v ?? 'null') as Saved | null; if (x?.owner !== id || client.getQueryData(x.key) !== undefined) return;
    const k = x.key[0], d = x.data as { __map?: [string, unknown][] };
    client.setQueryData(x.key, k === 'people' ? new Map(d.__map) : k === 'msgs' ? { ...(d as unknown as Msgs), pages: (d as unknown as Msgs).pages.map((p) => p.filter(fresh)) } : k === 'stories' ? (d as { expires_at?: string | null }[]).filter(fresh) : d, { updatedAt: 1 });
    written.set(at, { data: client.getQueryData(x.key), size: v!.length, on: Date.now() });
  } catch { /* case abîmée : le serveur la rendra */ }
}
/** Les discussions et les autres pages, une à une, de la plus récente à la plus ancienne. */
async function rest(keys: string[], id: string) {
  filling = true;
  try {
    const order = new Map((client.getQueryData<{ id: string }[]>(['inbox']) ?? []).map((r, i) => [`${CASE}msgs.${r.id}`, i])), l = [...keys].sort((a, b) => (order.get(a) ?? 999) - (order.get(b) ?? 999));
    for (let i = 0; i < l.length; i += 5) for (const [at, v] of await AsyncStorage.multiGet(l.slice(i, i + 5))) { if (owner && owner !== id) return; put(at, v, id); await new Promise<void>((r) => setTimeout(r, 0)); }
  } catch { /* le serveur les rendra */ } finally { filling = false; }
}
/** Lit la copie de ce compte. Renvoie rien si elle n'existe pas. */
export async function restore(id: string): Promise<(() => void) | null> {
  try {
    const all = await AsyncStorage.getAllKeys(), keys = all.filter((k) => k.startsWith(CASE)); if (!keys.length) return former(all, id);
    const first = await AsyncStorage.multiGet(keys.filter((k) => FIRST.includes(kind(k))));
    return () => { for (const [at, v] of first) put(at, v, id); void rest(keys.filter((k) => !FIRST.includes(kind(k))), id); };
  } catch { return null; }
}
/** Copie faite par une version d'avant : relue une dernière fois, puis rangée autrement. */
async function former(all: readonly string[], id: string): Promise<(() => void) | null> {
  const open = (_: string, v: unknown) => (v && typeof v === 'object' && '__map' in v ? new Map((v as { __map: [string, unknown][] }).__map) : v);
  const c = JSON.parse((await AsyncStorage.getItem('vynex.cache')) ?? 'null', open) as { owner: string; list: [unknown[], unknown][] } | null; if (c?.owner !== id) return null;
  for (const [, v] of await AsyncStorage.multiGet(all.filter((k) => k.startsWith('vynex.chat.')))) try { const x = JSON.parse(v ?? 'null', open) as { owner: string; entry: [unknown[], unknown] } | null; if (x?.owner === id) c.list.push(x.entry); } catch { /* case abîmée */ }
  return () => { for (const [k, d] of c.list) if (client.getQueryData(k) === undefined) client.setQueryData(k, k[0] === 'msgs' ? { ...(d as Msgs), pages: (d as Msgs).pages.map((p) => p.filter(fresh)) } : k[0] === 'stories' ? (d as { expires_at?: string | null }[]).filter(fresh) : d, { updatedAt: 1 }); };
}
export async function wipe() { owner = ''; clearTimeout(timer); timer = undefined; written.clear(); await AsyncStorage.multiRemove((await AsyncStorage.getAllKeys().catch(() => [])).filter((k) => k.startsWith(CASE) || k === 'vynex.cache' || k.startsWith('vynex.chat.'))).catch(() => {}); await forgetPics(); }
