import { requireOptionalNativeModule } from 'expo';
import { Directory, File, Paths } from 'expo-file-system';
import { Platform } from 'react-native';
import { useWork } from './dialog';
import { usePrefs } from './theme';
import { MAX_BYTES, MAX_VIDEO_S, videoPlan } from './videoPlan';

type Native = { compress(input: string, output: string, w: number, h: number, bitrate: number): Promise<void>; progress(): Promise<number>; cancel(): Promise<void>; poster(input: string, size: number): Promise<string | null> };
const native = requireOptionalNativeModule<Native>('VynexVideo'); // absent sur iPhone et dans le navigateur

/** Image de la vidéo, en base64. Vide si le téléphone n'y arrive pas : la vidéo part quand même. */
export async function posterOf(uri: string): Promise<string | undefined> {
  if (!native?.poster) return undefined;
  for (const size of [320, 200]) try { const t = await Promise.race([native.poster(uri, size), new Promise<null>((r) => setTimeout(() => r(null), 15_000))]); if (!t) return undefined; if (t.length <= 45_000) return t; } catch { return undefined; }
  return undefined;
}
export type Film = { uri: string; mime: string; size: number; w: number; h: number; duration: number };
/** Allège une vidéo longue ou lourde avant l'envoi. null : la personne a annulé. */
export async function fitVideo(v: Film, story = false): Promise<Film | null> {
  if (v.duration > MAX_VIDEO_S + 5) throw new Error('Vidéo trop longue : 10 minutes au maximum.');
  const plan = videoPlan({ s: v.duration, w: v.w, h: v.h, size: v.size, mime: v.mime }, usePrefs.getState().saver, story);
  if (!plan) return v;
  const heavy = () => { if (v.size > MAX_BYTES) throw new Error('Cette vidéo est trop lourde, et votre téléphone n\'arrive pas à l\'alléger.'); return v; };
  if (!native || Platform.OS === 'web') return heavy();
  const dir = new Directory(Paths.cache, 'vynex'); if (!dir.exists) dir.create({ intermediates: true });
  const out = new File(dir, `video-${Date.now()}.mp4`); let stopped = false;
  const show = (pct: number) => useWork.setState({ work: { title: 'Préparation de la vidéo', text: 'Vynex l\'allège pour qu\'elle parte plus vite. Gardez l\'app ouverte.', pct, cancel: () => { stopped = true; void native.cancel(); } } });
  show(0); const t = setInterval(() => void native.progress().then((p) => { if (!stopped) show(p); }).catch(() => {}), 500);
  try {
    await native.compress(v.uri, decodeURIComponent(out.uri.replace(/^file:\/\//, '')), plan.w, plan.h, plan.bitrate);
    const size = out.size ?? 0;
    if (!size || (size >= v.size && v.size <= MAX_BYTES)) return v;
    if (size > MAX_BYTES) throw new Error('Vidéo encore trop lourde. Choisissez une vidéo plus courte.');
    return { ...v, uri: out.uri, mime: 'video/mp4', size, w: plan.w, h: plan.h };
  } catch (e) {
    if (stopped) return null;
    if (/^Vidéo encore/.test((e as Error).message)) throw e;
    console.warn('Vidéo', e); return heavy();
  } finally { clearInterval(t); useWork.setState({ work: null }); }
}
