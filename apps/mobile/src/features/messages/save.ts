import { Directory, DownloadTask, File, Paths } from 'expo-file-system';
import { Asset, requestPermissionsAsync } from 'expo-media-library';
import * as Sharing from 'expo-sharing';
import { Platform } from 'react-native';
import { create } from 'zustand';
import { link } from '../../core/db';
import { toast, why } from '../../core/dialog';
import type { Msg } from './data';

/** Un seul téléchargement à la fois, avec sa progression visible. Toucher plusieurs fois ne relance rien. */
export type Job = { id: string; goal: 'save' | 'share'; what: string; pct: number };
export const useSave = create<{ job: Job | null }>(() => ({ job: null }));
let task: DownloadTask | null = null, turn = 0;
const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms)), over = () => new Error('annulé');

/** Nom simple et unique : la galerie et les autres apps refusent certains caractères. */
export function fileName(m: Pick<Msg, 'id' | 'kind' | 'created_at' | 'payload'>): string {
  const ext = (m.payload.path?.split('.').pop() || 'bin').toLowerCase();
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
      await part.move(new File(dir, name)); return new File(dir, name);
    } catch (e) {
      try { if (part.exists) part.delete(); } catch { /* rien */ }
      if (me !== turn) throw over();
      if (go >= 1) throw new Error('Téléchargement interrompu. Vérifiez votre connexion et réessayez.');
      await wait(1500); if (me !== turn) throw over();
    } finally { task = null; }
  }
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
/** Copie déjà présente : la vidéo se relit sans connexion. */
export function savedCopy(m: Msg | null): string | undefined { if (!m?.payload.path || Platform.OS === 'web') return undefined; try { const f = new File(Paths.cache, 'vynex', m.id, fileName(m)); return f.exists && f.size ? f.uri : undefined; } catch { return undefined; } }
/** À la déconnexion : aucun fichier de discussion ne reste dans l'app. Ceux de la galerie appartiennent à la personne. */
export function forgetFiles() { stopSave(); try { const d = new Directory(Paths.cache, 'vynex'); if (d.exists) d.delete(); } catch { /* rien */ } }
