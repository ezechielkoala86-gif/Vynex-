import AsyncStorage from '@react-native-async-storage/async-storage';
import { randomUUID } from 'expo-crypto';
import { AppState } from 'react-native';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { client, rpc } from '../../core/db';
import { why } from '../../core/dialog';
import { supabase } from '../../core/supabase';
import type { Kind, Payload } from './data';

export type LocalFile = { uri: string; mime: string; size: number; name: string; w?: number; h?: number; duration?: number };
export type Out = { id: string; me: string; conv: string; kind: Kind; body: string; payload?: Payload; reply?: string | null; ttl?: number | null; file?: LocalFile; at: number; failed?: string };
export const MAX_FILE = 50e6;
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
async function deliver(o: Out) {
  const base = { p_id: o.id, p_conversation: o.conv, p_body: o.body, p_kind: o.kind, p_reply: o.reply ?? null, p_ttl_seconds: o.ttl || null };
  if (!o.file) return rpc('send_message', { ...base, p_payload: o.payload ?? {} });
  const f = o.file, ext = EXT[f.mime] ?? /\.([a-z0-9]{1,5})$/i.exec(f.name)?.[1]?.toLowerCase() ?? 'bin', path = `${o.conv}/${o.me}/${o.id}.${ext}`;
  const { error } = await supabase.storage.from('attachments').upload(path, await (await fetch(f.uri)).arrayBuffer(), { contentType: f.mime });
  if (error && !/exists|duplicate/i.test(error.message)) throw error; // déjà envoyé lors d'un essai précédent
  return rpc('send_file', { ...base, p_path: path, p_mime: f.mime, p_size: f.size, p_name: f.name, p_width: f.w ?? null, p_height: f.h ?? null, p_duration: f.duration ?? null });
}
let running = false, timer: ReturnType<typeof setTimeout> | undefined;
export async function flush(): Promise<void> {
  if (running) return;
  running = true; clearTimeout(timer);
  try {
    const { data } = await supabase.auth.getSession(), me = data.session?.user.id;
    for (;;) {
      const o = useOutbox.getState().list.find((x) => !x.failed && x.me === me);
      if (!me || !o) break;
      try { await deliver(o); await client.invalidateQueries({ queryKey: ['msgs', o.conv] }); useOutbox.getState().drop(o.id); void client.invalidateQueries({ queryKey: ['inbox'] }); }
      catch (e) { if (offline(e)) { timer = setTimeout(() => void flush(), 8000); break; } useOutbox.getState().patch(o.id, { failed: /size|large|exceeded/i.test((e as Error).message) ? 'Fichier trop lourd.' : why(e) }); }
    }
  } finally { running = false; }
}
export const retry = (id: string) => { useOutbox.getState().patch(id, { failed: undefined }); void flush(); };
AppState.addEventListener('change', (s) => { if (s === 'active') void flush(); });
