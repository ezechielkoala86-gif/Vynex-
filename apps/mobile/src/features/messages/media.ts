import * as DocumentPicker from 'expo-document-picker';
import { Directory, File, Paths } from 'expo-file-system';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';
import * as Location from 'expo-location';
import * as Sharing from 'expo-sharing';
import { Platform } from 'react-native';
import { toast } from '../../core/dialog';
import { link } from '../../core/db';
import { level } from '../../core/reseau';
import { usePrefs } from '../../core/theme';
import { fitVideo, posterOf } from '../../core/video';
import { MAX_VIDEO_S } from '../../core/videoPlan';
import { MAX_FILE, type LocalFile } from './outbox';

const tooBig = (n: number) => { if (n <= MAX_FILE) return false; toast('Fichier trop lourd : 50 Mo au maximum.'); return true; };
/** Poids d'un fichier, sans le lire en entier. */
const sizeOf = async (uri: string) => (Platform.OS !== 'web' && uri.startsWith('file:') && new File(uri).size) || (await (await fetch(uri)).arrayBuffer()).byteLength;
/** Photo réduite avant l'envoi, un peu plus si la connexion est très lente. Les GIF restent tels quels, sinon ils ne bougent plus. */
export async function shrink(uri: string, w: number, h: number, mime = 'image/jpeg', name = 'photo.jpg'): Promise<LocalFile> {
  if (mime === 'image/gif') return { uri, mime, size: await sizeOf(uri), name, w, h };
  const eco = usePrefs.getState().saver, slow = level() === 2, max = eco ? 1000 : slow ? 1280 : 1600, k = Math.min(1, max / Math.max(w, h, 1)), ctx = ImageManipulator.manipulate(uri);
  if (k < 1) ctx.resize({ width: Math.round(w * k), height: Math.round(h * k) });
  // Un PNG peut être transparent : en JPEG, le fond deviendrait noir
  const clear = mime === 'image/png' && Platform.OS === 'android', r = await (await ctx.renderAsync()).saveAsync({ compress: eco ? 0.6 : slow ? 0.65 : 0.8, format: clear ? SaveFormat.WEBP : SaveFormat.JPEG });
  const thumb = clear ? undefined : await ImageManipulator.manipulate(r.uri).resize(w >= h ? { width: 40 } : { height: 40 }).renderAsync().then((x) => x.saveAsync({ compress: 0.5, format: SaveFormat.JPEG, base64: true })).then((x) => x.base64?.replace(/^data:[^,]*,/, '').replace(/\s/g, '')).catch(() => undefined);
  return { ...(thumb && { thumb }), uri: r.uri, mime: clear ? 'image/webp' : 'image/jpeg', size: await sizeOf(r.uri), name: clear ? 'photo.webp' : 'photo.jpg', w: r.width, h: r.height };
}
/** Photo réduite d'un contenu signalé, assez grande pour que l'équipe puisse juger. */
export async function proofOf(bucket: 'attachments' | 'stories', path: string, open?: () => Promise<string>): Promise<string | undefined> {
  const r = await (await ImageManipulator.manipulate(open ? await open() : await link(bucket, path)).resize({ width: 480 }).renderAsync()).saveAsync({ compress: 0.5, format: SaveFormat.JPEG, base64: true });
  return r.base64?.replace(/^data:[^,]*,/, '').replace(/\s/g, '');
}
export type Picked = { kind: 'image' | 'video'; file: LocalFile };
async function convert(list: ImagePicker.ImagePickerAsset[], story = false): Promise<Picked[]> {
  const out: Picked[] = [];
  for (const a of list) {
    if (a.type === 'video') {
      const size = a.fileSize || new File(a.uri).size || 0, v = await fitVideo({ uri: a.uri, mime: a.mimeType ?? 'video/mp4', size, w: a.width, h: a.height, duration: (a.duration ?? 0) / 1000 }, story);
      if (v) out.push({ kind: 'video', file: { ...v, thumb: await posterOf(v.uri), name: v.uri === a.uri ? a.fileName ?? 'video.mp4' : 'video.mp4' } });
    }
    else { const f = await shrink(a.uri, a.width, a.height, a.mimeType, a.fileName ?? undefined); if (!tooBig(f.size)) out.push({ kind: 'image', file: f }); }
  }
  return out;
}
export async function pickMedia(only: ImagePicker.MediaType[] = ['images', 'videos'], many = true, story = false): Promise<Picked[]> {
  const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: only, allowsMultipleSelection: many, selectionLimit: many ? 10 : 1, quality: 1, videoMaxDuration: MAX_VIDEO_S });
  return r.canceled ? [] : convert(r.assets, story);
}
export async function takePhoto(video = false, story = false): Promise<Picked[]> {
  const p = await ImagePicker.requestCameraPermissionsAsync();
  if (!p.granted) { toast('Autorisez l\'appareil photo dans les réglages du téléphone.'); return []; }
  const r = await ImagePicker.launchCameraAsync({ mediaTypes: video ? ['images', 'videos'] : ['images'], quality: 1, videoMaxDuration: MAX_VIDEO_S });
  return r.canceled ? [] : convert(r.assets, story);
}
type Asset = ImagePicker.ImagePickerAsset;
/** Choisies pour une discussion, telles que la galerie ou l'appareil photo les rend. */
export async function pickAssets(): Promise<Asset[]> { const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images', 'videos'], allowsMultipleSelection: true, selectionLimit: 10, quality: 1, videoMaxDuration: MAX_VIDEO_S }); return r.canceled ? [] : r.assets; }
export async function shootAsset(): Promise<Asset[]> {
  if (!(await ImagePicker.requestCameraPermissionsAsync()).granted) { toast('Autorisez l\'appareil photo dans les réglages du téléphone.'); return []; }
  const r = await ImagePicker.launchCameraAsync({ mediaTypes: ['images', 'videos'], quality: 1, videoMaxDuration: MAX_VIDEO_S }); return r.canceled ? [] : r.assets;
}
/** Affichées tout de suite dans la discussion, puis allégées derrière, l'une après l'autre : « ready » les laisse partir. Vide : celle-là ne partira pas. */
export async function sendAssets(list: Asset[], show: (kind: 'image' | 'video', file: LocalFile) => string, ready: (id: string, f: LocalFile | null, why: string) => void) {
  const jobs: (() => Promise<void>)[] = []; let bad: unknown;
  for (const a of list) {
    try {
      if (a.type === 'video') {
        const v = await fitVideo({ uri: a.uri, mime: a.mimeType ?? 'video/mp4', size: a.fileSize || new File(a.uri).size || 0, w: a.width, h: a.height, duration: (a.duration ?? 0) / 1000 }); if (!v) continue;
        const f: LocalFile = { ...v, name: v.uri === a.uri ? a.fileName ?? 'video.mp4' : 'video.mp4' }, id = show('video', f); jobs.push(async () => ready(id, { ...f, thumb: await posterOf(v.uri) }, ''));
      } else {
        const id = show('image', { uri: a.uri, mime: a.mimeType ?? 'image/jpeg', size: a.fileSize ?? 1, name: a.fileName ?? 'photo.jpg', w: a.width, h: a.height });
        jobs.push(async () => { try { const f = await shrink(a.uri, a.width, a.height, a.mimeType, a.fileName ?? undefined); if (f.size > MAX_FILE) ready(id, null, 'Fichier trop lourd : 50 Mo au maximum.'); else ready(id, f, ''); } catch { ready(id, null, 'Photo impossible à préparer. Réessayez.'); } });
      }
    } catch (e) { bad ??= e; } // les autres partent quand même, puis on le dit
  }
  for (const go of jobs) await go(); if (bad) throw bad;
}
export async function pickDocs(): Promise<LocalFile[]> {
  const r = await DocumentPicker.getDocumentAsync({ multiple: true, copyToCacheDirectory: true });
  return r.canceled ? [] : r.assets.map((a) => ({ uri: a.uri, mime: a.mimeType ?? 'application/octet-stream', size: a.size ?? 1, name: a.name })).filter((f) => !tooBig(f.size));
}
/** Position envoyée une seule fois, à la demande. Rien n'est suivi ensuite. */
export async function whereAmI(): Promise<{ lat: number; lng: number } | null> {
  if (!(await Location.requestForegroundPermissionsAsync()).granted) { toast('Autorisez la position dans les réglages du téléphone.'); return null; }
  const { coords: x } = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
  return { lat: Number(x.latitude.toFixed(5)), lng: Number(x.longitude.toFixed(5)) };
}
/** Télécharge un fichier privé puis ouvre le menu du téléphone : ouvrir, enregistrer, partager. */
export async function openFile(path: string, name?: string | null, mime?: string) {
  const dir = new Directory(Paths.cache, 'vynex'); if (!dir.exists) dir.create({ intermediates: true });
  const f = new File(dir, (name || path.split('/').pop()!).replace(/[^\p{L}\p{N}._ -]/gu, '_')); if (f.exists) f.delete();
  const got = await File.downloadFileAsync(await link('attachments', path), f);
  await Sharing.shareAsync(got.uri, { mimeType: mime, dialogTitle: name ?? undefined });
}
