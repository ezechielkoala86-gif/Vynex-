import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { coffre } from '../../core/coffre';
import type { Appareil, Lu, Part } from '../../core/coffre.types';
import { client, rpc } from '../../core/db';
import { passing } from '../../core/reseauPlan';
import { savedSession, supabase, token } from '../../core/supabase';
import { convQuery, type Conv, type Kind, type Msg, type Payload, type Row } from './data';
import { FERME, content, readContent, sameSeal, type Contenu } from './scellePlan';

/**
 * Chiffrement de bout en bout, côté app. Un message d'une discussion chiffrée est fermé sur ce téléphone juste avant de partir, et ouvert sur celui qui le reçoit.
 * Les clés restent dans le coffre (src/core/coffre) : ici, on ne voit passer que des textes ouverts et des boîtes fermées.
 * Une discussion chiffrée ne repasse jamais en clair, même si le serveur le demandait.
 */
type Etat = { on: string | null; key: string | null };
type Store = { etats: Record<string, Etat>; appareil: string; changes: Record<string, number>; vus: Record<string, string> };
/** « etats » : ce qu'on sait de chaque discussion. « changes » : personnes dont le code de sécurité vient de changer. « vus » : codes vérifiés par la personne. */
export const useSceau = create<Store>()(persist((): Store => ({ etats: {}, appareil: '', changes: {}, vus: {} }), { name: 'vynex.scelle', storage: createJSONStorage(() => AsyncStorage) }));
/** Ce qu'on sait déjà est relu sur le téléphone avant de décider si un message part fermé. */
export const sealLoaded = () => (useSceau.persist.hasHydrated() ? Promise.resolve() : new Promise<void>((ok) => { const off = useSceau.persist.onFinishHydration(() => { off(); ok(); }); }));
const note = (id: string, e: Partial<Etat>) => useSceau.setState((s) => { const old = s.etats[id], now = { on: e.on ?? old?.on ?? null, key: e.key === undefined ? old?.key ?? null : e.key }; return old?.on === now.on && old?.key === now.key ? s : { etats: { ...s.etats, [id]: now } }; });
/** Cette discussion est chiffrée. Une fois vrai, toujours vrai. */
export const isSealed = (conv: string) => !!useSceau.getState().etats[conv]?.on;
export const useSealed = (conv: string) => useSceau((s) => !!s.etats[conv]?.on);
/** Ce que la liste d'accueil dit de chaque discussion. */
export const learn = (rows: Pick<Row, 'id' | 'e2e_at'>[]) => { for (const r of rows) if (r.e2e_at) note(r.id, { on: r.e2e_at }); };

/* ── Cet appareil ── */
let owner: string | undefined;
supabase.auth.onAuthStateChange((e, s) => { if (s) owner = s.user.id; else if (e === 'SIGNED_OUT') { owner = undefined; leaveSeal(); } });
/** Mon compte, lu sur le téléphone s'il le faut : on sait qui lit même sans réseau. */
export const myId = async () => (owner ??= (await savedSession())?.user.id) ?? '';
const sessionOf = async () => { try { return (JSON.parse(atob((await token()).split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))) as { session_id?: string }).session_id ?? ''; } catch { return ''; } };
let joining: Promise<string | null> | undefined;
/** Fait connaître les clés publiques de ce téléphone, une fois par connexion. Rend son numéro, ou rien s'il ne sait pas chiffrer. */
export const myDevice = (me: string): Promise<string | null> => (joining ??= (async () => {
  if (!coffre || !(await coffre.works())) { joining = undefined; return null; }
  await sealLoaded(); const i = await coffre.identity(me), s = await sessionOf(); if (!s) throw new TypeError('Network request failed');
  const mark = `${me}|${i.id}|${s}`; if (useSceau.getState().appareil !== mark) { await rpc('e2e_register', { p_id: i.id, p_box: i.box, p_sign: i.sign, p_proof: i.proof }); useSceau.setState({ appareil: mark }); }
  const late = await coffre.changes(me).catch(() => []); if (late.length) changed(late);
  return i.id;
})().catch((e) => { joining = undefined; throw e; }));
/** À la déconnexion. Les clés restent dans le coffre, rangées sous ce compte : s'il se reconnecte ici, il relit ses messages. */
export const leaveSeal = () => { joining = undefined; opened.clear(); useSceau.setState({ etats: {}, appareil: '', changes: {}, vus: {} }); };

/* ── Les autres appareils ── */
/** Retient les clés publiques reçues. Un appareil en plus chez une personne déjà connue : on le dira dans la discussion. */
async function trust(me: string, l: Appareil[]) {
  const fresh = await coffre!.trust(me, l.filter((a) => a.id && a.box && a.sign)); changed(fresh.map((a) => a.user));
}
const changed = (users: string[]) => { const l = users.filter(Boolean), at = Date.now(); if (l.length) useSceau.setState((s) => ({ changes: { ...s.changes, ...Object.fromEntries(l.map((u) => [u, at])) } })); };
type Boxes = { boxes: { kid: string; conv: string; from: string; box: string }[]; devices: Appareil[] };
/** Va chercher mes boîtes pour ces clés, et les range dans le coffre. */
async function fetchKeys(me: string, kids: string[]): Promise<void> {
  if (!kids.length || !(await myDevice(me))) return; const r = await rpc<Boxes>('e2e_boxes_of', { p: kids.slice(0, 200) });
  await trust(me, r.devices); if (r.boxes.length && (await coffre!.take(me, r.boxes)) > 0) saveSoon(me);
}

/* ── Clé d'une discussion ── */
type State = { auto: boolean; list: { id: string; on: string | null; ready: boolean; key: string | null; need: Appareil[] }[] };
export const stateOf = async (me: string, ids: string[]) => { const r = await rpc<State>('e2e_state', { p: ids }); for (const x of r.list) { note(x.id, { on: x.on, key: x.key }); if (x.on) await coffre?.serving(me, x.id, x.key); } return r; };
/** Une clé n'est confiée qu'aux personnes que l'app montre dans la discussion. Le serveur ne peut pas y glisser quelqu'un sans que ça se voie. */
async function shownOnly(me: string, conv: string, l: Appareil[]) {
  const good = (v?: Conv | null) => { const ids = v?.members.map((m) => m.user_id) ?? [], all = v?.type === 'direct' ? [me, ids.find((u) => u !== me)] : ids; return l.every((a) => all.includes(a.user)); };
  if (good(client.getQueryData<Conv | null>(['conv', conv])) || good(await client.fetchQuery({ ...convQuery(conv, me), staleTime: 0 }))) return;
  throw Object.assign(new Error('Envoi arrêté : un appareil qui n\'est à aucun membre demande la clé de cette discussion.'), { code: 'P0001' });
}
const working = new Map<string, Promise<string>>();
/** Clé en service, prête à fermer. « fresh » : le serveur vient de dire que celle qu'on a ne convient plus. */
export function keyFor(me: string, conv: string, fresh = false, start = false): Promise<string> {
  const busy = working.get(conv); if (busy) return busy;
  const p = (async () => {
    await sealLoaded(); const kept = useSceau.getState().etats[conv]?.key; if (!fresh && kept && (await coffre!.has(me, [kept])).length) return kept;
    if (!(await myDevice(me))) throw Object.assign(new Error('Chiffrement indisponible sur ce téléphone pour le moment. Réessayez plus tard.'), { code: 'P0001' });
    const x = (await stateOf(me, [conv])).list[0], use = (k: string) => coffre!.serving(me, conv, k); if (!x) throw Object.assign(new Error('Discussion indisponible.'), { code: '42501' });
    if (x.key) {
      if (!(await use(x.key))) await fetchKeys(me, [x.key]);
      if (await use(x.key)) { if (x.need.length) { await shownOnly(me, conv, x.need); await trust(me, x.need); await rpc('e2e_share', { p_key: x.key, p_boxes: await coffre!.wrap(me, conv, x.key, x.need) }); } return x.key; }
    }
    // Personne n'a encore fait de clé, celle en service n'est pas pour ce téléphone, ou il l'a déjà mise de côté : on en fait une, fermée pour chaque appareil
    const to = x.key ? (await rpc<People>('e2e_people', { c: conv })).devices : x.need; await shownOnly(me, conv, to); await trust(me, to);
    const mine = await coffre!.newKey(me, conv), used = await rpc<string>('e2e_key', { c: conv, p_key: mine, p_boxes: await coffre!.wrap(me, conv, mine, to), p_start: start, ...(x.key && { p_not: x.key }) });
    if (!(await use(used))) await fetchKeys(me, [used]); // un autre membre a été plus rapide
    if (!(await use(used))) throw new TypeError('Network request failed');
    note(conv, { on: x.on ?? new Date().toISOString(), key: used }); saveSoon(me); return used;
  })().finally(() => working.delete(conv));
  working.set(conv, p); return p;
}
/** « devices » : à qui la clé est confiée. « held » : autres appareils qui ont encore celle en service. */
export type People = { on: string | null; ready: boolean; devices: Appareil[]; held: Appareil[]; late: string[] };
/** Code de sécurité de chacun et nombre de ses téléphones, d'après ce que celui-ci a vraiment retenu et confié. L'état est relu d'abord : une clé remplacée ne compte plus. */
export async function codesOf(me: string, conv: string, user: string, d: People): Promise<{ code: string; phones: number }[]> {
  const l = [...d.devices, ...d.held]; await stateOf(me, [conv]); await trust(me, l);
  return Promise.all([me, user].map(async (u) => { const [code, n] = (await coffre!.code(me, conv, u, l)).split(':'); return { code, phones: Number(n) }; }));
}

/** Discussions de l'accueil dont tous les membres savent chiffrer : elles passent en chiffré d'elles-mêmes, si c'est ouvert à tous. */
let looked = 0;
export async function sealReady(me: string): Promise<void> {
  if (Date.now() - looked < 600_000) return; looked = Date.now(); const ids = (client.getQueryData<Row[]>(['inbox']) ?? []).filter((r) => !r.e2e_at && !isSealed(r.id)).slice(0, 50).map((r) => r.id); if (!ids.length) return;
  const s = await stateOf(me, ids); if (!s.auto) return;
  for (const x of s.list) if (!x.on && x.ready) await keyFor(me, x.id, true, true).then(() => client.invalidateQueries({ queryKey: ['conv', x.id] })).catch(() => {});
}

/* ── Fermer ── */
export const shut = (me: string, conv: string, kid: string, id: string, part: Part, clear: string) => coffre!.seal(me, conv, kid, id, part, clear);
/** Le message et sa vraie nature, fermés ensemble. */
export const shutMsg = (me: string, conv: string, kid: string, id: string, x: Contenu) => shut(me, conv, kid, id, 'm', content(x));
/** Codes du serveur : la clé ne convient plus, ou la discussion vient de passer en chiffré. */
export const STALE = 'VX001', turnedOn = (code?: string, err?: string) => code === '22023' && /^discussion chiffrée/.test(err ?? '');
/** Fait quelque chose avec la clé en service, et recommence une fois si le serveur dit qu'elle vient de changer. */
export async function withKey<T>(me: string, conv: string, run: (kid: string) => Promise<T>): Promise<T> {
  try { return await run(await keyFor(me, conv)); } catch (e) { if ((e as { code?: string }).code !== STALE) throw e; return run(await keyFor(me, conv, true)); }
}

/* ── Ouvrir ── */
type Ferme = { id: string; conversation_id: string; sender_id: string | null; sealed?: string | null; sealed_thumb?: string | null; deleted_at?: string | null };
const opened = new Map<string, { sceau: string; x?: Contenu; thumb?: string; bad?: string }>();
/** Ouvre les messages fermés d'une liste, clés manquantes comprises. Un message impossible à ouvrir est gardé, et le dit. */
export async function openAll<T extends Partial<Msg> & Ferme>(me: string, l: T[]): Promise<T[]> {
  const todo = l.filter((m) => m.sealed && m.sender_id && !m.deleted_at && !sameSeal(opened.get(m.id), m)); if (!l.some((m) => m.sealed)) return l;
  if (todo.length && coffre) {
    type Item = { conv: string; id: string; user: string; part: Part; sealed: string };
    const asks = todo.flatMap((m): Item[] => [{ conv: m.conversation_id, id: m.id, user: m.sender_id!, part: 'm', sealed: m.sealed! }, ...(m.sealed_thumb ? [{ conv: m.conversation_id, id: m.id, user: m.sender_id!, part: 't' as Part, sealed: m.sealed_thumb }] : [])]);
    // Coffre indisponible un moment : les messages restent fermés et le disent, la discussion s'affiche quand même
    const vault = coffre, look = (l: Item[]) => vault.open(me, l).catch(() => l.map((): Lu => ({ bad: 'cle' }))); let got = await look(asks);
    // Appareils jamais vus, puis clés jamais reçues : demandés au serveur en une fois, et on réessaie
    const askDevices = async (ids: string[]) => trust(me, await rpc<Appareil[]>('e2e_devices_of', { p: ids.slice(0, 200) }));
    for (const [why, at, get] of [['appareil', 2, askDevices], ['cle', 1, (ids: string[]) => fetchKeys(me, ids)], ['appareil', 2, askDevices]] as [string, number, (ids: string[]) => Promise<void>][]) {
      const again = got.flatMap((r, i) => (r.bad === why ? [i] : [])); if (!again.length) continue;
      try { await get([...new Set(again.map((i) => asks[i].sealed.split('.')[at]))]); } catch (e) { const code = (e as { code?: string }).code; if (!code || passing(code)) throw e; continue; } // sans réseau, on garde ce qui était affiché ; un refus n'empêche pas de montrer le reste
      const now = await look(again.map((i) => asks[i])); got = got.map((r, i) => (again.includes(i) ? now[again.indexOf(i)] : r));
    }
    asks.forEach((a, i) => { const m = todo.find((x) => x.id === a.id)!, r = got[i], old = opened.get(a.id), sceau = `${m.sealed!.slice(-24)}|${m.sealed_thumb?.slice(-24) ?? ''}`, base = old?.sceau === sceau ? old : { sceau }; opened.set(a.id, a.part === 't' ? { ...base, thumb: r.text } : { ...base, ...(r.text !== undefined ? { x: readContent(r.text) } : { bad: r.bad ?? 'faux' }) }); });
    if (opened.size > 3000) for (const k of [...opened.keys()].slice(0, 1000)) opened.delete(k);
  }
  return l.map((m) => {
    if (!m.sealed || m.deleted_at) return m; const { sealed: _, sealed_thumb: __, ...rest } = m, o = opened.get(m.id);
    return (o?.x ? { ...rest, kind: o.x.k as Kind, body: o.x.b, payload: o.x.p as Payload, ...(m.sealed_thumb !== undefined && { thumb: o.thumb ?? null }), e2e: true } : { ...rest, kind: 'text' as Kind, body: '', payload: {}, e2e: true, locked: coffre ? o?.bad ?? 'cle' : 'version' }) as unknown as T;
  });
}
/** Changement annoncé par la base. Son texte n'est que le message destiné aux anciennes versions : il ne doit jamais remplacer le vrai. */
export async function openChange<T extends Partial<Msg> & Ferme>(me: string, m: T): Promise<T> {
  if (m.sealed) return (await openAll(me, [m]))[0]; if (m.body !== FERME || m.deleted_at) return m;
  const { body: _, kind: __, payload: ___, sealed: ____, sealed_thumb: _____, thumb: ______, ...rest } = m; return rest as T;
}
/** Un message fermé à part, comme un point de la position en direct. */
export async function openPart(me: string, x: { conv: string; id: string; user: string; part: Part; sealed: string }): Promise<string | undefined> { return (await coffre?.open(me, [x]))?.[0]?.text; }
/** Une clé vient d'arriver par un autre chemin (code de récupération) : on retente tout. */
export const forgetOpened = () => opened.clear();

/* ── Copies des clés, fermées par le code de récupération ── */
let saving: ReturnType<typeof setTimeout> | undefined;
/** Après une nouvelle clé : sa copie part au serveur, si un code de récupération existe. Fermée, bien sûr. */
export function saveSoon(me: string) { clearTimeout(saving); saving = setTimeout(() => void saveKeys(me).catch(() => {}), 4000); }
export async function saveKeys(me: string): Promise<void> {
  if (!coffre) return;
  for (;;) { const l = await coffre.copies(me, 100), kids = Object.keys(l); if (!kids.length) return; const { error } = await supabase.from('e2e_backups').upsert(kids.map((key_id) => ({ key_id, box: l[key_id] }))); if (error) throw error; await coffre.copied(me, kids); if (kids.length < 100) return; }
}
