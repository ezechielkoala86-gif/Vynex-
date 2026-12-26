import { createAudioPlayer, setAudioModeAsync, type AudioPlayer } from 'expo-audio';
import { Directory, File, Paths } from 'expo-file-system';
import { Platform } from 'react-native';
import { api } from '../../core/api';
import { client } from '../../core/db';
import { toast, why } from '../../core/dialog';
import { usePrefs } from '../../core/theme';
import type { Catalogue } from './api';

/** Voix naturelle : le serveur fait lire la réponse de Vynex AI par ElevenLabs. En cas de refus, la voix du téléphone prend la suite. */
let pauseUntil = 0;
const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
export const natural = () => { const v = client.getQueryData<Catalogue>(['ai-models'])?.voix, p = usePrefs.getState(); return p.ai && p.nat && !!v?.on && Date.now() > pauseUntil; };
export const retryNatural = () => { pauseUntil = 0; };
/** Morceaux courts : la première phrase s'entend vite, et une coupure ne perd que la fin. */
export function cut(t: string, max = 350): string[] {
  const out: string[] = [];
  for (const s of t.match(/[^.!?\n]+[.!?]*\s*/g) ?? []) for (let i = 0; i < s.length; i += 600) { const x = s.slice(i, i + 600), last = out.at(-1); if (last && out.length > 1 && last.length + x.length <= max) out[out.length - 1] = last + x; else out.push(x); }
  return out.map((x) => x.trim()).filter((x) => /[\p{L}\p{N}]/u.test(x));
}
let n = 0;
/** Rend l'adresse du son, ou rien si la voix naturelle n'a pas pu répondre. */
export async function clip(text: string, model?: string): Promise<string | null> {
  try {
    const { audio } = await api<{ audio: string }>('POST', '/ai/voix', model ? { sample: true, voice: model } : { text, voice: usePrefs.getState().nvoice || undefined }, 25_000);
    if (!model) client.setQueryData<Catalogue>(['ai-models'], (d) => d && { ...d, voix: { ...d.voix, used: d.voix.used + text.length } });
    if (Platform.OS === 'web') return `data:audio/mpeg;base64,${audio}`;
    const dir = new Directory(Paths.cache, 'vynex-ia'); if (!dir.exists) dir.create({ intermediates: true });
    const f = new File(dir, `${n++ % 12}-${Date.now()}.mp3`), b = atob(audio), bytes = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) bytes[i] = b.charCodeAt(i);
    await f.write(bytes); return f.uri;
  } catch (e) {
    if (Date.now() > pauseUntil) { const m = why(e), full = /limite/.test(m); pauseUntil = Date.now() + (full ? 3600_000 : 120_000); toast(full ? 'Voix naturelle : limite du mois atteinte. La voix du téléphone prend la suite.' : 'Voix naturelle indisponible. La voix du téléphone prend la suite.'); }
    return null;
  }
}
let p: AudioPlayer | null = null;
export const stopClip = () => { const old = p; p = null; try { old?.pause(); old?.remove(); } catch { /* déjà fermé */ } };
/** Joue un morceau jusqu'au bout. Faux si le téléphone n'a pas pu le lancer. */
export async function playClip(uri: string, live: () => boolean): Promise<boolean> {
  stopClip(); await setAudioModeAsync({ playsInSilentMode: true, allowsRecording: false, shouldRouteThroughEarpiece: false, interruptionMode: 'doNotMix' }).catch(() => {});
  if (!live()) return true;
  let started = false;
  try {
    const me = p = createAudioPlayer({ uri }, { updateInterval: 100 }); me.volume = 1; me.setPlaybackRate(usePrefs.getState().rate); me.play();
    for (let i = 0, still = 0, was = 0; live() && p === me; i++) {
      await wait(80); const s = me.currentStatus, at = me.currentTime; if (at > 0.03) started = true;
      if (s.didJustFinish || (started && s.duration > 0 && at >= s.duration - 0.08)) break;
      if (!started && i > 50) break; // 4 secondes sans aucun son
      still = at === was ? still + 1 : 0; was = at; if (started && still > 50) break; // lecture coupée par une autre app
    }
  } catch { /* le téléphone lira avec sa propre voix */ }
  if (live()) { stopClip(); if (Platform.OS !== 'web') try { new File(uri).delete(); } catch { /* vidé avec le cache */ } }
  return started || !live();
}
