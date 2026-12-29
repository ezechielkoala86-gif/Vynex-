import { createAudioPlayer, setAudioModeAsync, type AudioPlayer } from 'expo-audio';
import { Directory, File, Paths } from 'expo-file-system';
import { Platform } from 'react-native';
import { create } from 'zustand';
import { coffre } from '../../core/coffre';
import { link } from '../../core/db';
import { calm } from '../../core/reseau';

/** Adresse sur le téléphone d'un vocal, ouvert s'il était chiffré. */
export const voiceFile = local;
/** Un seul lecteur pour toute l'app : un vocal à la fois, créé au moment d'écouter. Rien n'est téléchargé avant. */
export const useVoice = create<{ id: string; phase: 'off' | 'load' | 'play' | 'pause'; at: number; total: number; rate: number }>(() => ({ id: '', phase: 'off', at: 0, total: 0, rate: 1 }));
const set = useVoice.setState, wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
let p: AudioPlayer | null = null, timer: ReturnType<typeof setInterval> | undefined, run = 0;

const close = () => { clearInterval(timer); const old = p; p = null; try { old?.pause(); old?.remove(); } catch { /* déjà fermé */ } };
/** Arrête tout, avant un enregistrement ou en quittant la discussion. */
export const hush = () => { run++; close(); set({ id: '', phase: 'off', at: 0 }); };

const place = (id: string, path: string, fk?: string) => { const dir = new Directory(Paths.cache, 'vynex'); if (!dir.exists) dir.create({ intermediates: true }); return new File(dir, `${id}.${fk ? 'm4a' : path.split('.').pop()}`); };
const going = new Map<string, Promise<string>>();
/** Copie sur le téléphone : une coupure de réseau ne bloque plus l'écoute, et réécouter ne consomme pas de données. */
function local(id: string, path: string, fk?: string): Promise<string> {
  if (Platform.OS === 'web') return fk ? link('attachments', path).then((u) => coffre!.openFile(u, fk, '', 'audio/mp4')) : link('attachments', path);
  const old = going.get(id); if (old) return old; // déjà en route
  const p = fetchVoice(id, path, fk).finally(() => going.delete(id)); going.set(id, p); return p;
}
async function fetchVoice(id: string, path: string, fk?: string): Promise<string> {
  const f = place(id, path, fk); if (f.exists && f.size) return f.uri;
  if (f.exists) f.delete();
  const part = new File(f.parentDirectory, `${id}-${Date.now()}.part`);
  try {
    await Promise.race([File.downloadFileAsync(await link('attachments', path), part), wait(45_000).then(() => { throw new Error('délai'); })]);
    if (fk) { await coffre!.openFile(part.uri, fk, f.uri, ''); part.delete(); } else await part.move(f);
  } catch { try { if (part.exists) part.delete(); } catch { /* rien */ } throw new Error('Vocal non téléchargé. Vérifiez votre connexion et réessayez.'); }
  return place(id, path, fk).uri;
}
/** Mon vocal est déjà sur ce téléphone : l'écouter ne demande rien au réseau. */
export async function keepVoice(id: string, path: string, uri: string, fk?: string) { if (Platform.OS === 'web') return; try { const to = place(id, path, fk), from = new File(uri); if (!to.exists && from.exists) await from.move(to); } catch { /* il sera téléchargé */ } }
let queue: { id: string; path: string; fk?: string }[] = [], busy = false;
/** Vocaux reçus, préparés d'avance quand la connexion est bonne : ils sont légers, et se lancent dès qu'on touche. */
export async function readyVoices(l: { id: string; path: string; fk?: string }[]) {
  if (Platform.OS === 'web') return; queue = l; if (busy) return; busy = true;
  try { while (queue.length) { await calm(); const x = queue.shift(); if (x) await local(x.id, x.path, x.fk).catch(() => {}); } } finally { busy = false; }
}
const tick = (me: number) => {
  clearInterval(timer);
  timer = setInterval(() => {
    if (me !== run || !p) return clearInterval(timer);
    const s = p.currentStatus, total = s.duration || useVoice.getState().total;
    if (s.didJustFinish || (!s.playing && total > 0 && s.currentTime >= total - 0.15)) return hush();
    set({ at: s.currentTime, total, phase: s.playing || s.isBuffering ? 'play' : 'pause' });
  }, 200);
};
/** Lance un vocal. Lève une erreur claire si le téléphone refuse vraiment de le lire. */
export async function playVoice(id: string, path: string, duration = 0, uri?: string, from = 0, fk?: string) {
  hush(); const me = run; set({ id, phase: 'load', at: from, total: duration });
  try {
    const src = uri ?? await local(id, path, fk); if (me !== run) return;
    // Deuxième essai sans demander la priorité du son : une autre app peut la garder et bloquer la lecture
    for (const interruptionMode of ['doNotMix', 'mixWithOthers'] as const) {
      await setAudioModeAsync({ playsInSilentMode: true, allowsRecording: false, shouldRouteThroughEarpiece: false, interruptionMode }).catch(() => {});
      if (me !== run) return;
      p = createAudioPlayer({ uri: src }, { updateInterval: 200 }); p.volume = 1; p.muted = false;
      p.setPlaybackRate(useVoice.getState().rate); if (from) await p.seekTo(from).catch(() => {});
      if (me !== run || !p) return;
      p.play();
      for (let i = 0; i < 30; i++) { await wait(100); if (me !== run || !p) return; if (p.currentTime > from + 0.05 || p.currentStatus.didJustFinish) { tick(me); set({ phase: 'play' }); return; } }
      close();
    }
    throw new Error('Votre téléphone n\'arrive pas à lire ce vocal.');
  } catch (e) { if (me !== run) return; hush(); throw e; }
}
export const pauseVoice = () => { try { p?.pause(); set({ phase: 'pause' }); } catch { hush(); } };
export const resumeVoice = () => { try { p?.play(); set({ phase: 'play' }); } catch { hush(); } };
export const seekVoice = (s: number) => { set({ at: s }); void p?.seekTo(s).catch(() => {}); };
export const nextRate = () => { const r = { 1: 1.5, 1.5: 2, 2: 1 }[useVoice.getState().rate] ?? 1; set({ rate: r }); try { p?.setPlaybackRate(r); } catch { /* fermé */ } };
