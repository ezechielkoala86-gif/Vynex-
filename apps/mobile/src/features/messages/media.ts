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
/** Photo réduite avant l'envoi, un peu plus si la connexion est très lente. Les GIF restent tels quels, sinon ils ne bougent plus. */
export async function shrink(uri: string, w: number, h: number, mime = 'image/jpeg', name = 'photo.jpg'): Promise<LocalFile> {
  if (mime === 'image/gif') return { uri, mime, size: (await (await fetch(uri)).arrayBuffer()).byteLength, name, w, h };
  const eco = usePrefs.getState().saver, slow = level() === 2, max = eco ? 1000 : slow ? 1280 : 1600, k = Math.min(1, max / Math.max(w, h, 1)), ctx = ImageManipulator.manipulate(uri);
  if (k < 1) ctx.resize({ width: Math.round(w * k), height: Math.round(h * k) });
  // Un PNG peut être transparent : en JPEG, le fond deviendrait noir
  const clear = mime === 'image/png' && Platform.OS === 'android', r = await (await ctx.renderAsync()).saveAsync({ compress: eco ? 0.6 : slow ? 0.65 : 0.8, format: clear ? SaveFormat.WEBP : SaveFormat.JPEG });
  const thumb = clear ? undefined : await ImageManipulator.manipulate(r.uri).resize(w >= h ? { width: 40 } : { height: 40 }).renderAsync().then((x) => x.saveAsync({ compress: 0.5, format: SaveFormat.JPEG, base64: true })).then((x) => x.base64?.replace(/^data:[^,]*,/, '').replace(/\s/g, '')).catch(() => undefined);
  return { ...(thumb && { thumb }), uri: r.uri, mime: clear ? 'image/webp' : 'image/jpeg', size: (await (await fetch(r.uri)).arrayBuffer()).byteLength, name: clear ? 'photo.webp' : 'photo.jpg', w: r.width, h: r.height };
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
