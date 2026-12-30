import AsyncStorage from '@react-native-async-storage/async-storage';
import { randomUUID } from 'expo-crypto';
import { AppRegistry, AppState, Platform } from 'react-native';
import * as Disk from 'expo-file-system/legacy';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { alertes } from '../../core/alertes';
import { api } from '../../core/api';
import { client, reload, rpc } from '../../core/db';
import { toast, why } from '../../core/dialog';
import { tell } from '../../core/push';
import { clear, fastUp, fresh, level, loaded, measured, message, onBack, suspect, typical, uploaded } from '../../core/reseau';
import { budget, FIRST_PIECE, MAX_PIECES, nextPiece, passing, patience, pause, smaller } from '../../core/reseauPlan';
import { savedSession, supabase, token } from '../../core/supabase';
import type { Kind, Msg, Payload } from './data';
import { arrive, rowOf } from './direct';
import { keepMine, quickStart, sentFiles } from './save';
import { coffre } from '../../core/coffre';
import { isSealed, keyFor, sealLoaded, shut, shutMsg, STALE, stateOf, turnedOn, withKey } from './scelle';
import { extOf } from './scellePlan';
import { keepVoice } from './voice';

export type LocalFile = { uri: string; mime: string; size: number; name: string; w?: number; h?: number; duration?: number; wave?: number[]; thumb?: string };
/** « part » : morceaux déjà arrivés, nommés « début-longueur », et longueur du suivant. L'envoi reprend là où il s'est arrêté. */
/** « wait » : message déjà affiché, dont le téléphone finit de préparer le fichier. « shut » : le même fichier, fermé pour une discussion chiffrée. */
export type Out = { id: string; me: string; conv: string; kind: Kind; body: string; payload?: Payload; reply?: string | null; ttl?: number | null; file?: LocalFile; at: number; failed?: string; part?: { list: string[]; at: number; len: number; whole?: boolean }; cut?: boolean; alert?: boolean; wait?: boolean; /** Ne part pas avant cette heure : on peut encore annuler. */ after?: number; shut?: { uri: string; key: string; size: number } };
export const MAX_FILE = 50e6;
/** Progression des gros envois, en pourcentage. */
export const useUp = create<Record<string, number>>()(() => ({}));
const big = (o: Out) => (o.file?.size ?? 0) > 4e6;
/** Au-delà, le fichier part sans limite de temps totale : en connexion lente, il n'est pas coupé puis recommencé. */
const long = (size: number) => size > 200_000 && Platform.OS !== 'web';
type Store = { list: Out[]; add: (o: Omit<Out, 'id' | 'at'>) => string; drop: (id: string) => void; patch: (id: string, p: Partial<Out>) => void };
/** File d'attente gardée dans le téléphone : un message écrit sans réseau part au retour de la connexion. */
export const useOutbox = create<Store>()(persist((set) => ({
  list: [],
  add: (o) => { const id = randomUUID(); if (!o.after) release(o.conv); set((s) => ({ list: [...s.list, { ...o, id, at: Date.now() }] })); if (!o.wait) void flush(); return id; },
  drop: (id) => set((s) => ({ list: s.list.filter((x) => x.id !== id) })),
  patch: (id, p) => set((s) => ({ list: s.list.map((x) => (x.id === id ? { ...x, ...p } : x)) })),
}), { name: 'vynex.outbox', storage: createJSONStorage(() => AsyncStorage), partialize: (s) => ({ list: s.list.filter((x) => !x.wait) }) }));
/** Compte connecté. Les messages en attente d'un autre compte restent sur le téléphone, sans gêner celui-ci. */
let owner: string | undefined;
const mine = (x: Out) => !!owner && x.me === owner && !x.failed && !x.wait;
/** Tant qu'un texte attend, il est prioritaire. */
const first = () => message(useOutbox.getState().list.some((x) => mine(x) && !x.file));
useOutbox.subscribe(first);
const find = (id: string) => useOutbox.getState().list.find((x) => x.id === id);
/** Le fichier d'une bulle déjà affichée est prêt : il part. Vide : la bulle s'en va, et on dit pourquoi. */
export function filled(id: string, f: Partial<LocalFile> | null, why = 'Le micro n\'a rien enregistré. Réessayez.') {
  const o = find(id); if (!o?.file) return; if (!f) { useOutbox.getState().drop(id); return toast(why); }
  useOutbox.getState().patch(id, { wait: undefined, file: { ...o.file, ...f } }); void flush();
}
const shown = new WeakMap<Out, Msg & { out?: Out }>();
/** Message en attente, présenté comme les autres. Le même tant que rien n'a changé : sa ligne n'est pas redessinée. */
export const asMsg = (o: Out): Msg & { out?: Out } => { const old = shown.get(o); if (old) return old; const m = msgOf(o); shown.set(o, m); return m; };
const msgOf = (o: Out): Msg & { out?: Out } => ({ id: o.id, conversation_id: o.conv, sender_id: o.me, kind: o.kind, body: o.body, payload: { ...o.payload, ...(o.file && { mime: o.file.mime, size: o.file.size, name: o.file.name, w: o.file.w, h: o.file.h, duration: o.file.duration, thumb: o.file.thumb, wave: o.file.wave }) }, reply_to: o.reply ?? null, created_at: new Date(o.at).toISOString(), edited_at: null, deleted_at: null, expires_at: null, pinned_at: null, message_reactions: [], message_receipts: [], poll_votes: [], tally: null, out: o });

const offline = (e: unknown) => { const x = e as { code?: string | number; message?: string; name?: string; statusCode?: string }; return typeof x?.code === 'string' && x.code ? passing(x.code) : !x?.statusCode ? /network|fetch|timeout|abort|load failed|connexion/i.test(`${x?.name} ${x?.message}`) : /^(5\d\d|408|429)$/.test(x.statusCode); };
/** Accepté par le serveur : le message prend sa place dans la discussion, sans la relire. */
function landed(o: Out, row: Partial<Msg> & { created_at: string }) {
  const { out: _, ...m } = asMsg(o), done = { ...m, ...(isSealed(o.conv) && { e2e: true }), ...row, thumb: o.payload?.once ? null : o.file?.thumb ?? null }; arrive(done, o.me, true); useOutbox.getState().drop(o.id); if (o.alert) alertes?.clear(o.conv);
  // Ce que j'envoie reste sur mon téléphone : le revoir ou le réécouter est immédiat
  const f = o.file, path = done.payload.path; if (f && path && !o.payload?.once && !done.expires_at) { if (o.kind === 'voice') void keepVoice(o.id, path, f.uri, done.payload.fk); else void keepMine(done, f.uri).then((uri) => { if (uri && sentFiles.has(o.id)) sentFiles.set(o.id, { ...f, uri }); }); }
  if (!rowOf(o.conv) && client.getQueryData<{ type?: string }>(['conv', o.conv])?.type !== 'channel') void reload('inbox'); // première fois qu'on lui écrit
}

/* ── Les textes : une voie à eux, tous ceux qui attendent dans la même demande ── */
type Answer = { id: string; at?: string; exp?: string | null; code?: string; err?: string };
/** Ce qui part : fermé si la discussion est chiffrée. La vraie nature du message est à l'intérieur, le serveur ne la connaît pas. */
async function parcel(o: Out): Promise<object> {
  const x = { id: o.id, conv: o.conv, ...(o.reply && { reply: o.reply }), ...(o.ttl && { ttl: o.ttl }) };
  if (!isSealed(o.conv)) return { ...x, body: o.body, ...(o.kind !== 'text' && { kind: o.kind }), ...(o.payload && { payload: o.payload }) };
  return { ...x, sealed: await shutMsg(o.me, o.conv, await keyFor(o.me, o.conv), o.id, { k: o.kind, b: o.body, p: { ...o.payload } }), ...(o.kind === 'poll' && { choices: o.payload?.options?.length }) };
}
/** Deux chemins vers le serveur, chacun avec sa propre liaison : si l'une est morte sans prévenir, l'autre passe. */
async function post(all: Out[], other: boolean, signal: AbortSignal): Promise<Answer[]> {
  // Fermés d'abord, pour les discussions chiffrées. Un message impossible à fermer ne retient pas les autres
  await sealLoaded(); const lost: Answer[] = [], parts = (await Promise.all(all.map((o) => parcel(o).catch((e: { code?: string; message: string }) => { if (offline(e)) throw e; lost.push({ id: o.id, code: e.code ?? 'P0001', err: e.message }); return null; })))).filter(Boolean); if (!parts.length) return lost;
  const key = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ?? '', to = `${process.env.EXPO_PUBLIC_SUPABASE_URL}/rest/v1/rpc/send_batch`, headers: Record<string, string> = { apikey: key, Authorization: `Bearer ${await token()}`, 'Content-Type': 'application/json' };
  const body = JSON.stringify({ p: parts });
  const read = (status: number, text: string): Answer[] => { const j = (() => { try { return JSON.parse(text) as Answer[] & { code?: string; message?: string }; } catch { return null; } })(); if (status < 300 && Array.isArray(j)) return [...lost, ...j]; throw status === 401 || status === 408 || status === 429 || status >= 500 || !j ? new TypeError('Network request failed') : Object.assign(new Error(j.message ?? ''), { code: j.code ?? 'P0001' }); };
  if (!other) { const r = await fetch(to, { method: 'POST', headers, body, signal }); return read(r.status, await r.text()); }
  return new Promise((ok, ko) => {
    const x = new XMLHttpRequest(), lost = () => ko(new TypeError('Network request failed'));
    x.open('POST', to); for (const k in headers) x.setRequestHeader(k, headers[k]);
    x.onload = () => { try { ok(read(x.status, x.responseText)); } catch (e) { ko(e as Error); } }; x.onerror = x.ontimeout = x.onabort = lost;
    signal.addEventListener('abort', () => { x.abort(); lost(); }); x.send(body);
  });
}
type Try = { ctl: AbortController; path: number; at: number };
/** Essais en route, du plus ancien au plus récent. Chacun contient tout ce qui attendait à son départ. */
let flying: Try[] = [], tries = 0, again: ReturnType<typeof setTimeout> | undefined, uploading = 0;
const useless = new WeakSet<Try>(), dismiss = (l: Try[]) => { for (const t of l) { useless.add(t); t.ctl.abort(); } flying = flying.filter((t) => !l.includes(t)); };
const belongs = (id?: string) => { if (id !== owner) { owner = id; first(); } return id; };
supabase.auth.onAuthStateChange((e, s) => { if (s || e === 'SIGNED_OUT') belongs(s?.user.id); });
/** Au démarrage, lu sur le téléphone : on sait qui écrit même sans réseau. */
const myId = async () => owner ?? belongs((await savedSession())?.user.id);
const held = (x: Out) => !!x.after && x.after > Date.now();
const waiting = (me: string) => useOutbox.getState().list.filter((x) => !x.file && !x.failed && x.me === me && !held(x));
async function texts(n = 0): Promise<void> {
  if (flying.length && !n) return; // la réponse en route relancera la suite
  const t: Try = { ctl: new AbortController(), path: n % 2, at: Date.now() }, stuck = flying.filter((x) => x.path === t.path); dismiss(stuck); flying = [...flying, t];
  let nudge: ReturnType<typeof setTimeout> | undefined, kill: ReturnType<typeof setTimeout> | undefined, more = false;
  try {
    if (stuck.length) { await new Promise((r) => setTimeout(r, 200)); fresh(); await new Promise((r) => setTimeout(r, 250)); } // l'essai d'avant est resté bloqué ici : liaison neuve
    const me = await myId(), list = me ? waiting(me).slice(0, 20) : []; if (!me || !list.length || useless.has(t)) return;
    clearTimeout(again); nudge = setTimeout(() => void texts(n + 1), patience(typical(), n, uploading > 0)); kill = setTimeout(() => t.ctl.abort(), 60_000);
    const at = Date.now(), got = await post(list, t.path === 1, t.ctl.signal); measured(Date.now() - at, false, !t.path); tries = 0;
    const i = flying.indexOf(t), old = flying.slice(0, Math.max(0, i)), first = old.find((x) => !x.path); dismiss(old); if (t.path && first) suspect(first.at); // les essais plus anciens ne servent plus
    let wait = false; const sent: string[] = [], renew = new Set<string>();
    for (const a of got) {
      const o = find(a.id); if (!o) continue; // déjà rangé par un autre essai
      if (a.at) { landed(o, { created_at: a.at, expires_at: a.exp ?? null }); sent.push(o.id); }
      else if (passing(a.code ?? '')) wait = true; else if ((a.code === STALE || turnedOn(a.code, a.err)) && again_(o.id)) renew.add(o.conv); else useOutbox.getState().patch(o.id, { failed: why({ code: a.code, message: a.err }) });
    }
    if (!level()) for (const id of sent) void tell('message', id); // la base prévient déjà : simple précaution quand la connexion le permet
    // Un appareil ou un membre a changé, ou la discussion vient de passer en chiffré : une clé à jour, et ça repart aussitôt
    for (const c of renew) try { await stateOf(me, [c]); if (isSealed(c)) await keyFor(me, c, true); } catch (e) { if (offline(e)) throw e; for (const o of waiting(me)) if (o.conv === c) useOutbox.getState().patch(o.id, { failed: why(e) }); }
    if (wait) { tries = 2; retry_(); } else more = waiting(me).length > 0 && flying[flying.length - 1] === t;
  } catch (e) {
    if (useless.has(t)) return; // un autre essai a pris la suite
    if (offline(e)) { fresh(); if (flying.length < 2) retry_(); }
    else { const me = await myId(); for (const o of me ? waiting(me) : []) useOutbox.getState().patch(o.id, { failed: why(e) }); }
  } finally { clearTimeout(nudge); clearTimeout(kill); flying = flying.filter((x) => x !== t); if (more) void texts(); }
}
/** Au plus quatre changements de clé pour un même message : au-delà, on le dit au lieu de recommencer sans fin. */
const renewed = new Map<string, number>(), again_ = (id: string) => { const n = (renewed.get(id) ?? 0) + 1; renewed.set(id, n); return n <= 4; };
/** Nouvel essai, de plus en plus espacé. Le retour du réseau le déclenche aussitôt. */
function retry_() { clearTimeout(again); again = setTimeout(() => void flush(), pause(++tries)); }

/* ── Les fichiers ── */
/** Envoi d'un fichier, au fur et à mesure s'il est lourd. */
export async function sendMedia(bucket: 'stories', id: string, path: string, file: LocalFile) {
  const f = file.mime === 'video/mp4' ? { ...file, uri: await quickStart(file.uri) } : file, e = long(f.size) ? await stream(id, path, f, bucket) : (await supabase.storage.from(bucket).upload(path, await (await fetch(f.uri)).arrayBuffer(), { contentType: f.mime })).error;
  useUp.setState({ [id]: 100 }); if (e) throw e;
}
/** Gros fichier : lu sur le disque au fur et à mesure, sans remplir la mémoire du téléphone. */
async function stream(id: string, path: string, f: LocalFile, bucket = 'attachments', began?: (task: { cancelAsync(): Promise<void> }) => void): Promise<Error | null> {
  const key = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ?? '';
  try {
    const jeton = await token();
    const task = Disk.createUploadTask(`${process.env.EXPO_PUBLIC_SUPABASE_URL}/storage/v1/object/${bucket}/${path}`, f.uri, { httpMethod: 'POST', uploadType: Disk.FileSystemUploadType.BINARY_CONTENT, headers: { Authorization: `Bearer ${jeton}`, apikey: key, 'Content-Type': f.mime } }, (p) => useUp.setState({ [id]: Math.min(99, Math.round((p.totalBytesSent / Math.max(1, p.totalBytesExpectedToSend)) * 100)) }));
    began?.(task); const r = await task.uploadAsync();
    if (!r) throw new Error('interrompu');
    if (r.status < 300) return null;
    const j = (() => { try { return JSON.parse(r.body) as { message?: string }; } catch { return null; } })();
    return Object.assign(new Error(j?.message ?? 'Envoi refusé'), { statusCode: String(r.status) });
  } catch { throw new Error('network'); } // réseau coupé : on réessaiera
}
/** Contenu du fichier. Android a pu l'effacer entre-temps : on le dit, au lieu de réessayer sans fin. */
async function read(f: LocalFile): Promise<ArrayBuffer> {
  if (Platform.OS !== 'web' && f.uri.startsWith('file:') && !(await Disk.getInfoAsync(f.uri)).exists) throw Object.assign(new Error('Ce fichier n\'est plus sur le téléphone. Choisissez-le à nouveau.'), { code: 'P0002' });
  return (await fetch(f.uri)).arrayBuffer();
}
/** Envoie des octets dans le dossier privé de la discussion, avec une limite de temps. */
async function bytes(path: string, body: ArrayBuffer, mime: string, ms: number): Promise<Error | null> {
  const jeton = await token(), ctl = new AbortController(), t = setTimeout(() => ctl.abort(), ms); loaded(true);
  try {
    const r = await fetch(`${process.env.EXPO_PUBLIC_SUPABASE_URL}/storage/v1/object/attachments/${path}`, { method: 'POST', headers: { Authorization: `Bearer ${jeton}`, apikey: process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ?? '', 'Content-Type': mime }, body, signal: ctl.signal });
    if (r.ok) return null; const j = (await r.json().catch(() => null)) as { message?: string; statusCode?: string } | null; return Object.assign(new Error(j?.message ?? 'Envoi refusé'), { statusCode: String(j?.statusCode ?? r.status) });
  } catch { throw Object.assign(new Error('network'), { late: ctl.signal.aborted }); } finally { clearTimeout(t); loaded(false); }
}
const there = (e: { message: string } | null) => !!e && /exists|duplicate/i.test(e.message); // déjà envoyé lors d'un essai précédent
/** Connexion lente : le fichier part en petits morceaux, réunis par le serveur. Une coupure ne fait perdre que le morceau en route, et un texte passe entre deux. */
async function pieces(o: Out, ext: string, f: LocalFile) {
  if (o.part?.whole) return; // déjà réuni : il ne reste qu'à enregistrer le message
  const all = await read(f), size = all.byteLength, base = `${o.conv}/${o.me}/${o.id}`;
  const put = async (name: string) => { const [at, len] = name.split('-').map(Number), error = await bytes(`${base}.m/${name}`, all.slice(at, at + len), 'application/octet-stream', 45_000); if (error && !there(error)) throw error; };
  let p = o.part ?? { list: [], at: 0, len: FIRST_PIECE }; const keep = () => { useOutbox.getState().patch(o.id, { part: p }); useUp.setState({ [o.id]: Math.min(99, Math.round((p.at / size) * 100)) }); }; keep();
  while (p.at < size) {
    await clear(); if (!find(o.id)) throw new Error('annulé');
    const len = Math.min(p.len, size - p.at), name = `${p.at}-${len}`, t = Date.now();
    try { await put(name); } catch (e) { if ((e as { late?: boolean }).late) measured(6000, true); p = { ...p, len: smaller(len) }; keep(); throw e; } // plus petit au prochain essai
    p = { list: [...p.list, name], at: p.at + len, len: nextPiece(len, Date.now() - t) }; cuts = 0; uploaded(len, Date.now() - t); keep();
  }
  for (let go = 0; go < 3; go++) { const r = await api<{ ok?: boolean; manque?: string[] }>('POST', '/morceaux', { conv: o.conv, id: o.id, ext, morceaux: p.list, mime: f.mime, size }, 90_000).catch((e: Error) => { throw /Connexion impossible|Erreur du serveur/i.test(e.message) ? new Error('network') : e; }); if (r.ok) { p = { ...p, whole: true }; keep(); return; } for (const x of r.manque ?? []) await put(x); }
  throw new Error('network');
}
/** Photo ou vocal d'un seul coup. Si la connexion se révèle trop lente, on arrête là et la suite part en morceaux. */
async function whole(o: Out, path: string, f: LocalFile): Promise<boolean> {
  const most = f.size <= MAX_PIECES ? budget(f.size) : 0; let over = false, t: ReturnType<typeof setTimeout> | undefined;
  try {
    const error = long(f.size) ? await stream(o.id, path, f, 'attachments', (task) => { if (most) t = setTimeout(() => { over = true; void task.cancelAsync().catch(() => {}); }, most); }) : await bytes(path, await read(f), f.mime, most || 180_000);
    if (error && !there(error)) throw error; return true;
  } catch (e) { if (!over && !(most && (e as { late?: boolean }).late)) throw e; measured(6000, true); return false; } finally { clearTimeout(t); }
}
/** Le fichier part d'un coup, ou en morceaux si la connexion est lente. */
async function up(o: Out, path: string, ext: string, f: LocalFile) {
  const at = Date.now(), once = f.size > MAX_PIECES || (!o.part && (f.size <= 24_000 || (!o.cut && fastUp())));
  if (once && (await whole(o, path, f))) uploaded(f.size, Date.now() - at); else await pieces(o, ext, f);
  if (!find(o.id)) throw new Error('annulé'); // supprimé pendant l'envoi du fichier
}
const gone = async (uri?: string) => { if (uri && Platform.OS !== 'web') await Disk.deleteAsync(uri, { idempotent: true }).catch(() => {}); };
/** Discussion chiffrée : le fichier est fermé sur le téléphone, puis envoyé sous un nom qui ne dit rien. Sa clé voyage dans le message, lui aussi fermé. */
async function deliverShut(o: Out, f: LocalFile): Promise<Partial<Msg> & { created_at: string }> {
  const path = `${o.conv}/${o.me}/${o.id}.bin`, once = !!o.payload?.once, inside = (fk: string): Payload => ({ ...o.payload, ...(!once && { path, name: f.name, ...(f.wave && { wave: f.wave }) }), mime: f.mime, size: f.size, w: f.w, h: f.h, duration: f.duration, fk });
  let s = o.shut;
  if (s && Platform.OS !== 'web' && !(await Disk.getInfoAsync(s.uri)).exists) {
    // Android a effacé le fichier fermé. Message déjà reçu par le serveur : rien à refaire. Sinon il repart avec une autre clé, et le fichier d'avant ne doit pas rester à sa place
    const { data, error } = await supabase.from('messages').select('created_at, expires_at').eq('id', o.id).maybeSingle(); if (error) throw error; if (data) return { ...data, payload: inside(s.key), e2e: true };
    await supabase.storage.from('attachments').remove([path]); s = undefined; useOutbox.getState().patch(o.id, { shut: undefined, part: undefined });
  }
  if (!s) { if (Platform.OS !== 'web' && f.uri.startsWith('file:') && !(await Disk.getInfoAsync(f.uri)).exists) throw Object.assign(new Error('Ce fichier n\'est plus sur le téléphone. Choisissez-le à nouveau.'), { code: 'P0002' }); s = await coffre!.sealFile(f.uri, o.id); useOutbox.getState().patch(o.id, { shut: s }); }
  await up(find(o.id) ?? o, path, 'bin', { uri: s.uri, mime: 'application/octet-stream', size: s.size, name: 'x.bin' });
  const p = inside(s.key), size = s.size;
  const got = await withKey(o.me, o.conv, async (kid) => { const [a] = await rpc<Answer[]>('send_batch', { p: [{ id: o.id, conv: o.conv, sealed: await shutMsg(o.me, o.conv, kid, o.id, { k: o.kind, b: o.body, p }), path, size, ...(once && { once }), ...(o.reply && { reply: o.reply }), ...(o.ttl && { ttl: o.ttl }) }] }); if (!a?.at) throw Object.assign(new Error(a?.err ?? ''), { code: a?.code }); return a; });
  if (!once && (o.kind === 'image' || o.kind === 'video')) sentFiles.set(o.id, f);
  if (f.thumb && !once) void withKey(o.me, o.conv, async (kid) => rpc('sealed_poster', { m: o.id, p_thumb: await shut(o.me, o.conv, kid, o.id, 't', f.thumb!) })).catch(() => {});
  void gone(s.uri); return { created_at: got.at!, expires_at: got.exp ?? null, payload: p, e2e: true };
}
async function deliver(o: Out): Promise<Partial<Msg> & { created_at: string }> {
  let f = o.file!; if (o.kind === 'video' && f.mime === 'video/mp4' && !o.part && !o.cut) { const uri = await quickStart(f.uri); if (uri !== f.uri) { f = { ...f, uri }; useOutbox.getState().patch(o.id, { file: f }); } }
  await sealLoaded(); if (isSealed(o.conv)) return deliverShut(find(o.id) ?? o, f);
  const ext = extOf(f.mime, f.name), path = `${o.conv}/${o.me}/${o.id}.${ext}`; await up(o, path, ext, f);
  if (o.payload?.once) return rpc('send_once', { p_id: o.id, p_conversation: o.conv, p_kind: o.kind, p_path: path, p_mime: f.mime, p_size: f.size, p_width: f.w ?? null, p_height: f.h ?? null, p_duration: f.duration ?? null, p_ttl_seconds: o.ttl || null });
  if (o.kind === 'image' || o.kind === 'video') sentFiles.set(o.id, f);
  const done = await rpc<Msg>('send_file', { p_id: o.id, p_conversation: o.conv, p_body: o.body, p_kind: o.kind, p_reply: o.reply ?? null, p_ttl_seconds: o.ttl || null, p_path: path, p_mime: f.mime, p_size: f.size, p_name: f.name, p_width: f.w ?? null, p_height: f.h ?? null, p_duration: f.duration ?? null, ...(f.wave && { p_wave: f.wave }) });
  if (f.thumb) void rpc('add_poster', { m: o.id, p_thumb: f.thumb }).catch(() => {}); // l'aperçu est un plus : il ne retarde pas la suite
  return done;
}
const running = { gros: false, petit: false }; let timer: ReturnType<typeof setTimeout> | undefined, cuts = 0;
/** Trois voies : les textes d'abord, puis les photos et vocaux, puis les longues vidéos. Aucune ne bloque les autres. */
let soon: ReturnType<typeof setTimeout> | undefined;
/** Un message retenu part à son heure, même après une réouverture de l'app. */
const later = () => { clearTimeout(soon); const next = Math.min(...useOutbox.getState().list.filter(held).map((x) => x.after!)); if (Number.isFinite(next)) soon = setTimeout(() => void flush(), next - Date.now() + 20); };
export const flush = async () => { clearTimeout(timer); await ready(); later(); await replies(); await Promise.all([texts(), lane('petit'), lane('gros')]); };
/** Réponses écrites dans une alerte sans réseau : elles rejoignent la file, sous leur identifiant d'origine. */
async function replies() {
  if (!alertes?.unsent) return; const me = await myId(); if (!me) return;
  const l = (JSON.parse(alertes.unsent() || '[]') as { id: string; conv: string; text: string; at: number }[]).filter((x) => !find(x.id)); if (l.length) useOutbox.setState((s) => ({ list: [...s.list, ...l.map((x) => ({ id: x.id, me, conv: x.conv, kind: 'text' as const, body: x.text, at: x.at, alert: true }))] }));
}
const ready = () => (useOutbox.persist.hasHydrated() ? Promise.resolve() : new Promise<void>((ok) => { const off = useOutbox.persist.onFinishHydration(() => { off(); ok(); }); }));
async function lane(k: 'gros' | 'petit'): Promise<void> {
  if (running[k]) return;
  running[k] = true;
  try {
    const me = await myId();
    for (;;) {
      const o = useOutbox.getState().list.find((x) => x.file && !x.failed && !x.wait && x.me === me && big(x) === (k === 'gros'));
      if (!me || !o) break;
      uploading++; try { const row = await deliver(o); cuts = 0; landed(find(o.id) ?? o, row); if (!level()) void tell('message', o.id); }
      catch (e) {
        if (!find(o.id)) { void gone(o.shut?.uri); void supabase.storage.from('attachments').list(`${o.conv}/${o.me}/${o.id}.m`).then(({ data }) => { if (data?.length) void supabase.storage.from('attachments').remove(data.map((x) => `${o.conv}/${o.me}/${o.id}.m/${x.name}`)); }); continue; } // supprimé pendant l'envoi
        // Passée en chiffré pendant l'envoi : le fichier déjà parti en clair est effacé, puis il repart fermé
        const x = e as { code?: string; message?: string }; if (turnedOn(x.code, x.message) && again_(o.id)) { await stateOf(o.me, [o.conv]).catch(() => {}); void supabase.storage.from('attachments').remove([`${o.conv}/${o.me}/${o.id}.${extOf(o.file!.mime, o.file!.name)}`]); useOutbox.getState().patch(o.id, { part: undefined }); if (isSealed(o.conv)) continue; }
        if (offline(e)) { useOutbox.getState().patch(o.id, { cut: true }); fresh(); clearTimeout(timer); timer = setTimeout(() => void flush(), pause(++cuts)); break; }
        useOutbox.getState().patch(o.id, { failed: /size|large|exceeded/i.test((e as Error).message) ? 'Fichier trop lourd.' : why(e) });
      } finally { uploading--; }
    }
  } finally { running[k] = false; }
}
export const retry = (id: string) => { useOutbox.getState().patch(id, { failed: undefined }); void flush(); };
/** Le réseau vient de changer ou de revenir : ce qui était en route est perdu, tout repart maintenant. */
onBack((neuf) => { tries = cuts = 0; if (neuf) { dismiss(flying); fresh(); } void flush(); });

/* ── App quittée : Android termine l'envoi ── */
export const pending = () => useOutbox.getState().list.some(mine);
/** Demande à Android de finir l'envoi dès qu'il y a du réseau, même si l'app est fermée. */
const handOver = () => { try { alertes?.later?.(pending()); } catch { /* ancien téléphone : l'envoi reprendra à l'ouverture */ } };
/** Les messages retenus (« Annuler l'envoi ») partent tout de suite : on quitte l'app, ou autre chose les suit. */
const release = (conv?: string) => useOutbox.setState((st) => ({ list: st.list.map((x) => (x.after && (!conv || x.conv === conv) ? { ...x, after: undefined } : x)) }));
AppState.addEventListener('change', (s) => { if (s === 'active') return void flush(); release(); handOver(); if (s === 'background') void flush(); });
if (Platform.OS === 'android') AppRegistry.registerHeadlessTask('VynexEnvoi', () => async () => {
  await flush(); const end = Date.now() + 8 * 60_000;
  while (pending() && Date.now() < end && AppState.currentState !== 'active') { await flush(); if (pending()) await new Promise((r) => setTimeout(r, 2000)); }
  if (AppState.currentState === 'active') alertes?.later?.(false); else handOver(); // rouverte entre-temps : elle s'en charge elle-même
});
