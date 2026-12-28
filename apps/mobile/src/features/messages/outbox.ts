import AsyncStorage from '@react-native-async-storage/async-storage';
import { randomUUID } from 'expo-crypto';
import { AppState, Platform } from 'react-native';
import * as Disk from 'expo-file-system/legacy';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { client, rpc } from '../../core/db';
import { why } from '../../core/dialog';
import { tell } from '../../core/push';
import { supabase, token } from '../../core/supabase';
import type { Kind, Payload } from './data';

export type LocalFile = { uri: string; mime: string; size: number; name: string; w?: number; h?: number; duration?: number; wave?: number[]; thumb?: string };
export type Out = { id: string; me: string; conv: string; kind: Kind; body: string; payload?: Payload; reply?: string | null; ttl?: number | null; file?: LocalFile; at: number; failed?: string; sent?: boolean };
export const MAX_FILE = 50e6;
/** Fichiers envoyés depuis ce téléphone : affichés tels quels, sans les retélécharger ni montrer un cadre vide. */
export const sentFiles = new Map<string, LocalFile>();
/** Progression des gros envois, en pourcentage. */
export const useUp = create<Record<string, number>>()(() => ({}));
const big = (o: Out) => (o.file?.size ?? 0) > 4e6;
/** Au-delà, le fichier part sans limite de temps totale : en connexion lente, il n'est pas coupé puis recommencé. */
const long = (size: number) => size > 200_000 && Platform.OS !== 'web';
type Store = { list: Out[]; add: (o: Omit<Out, 'id' | 'at'>) => void; drop: (id: string) => void; patch: (id: string, p: Partial<Out>) => void };
/** File d'attente gardée dans le téléphone : un message écrit sans réseau part au retour de la connexion. */
export const useOutbox = create<Store>()(persist((set) => ({
  list: [],
  add: (o) => { set((s) => ({ list: [...s.list, { ...o, id: randomUUID(), at: Date.now() }] })); void flush(); },
  drop: (id) => set((s) => ({ list: s.list.filter((x) => x.id !== id) })),
  patch: (id, p) => set((s) => ({ list: s.list.map((x) => (x.id === id ? { ...x, ...p } : x)) })),
}), { name: 'vynex.outbox', storage: createJSONStorage(() => AsyncStorage), partialize: (s) => ({ list: s.list }) }));

const EXT: Record<string, string> = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/gif': 'gif', 'image/webp': 'webp', 'video/mp4': 'mp4', 'audio/mp4': 'm4a', 'application/pdf': 'pdf' };
const offline = (e: unknown) => { const x = e as { code?: string; message?: string; name?: string; statusCode?: string }; return !x?.code && !x?.statusCode && /network|fetch|timeout|abort|load failed/i.test(`${x?.name} ${x?.message}`); };
/** Envoi d'un fichier, au fur et à mesure s'il est lourd. */
export async function sendMedia(bucket: 'stories', id: string, path: string, f: LocalFile) {
  const e = long(f.size) ? await stream(id, path, f, bucket) : (await supabase.storage.from(bucket).upload(path, await (await fetch(f.uri)).arrayBuffer(), { contentType: f.mime })).error;
  useUp.setState({ [id]: 100 }); if (e) throw e;
}
/** Gros fichier : lu sur le disque au fur et à mesure, sans remplir la mémoire du téléphone. */
async function stream(id: string, path: string, f: LocalFile, bucket = 'attachments'): Promise<Error | null> {
  const key = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ?? '';
  try {
    const jeton = await token();
    const r = await Disk.createUploadTask(`${process.env.EXPO_PUBLIC_SUPABASE_URL}/storage/v1/object/${bucket}/${path}`, f.uri, { httpMethod: 'POST', uploadType: Disk.FileSystemUploadType.BINARY_CONTENT, headers: { Authorization: `Bearer ${jeton}`, apikey: key, 'Content-Type': f.mime } }, (p) => useUp.setState({ [id]: Math.min(99, Math.round((p.totalBytesSent / Math.max(1, p.totalBytesExpectedToSend)) * 100)) })).uploadAsync();
    if (!r) throw new Error('interrompu');
    if (r.status < 300) return null;
    const j = (() => { try { return JSON.parse(r.body) as { message?: string }; } catch { return null; } })();
    return Object.assign(new Error(j?.message ?? 'Envoi refusé'), { statusCode: String(r.status) });
  } catch { throw new Error('network'); } // réseau coupé : on réessaiera
}
async function deliver(o: Out) {
  const base = { p_id: o.id, p_conversation: o.conv, p_body: o.body, p_kind: o.kind, p_reply: o.reply ?? null, p_ttl_seconds: o.ttl || null };
  if (!o.file) return rpc('send_message', { ...base, p_payload: o.payload ?? {} });
  const f = o.file, ext = EXT[f.mime] ?? /\.([a-z0-9]{1,5})$/i.exec(f.name)?.[1]?.toLowerCase() ?? 'bin', path = `${o.conv}/${o.me}/${o.id}.${ext}`;
  const error = long(f.size) ? await stream(o.id, path, f) : (await supabase.storage.from('attachments').upload(path, await (await fetch(f.uri)).arrayBuffer(), { contentType: f.mime })).error;
  if (error && !/exists|duplicate/i.test(error.message)) throw error; // déjà envoyé lors d'un essai précédent
  if (o.payload?.once) return rpc('send_once', { p_id: o.id, p_conversation: o.conv, p_kind: o.kind, p_path: path, p_mime: f.mime, p_size: f.size, p_width: f.w ?? null, p_height: f.h ?? null, p_duration: f.duration ?? null, p_ttl_seconds: o.ttl || null });
  if (o.kind === 'image' || o.kind === 'video') sentFiles.set(o.id, f);
  const done = await rpc('send_file', { ...base, p_path: path, p_mime: f.mime, p_size: f.size, p_name: f.name, p_width: f.w ?? null, p_height: f.h ?? null, p_duration: f.duration ?? null, ...(f.wave && { p_wave: f.wave }) });
  if (f.thumb) await rpc('add_poster', { m: o.id, p_thumb: f.thumb }).catch(() => {}); // l'aperçu est un plus : son échec ne bloque pas l'envoi
  return done;
}
const running = { gros: false, petit: false }; let timer: ReturnType<typeof setTimeout> | undefined;
/** Deux voies : une longue vidéo n'empêche pas les messages suivants de partir. */
export const flush = async () => { clearTimeout(timer); if (!running.petit) for (const o of useOutbox.getState().list) if (o.sent && Date.now() - o.at > 60_000) useOutbox.getState().drop(o.id); // app fermée juste après l'envoi
  await Promise.all([lane('petit'), lane('gros')]); };
async function lane(k: 'gros' | 'petit'): Promise<void> {
  if (running[k]) return;
  running[k] = true;
  try {
    const { data } = await supabase.auth.getSession(), me = data.session?.user.id;
    for (;;) {
      const o = useOutbox.getState().list.find((x) => !x.failed && !x.sent && x.me === me && big(x) === (k === 'gros'));
      if (!me || !o) break;
      try { await deliver(o); void tell('message', o.id); useOutbox.getState().patch(o.id, { sent: true }); void client.invalidateQueries({ queryKey: ['msgs', o.conv] }).finally(() => useOutbox.getState().drop(o.id)); void client.invalidateQueries({ queryKey: ['inbox'] }); }
      catch (e) { if (offline(e) || (e as { code?: string }).code === '54000') { timer = setTimeout(() => void flush(), 8000); break; } useOutbox.getState().patch(o.id, { failed: /size|large|exceeded/i.test((e as Error).message) ? 'Fichier trop lourd.' : why(e) }); }
    }
  } finally { running[k] = false; }
}
export const retry = (id: string) => { useOutbox.getState().patch(id, { failed: undefined }); void flush(); };
AppState.addEventListener('change', (s) => { if (s === 'active') void flush(); });
