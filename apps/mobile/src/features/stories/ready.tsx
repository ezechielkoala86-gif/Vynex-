import { Directory, DownloadTask, File, Paths } from 'expo-file-system';
import { useEffect } from 'react';
import { Platform, View } from 'react-native';
import { client, link, usePicture } from '../../core/db';
import { Pic } from '../../core/pic';
import { level, useNet } from '../../core/reseau';
import { usePrefs } from '../../core/theme';
import { useStories, type Story } from './data';

/** Stories préparées d'avance sur le téléphone : la vidéo part dès qu'on touche, sans attendre le réseau. */
const MAX = 30e6, folder = () => new Directory(Paths.cache, 'vynex', 'stories'), nameOf = (s: Story) => `${s.id}.mp4`;
let queue: Story[] = [], busy = false, held = false, task: DownloadTask | null = null;
export function readyFile(s?: Story): string | undefined { if (!s || s.kind !== 'video' || Platform.OS === 'web') return undefined; try { const f = new File(folder(), nameOf(s)); return f.exists && f.size ? f.uri : undefined; } catch { return undefined; } }
async function work() {
  if (busy) return; busy = true;
  try {
    while (!held && !level() && queue.length) {
      const s = queue[0]; if (readyFile(s)) { queue.shift(); continue; }
      const dir = folder(); if (!dir.exists) dir.create({ intermediates: true });
      const part = new File(dir, `${s.id}.part`); if (part.exists) part.delete();
      try {
        const url = await link('stories', s.media_path!); if (held) break;
        task = new DownloadTask(url, part, { onProgress: (p) => { if (p.totalBytes > MAX) task?.cancel(); } }); await task.downloadAsync();
        if (part.exists && part.size) await part.move(new File(dir, nameOf(s)));
      } catch { try { if (part.exists) part.delete(); } catch { /* rien */ } if (held || level()) break; } finally { task = null; }
      queue = queue.filter((x) => x.id !== s.id);
    }
  } catch { queue = []; /* plus de place : les stories se lisent en direct */ } finally { busy = false; }
}
/** Une story se lit en direct : tout le réseau est pour elle. */
export function holdReady(on: boolean) { held = on; if (on) { try { task?.cancel(); } catch { /* déjà fini */ } } else setTimeout(() => void work(), 300); }
/** Connexion devenue lente : les stories attendent, les messages passent. */
useNet.subscribe((s, old) => { if (s.level === old.level) return; if (s.level) { try { task?.cancel(); } catch { /* déjà fini */ } } else if (!held && queue.length) void work(); });
function tidy(keep: Story[]) { try { const d = folder(); if (d.exists) for (const f of d.list()) if (!keep.some((s) => f.name.startsWith(s.id))) f.delete(); } catch { /* rien */ } }
const Warm = ({ path }: { path: string }) => { const url = usePicture('stories', path).data; return url ? <Pic uri={url} style={{ width: 2, height: 2 }} /> : null; };

export function StoryReady() {
  const { q, others, mine } = useStories(), good = useNet((s) => !s.level), auto = usePrefs((s) => s.autoPhotos && !s.saver) && good, all = [...others, ...(mine ? [mine] : [])], fresh = others.filter((g) => !g.seen).flatMap((g) => g.items), list = [...fresh, ...all.flatMap((g) => g.items).filter((s) => !fresh.includes(s))].filter((s) => s.media_path).slice(0, 8), key = list.map((s) => s.id).join();
  useEffect(() => {
    if (!q.data) return; const films = list.filter((s) => s.kind === 'video'); if (Platform.OS !== 'web') tidy(q.data);
    // Le lien est demandé d'avance dans tous les cas : c'est léger
    if (good) for (const s of films) if (!readyFile(s)) void client.prefetchQuery({ queryKey: ['link', 'stories', s.media_path], staleTime: 2_900_000, queryFn: () => link('stories', s.media_path!) });
    if (!auto || Platform.OS === 'web') return; queue = films; const t = setTimeout(() => void work(), 1500); return () => clearTimeout(t);
  }, [key, auto]);
  return <View pointerEvents="none" style={{ position: 'absolute', opacity: 0, left: 0, top: 0 }}>{auto && list.filter((s) => s.kind === 'image').map((s) => <Warm key={s.id} path={s.media_path!} />)}</View>;
}
