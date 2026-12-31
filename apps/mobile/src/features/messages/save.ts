import AsyncStorage from '@react-native-async-storage/async-storage';
import { Directory, DownloadTask, File, FileMode, Paths, type FileHandle } from 'expo-file-system';
import { Asset, requestPermissionsAsync } from 'expo-media-library';
import * as Sharing from 'expo-sharing';
import { clearVideoCacheAsync, setVideoCacheSizeAsync } from 'expo-video';
import { Platform } from 'react-native';
import { create } from 'zustand';
import { link } from '../../core/db';
import { toast, why } from '../../core/dialog';
import { summaryFirst } from '../../core/mp4';
import { calm, useNet } from '../../core/reseau';
import type { Msg } from './data';
import { coffre } from '../../core/coffre';
import type { LocalFile } from './outbox';
import { extOf } from './scellePlan';

/** Fichiers envoyés depuis ce téléphone : affichés tels quels, sans les retélécharger ni montrer un cadre vide. « copies » : ceux déjà retrouvés sur le disque. */
export const sentFiles = new Map<string, LocalFile>(), copies = new Map<string, string>();
/** Un seul téléchargement à la fois, avec sa progression visible. Toucher plusieurs fois ne relance rien. */
export type Job = { id: string; goal: 'save' | 'share'; what: string; pct: number };
export const useSave = create<{ job: Job | null }>(() => ({ job: null }));
let task: DownloadTask | null = null, turn = 0;
const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms)), over = () => new Error('annulé');

/** Nom simple et unique : la galerie et les autres apps refusent certains caractères. */
export function fileName(m: Pick<Msg, 'id' | 'kind' | 'created_at' | 'payload'>): string {
  const ext = m.payload.fk ? extOf(m.payload.mime, m.payload.name) : (m.payload.path?.split('.').pop() || 'bin').toLowerCase();
  if (m.kind === 'video' || m.kind === 'image' || m.kind === 'gif') return `Vynex-${m.created_at.slice(0, 10)}-${m.id.slice(0, 6)}.${ext}`;
  return (m.payload.name || `document.${ext}`).replace(/[^\p{L}\p{N}._ -]/gu, '_').slice(-120);
}
/** Copie sur le téléphone. Déjà téléchargée : rien n'est redemandé au réseau. */
async function local(m: Msg, me: number): Promise<File> {
  const dir = new Directory(Paths.cache, 'vynex', m.id); if (!dir.exists) dir.create({ intermediates: true });
  const name = fileName(m), done = new File(dir, name); if (done.exists && done.size) return done;
  const size = m.payload.size ?? 0; if (Paths.availableDiskSpace > 0 && Paths.availableDiskSpace < size * 2 + 2e7) throw new Error('Pas assez de place sur le téléphone. Libérez de l\'espace puis réessayez.');
  for (let go = 0; ; go++) {
    const part = new File(dir, `${Date.now()}.part`);
    try {
      const url = await link('attachments', m.payload.path!); if (me !== turn) throw over();
      task = new DownloadTask(url, part, { onProgress: (p) => { const all = p.totalBytes > 0 ? p.totalBytes : size, j = useSave.getState().job, pct = all ? Math.min(99, Math.floor((p.bytesWritten / all) * 100)) : 0; if (j && me === turn && pct !== j.pct) useSave.setState({ job: { ...j, pct } }); } });
      await task.downloadAsync(); if (me !== turn) throw over();
      if (!part.size) throw new Error('vide');
      if (m.payload.fk) { try { await coffre!.openFile(part.uri, m.payload.fk, new File(dir, name).uri, ''); } finally { if (part.exists) part.delete(); } } else await part.move(new File(dir, name)); return new File(dir, name);
    } catch (e) {
      try { if (part.exists) part.delete(); } catch { /* rien */ }
      if (me !== turn) throw over();
      if (go >= 1) throw new Error('Téléchargement interrompu. Vérifiez votre connexion et réessayez.');
      await wait(1500); if (me !== turn) throw over();
    } finally { task = null; }
  }
}
/* ── Discussions chiffrées : le fichier arrive fermé, et s'ouvre sur le téléphone ── */
const opening = new Map<string, Promise<string>>(), SHORT = 'ephemere';
/** Avancement, de 0 à 100, d'une photo ou d'une vidéo chiffrée qu'on est en train de recevoir. */
export const useGet = create<Record<string, number>>()(() => ({}));
/** Copie d'un fichier reçu, à part de l'original : elle peut partir ailleurs. */
export async function copyOut(m: Msg): Promise<string> { const uri = await clearFile(m); if (Platform.OS === 'web') return uri; const to = new File(Paths.cache, 'vynex', `transfert-${Date.now()}-${m.id.slice(0, 6)}.${extOf(m.payload.mime, m.payload.name ?? m.payload.path)}`); await new File(uri).copy(to); return to.uri; }
/** Fichier ouvert d'un message chiffré. Déjà sur le téléphone : rien n'est redemandé. Deux demandes en même temps n'en font qu'une. */
export function clearFile(m: Pick<Msg, 'id' | 'kind' | 'created_at' | 'payload'> & { expires_at?: string | null }, urgent = true): Promise<string> {
  const old = opening.get(m.id); if (old) return old; const p = fetchClear(m, urgent).finally(() => { opening.delete(m.id); useGet.setState((s) => { const { [m.id]: _, ...rest } = s; return rest; }, true); }); opening.set(m.id, p); return p;
}
async function fetchClear(m: Pick<Msg, 'id' | 'kind' | 'created_at' | 'payload'> & { expires_at?: string | null }, urgent: boolean): Promise<string> {
  const { path, fk, mime, size = 0 } = m.payload; if (!path || (fk && !coffre)) throw new Error('Fichier indisponible.');
  if (Platform.OS === 'web') return fk ? coffre!.openFile(await link('attachments', path), fk, '', mime ?? '') : link('attachments', path);
  // Message temporaire : son fichier va dans un dossier vidé à chaque ouverture de l'app
  const dir = m.expires_at ? new Directory(Paths.cache, 'vynex', SHORT, m.id) : new Directory(Paths.cache, 'vynex', m.id), to = new File(dir, fileName(m)); if (to.exists && to.size) return to.uri; if (!dir.exists) dir.create({ intermediates: true });
  if (!urgent) await calm(); if (Paths.availableDiskSpace > 0 && Paths.availableDiskSpace < size * 2 + 2e7) throw new Error('Pas assez de place sur le téléphone. Libérez de l\'espace puis réessayez.');
  const part = new File(dir, `${Date.now()}.part`);
  try {
    await new DownloadTask(await link('attachments', path), part, { onProgress: (p) => { const all = p.totalBytes > 0 ? p.totalBytes : size, pct = all ? Math.min(99, Math.floor((p.bytesWritten / all) * 100)) : 0; if (useGet.getState()[m.id] !== pct) useGet.setState({ [m.id]: pct }); } }).downloadAsync();
    if (!part.size) throw new Error('vide'); if (fk) return await coffre!.openFile(part.uri, fk, to.uri, ''); await part.move(to); return new File(dir, fileName(m)).uri;
  } finally { try { if (part.exists) part.delete(); } catch { /* rien */ } }
}
/** Enregistre dans la galerie, ou ouvre le menu de partage du téléphone. */
export async function keepFile(m: Msg, goal: Job['goal']) {
  if (!m.payload.path) return;
  if (useSave.getState().job) return toast('Un téléchargement est déjà en cours.');
  const me = ++turn, what = m.kind === 'video' ? 'Vidéo' : m.kind === 'image' || m.kind === 'gif' ? 'Photo' : 'Document';
  useSave.setState({ job: { id: m.id, goal, what, pct: 0 } });
  try {
    // Android 11 et plus : une app peut ajouter à la galerie sans autorisation, et Vynex ne lit pas les autres photos
    if (goal === 'save' && !(Platform.OS === 'web' || (Platform.OS === 'android' && Number(Platform.Version) >= 30)) && !(await requestPermissionsAsync(true)).granted) throw new Error('Autorisez Vynex à enregistrer des photos dans les réglages du téléphone.');
    const f = await local(m, me); if (me !== turn) return;
    if (goal === 'save') { await Asset.create(f.uri); if (me === turn) useSave.setState({ job: null }); toast(`${what} enregistrée dans la galerie`); return; }
    useSave.setState({ job: null }); // le menu du téléphone prend la suite : plus rien ne doit bloquer l'app
    await Sharing.shareAsync(f.uri, { mimeType: m.payload.mime, dialogTitle: m.payload.name ?? undefined }).catch((e: Error) => { throw new Error(/another share|in progress/i.test(e.message) ? 'Le menu de partage est déjà ouvert.' : 'Aucune app ne peut ouvrir ce fichier.'); });
  } catch (e) { if (me === turn) { useSave.setState({ job: null }); toast(why(e)); } }
}
export function stopSave() { if (!useSave.getState().job) return; turn++; useSave.setState({ job: null }); try { task?.cancel(); } catch { /* déjà fini */ } }
/** Copie déjà présente : la photo ou la vidéo se revoit sans connexion. */
export function savedCopy(m: Msg | null): string | undefined { if (!m?.payload.path || Platform.OS === 'web') return undefined; try { const f = new File(Paths.cache, 'vynex', m.id, fileName(m)); return f.exists && f.size ? f.uri : undefined; } catch { return undefined; } }
const inside = (uri: string) => uri.startsWith(Paths.cache.uri);
/** Ce que j'ai envoyé reste sur mon téléphone, à la place d'un fichier téléchargé : le revoir ne demande ni attente ni données. Rend sa nouvelle adresse. */
export async function keepMine(m: Msg, uri: string): Promise<string | undefined> {
  if (Platform.OS === 'web' || !m.payload.path || m.expires_at || m.payload.once) return undefined;
  try {
    const dir = new Directory(Paths.cache, 'vynex', m.id), to = new File(dir, fileName(m)), from = new File(uri); if (!dir.exists) dir.create({ intermediates: true });
    if (!to.exists) { if (!from.exists) return undefined; if (inside(uri)) await from.move(to); else await from.copy(to); }
    return new File(dir, fileName(m)).uri;
  } catch { return undefined; }
}
/** Message supprimé : sa copie part aussi. */
export function dropCopy(id: string) { sentFiles.delete(id); copies.delete(id); if (Platform.OS === 'web') return; try { const d = new Directory(Paths.cache, 'vynex', id), s = new Directory(Paths.cache, 'vynex', SHORT, id), v = new File(Paths.cache, 'vynex', `${id}.m4a`); if (d.exists) d.delete(); if (s.exists) s.delete(); if (v.exists) v.delete(); } catch { /* rien */ } }
/* ── Vidéos reçues, préparées d'avance. En Wi-Fi : jusqu'à 30 Mo. En données mobiles : seulement les petites et avec une bonne connexion, les données coûtent cher ── */
let films: Msg[] = [], fetching = false, film: DownloadTask | null = null;
export function readyFilms(l: Msg[]) { if (Platform.OS === 'web') return; films = l.filter((m) => m.kind === 'video' && m.payload.path && !m.payload.once && !m.deleted_at && !m.expires_at && (m.payload.size ?? 0) <= 30e6).slice(0, 4); void fetchFilms(); }
const worth = (m: Msg) => useNet.getState().free || (!useNet.getState().level && (m.payload.size ?? 0) <= 8e6);
async function fetchFilms() {
  if (fetching) return; fetching = true;
  try {
    while (films.length) {
      await calm(); const m = films.shift(); if (!m || savedCopy(m) || !worth(m)) continue;
      const dir = new Directory(Paths.cache, 'vynex', m.id); if (!dir.exists) dir.create({ intermediates: true }); const part = new File(dir, 'avance.part'), to = new File(dir, fileName(m)); if (part.exists) part.delete();
      try { film = new DownloadTask(await link('attachments', m.payload.path!), part, {}); await film.downloadAsync(); if (part.exists && part.size && !to.exists) { if (m.payload.fk) { await coffre!.openFile(part.uri, m.payload.fk, to.uri, ''); part.delete(); } else await part.move(to); } } catch { try { if (part.exists) part.delete(); } catch { /* rien */ } } finally { film = null; }
    }
  } catch { films = []; } finally { fetching = false; }
}
/** Une vidéo se lit : tout le réseau est pour elle. */
export function holdFilms() { films = []; try { film?.cancel(); } catch { /* déjà fini */ } }
// Le Wi-Fi est quitté : on ne continue pas sur les données mobiles
useNet.subscribe((s, old) => { if (old.free && !s.free) holdFilms(); });

/** Ménage, une fois par ouverture : au-delà de 400 Mo de copies, les plus anciennes s'en vont. Les fichiers de travail de plus d'un jour aussi, sauf ceux qui attendent de partir. */
export async function tidyFiles(waiting: string[]) {
  if (Platform.OS === 'web') return; const breath = () => new Promise<void>((r) => setTimeout(r, 30)), old = Date.now() - 864e5, kept = (name: string) => waiting.some((u) => u.includes(`/${name}`));
  // Vidéos déjà regardées : 200 Mo au plus, au lieu d'un gigaoctet d'origine
  if (!(await AsyncStorage.getItem('vynex.films').catch(() => '1'))) await setVideoCacheSizeAsync(2e8).then(() => AsyncStorage.setItem('vynex.films', '1')).catch(() => {});
  try { const s = new Directory(Paths.cache, 'vynex', SHORT); if (s.exists) s.delete(); } catch { /* rien */ }
  try {
    for (const name of ['ImagePicker', 'ImageManipulator', 'DocumentPicker', 'Audio']) {
      const d = new Directory(Paths.cache, name); if (!d.exists) continue;
      for (const x of d.list()) { const at = x instanceof File ? x.lastModified : x.info().modificationTime; if (at && at < old && !kept(x.name)) x.delete(); await breath(); }
    }
    const root = new Directory(Paths.cache, 'vynex'), l: { x: File | Directory; size: number; at: number }[] = []; if (!root.exists) return;
    for (const x of root.list()) { if (x.name === 'stories') continue; const at = (x instanceof File ? x.lastModified : x.info().modificationTime) ?? 0; l.push({ x, at, size: x.size ?? 0 }); if (l.length % 8 === 0) await breath(); }
    let all = l.reduce((a, b) => a + b.size, 0); if (all <= 4e8) return;
    for (const { x, size, at } of l.sort((a, b) => a.at - b.at)) { if (all <= 3e8) break; if (at > old || kept(x.name)) continue; x.delete(); all -= size; await breath(); }
  } catch { /* rien d'urgent */ }
}
/** Prépare une vidéo pour qu'elle démarre vite chez les autres : son sommaire passe au début. Lue et écrite par petits blocs, l'app reste libre pendant ce temps. */
export async function quickStart(uri: string): Promise<string> {
  if (Platform.OS === 'web') return uri;
  let a: FileHandle | undefined, b: FileHandle | undefined, out: File | undefined;
  try {
    const from = new File(uri), size = from.size ?? 0; if (!size || (Paths.availableDiskSpace > 0 && Paths.availableDiskSpace < size + 3e7)) return uri;
    a = from.open(FileMode.ReadOnly); const read = (at: number, len: number) => { a!.offset = at; return a!.readBytes(len); }, plan = await summaryFirst(read, size); if (!plan) return uri;
    const dir = new Directory(Paths.cache, 'vynex'); if (!dir.exists) dir.create({ intermediates: true });
    out = new File(dir, `film-${Date.now()}.mp4`); out.create({ overwrite: true }); b = out.open(FileMode.WriteOnly);
    for (const p of plan) { if ('bytes' in p) { await b.writeBytes(p.bytes); continue; } for (let at = p.at; at < p.at + p.len;) { const x = await read(at, Math.min(1_000_000, p.at + p.len - at)); if (!x.length) throw new Error('lecture'); await b.writeBytes(x); at += x.length; } }
    b.close(); b = undefined; if (new File(out.uri).size !== size) throw new Error('taille');
    return out.uri;
  } catch { try { b?.close(); b = undefined; if (out?.exists) out.delete(); } catch { /* rien */ } return uri; } finally { try { a?.close(); b?.close(); } catch { /* déjà fermés */ } }
}
/** À la déconnexion : aucun fichier de discussion ne reste dans l'app. Ceux de la galerie appartiennent à la personne. */
export function forgetFiles() { stopSave(); holdFilms(); sentFiles.clear(); copies.clear(); try { const d = new Directory(Paths.cache, 'vynex'); if (d.exists) d.delete(); } catch { /* rien */ } if (Platform.OS !== 'web') void clearVideoCacheAsync().catch(() => {}); }
