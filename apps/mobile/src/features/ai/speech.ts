import { useAudioRecorder, RecordingPresets, requestRecordingPermissionsAsync, setAudioModeAsync } from 'expo-audio';
import * as Speech from 'expo-speech';
import { useCallback, useEffect, useRef, useState } from 'react';
import { toast } from '../../core/dialog';
import { usePrefs } from '../../core/theme';
import { hush } from '../messages/voice';
import { toBase64 } from './files';

const PRESET = { ...RecordingPresets.HIGH_QUALITY, isMeteringEnabled: true };
/** Niveau à partir duquel on considère que la personne parle, selon la sensibilité choisie. */
const LEVEL: Record<number, number> = { 1: -30, 2: -38, 3: -46 };
/** Dictée. Avec « auto », l'enregistrement s'arrête seul quand la personne se tait. */
export function useDictation(onEnd?: (heard: boolean) => void) {
  const rec = useAudioRecorder(PRESET), [on, setOn] = useState(false), [level, setLevel] = useState(0), timer = useRef<ReturnType<typeof setInterval>>(undefined), live = useRef(false), end = useRef(onEnd); end.current = onEnd;
  const cut = useCallback(async () => { clearInterval(timer.current); setOn(false); setLevel(0); if (!live.current) return; live.current = false; try { await rec.stop(); } catch { /* déjà arrêté */ } await setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true }).catch(() => {}); }, [rec]);
  const start = useCallback(async (auto = false) => {
    if (!(await requestRecordingPermissionsAsync()).granted) { toast('Autorisez le micro dans les réglages du téléphone.'); return false; }
    hush(); Speech.stop(); await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true }); await rec.prepareToRecordAsync(); rec.record(); live.current = true; setOn(true);
    const limit = LEVEL[usePrefs.getState().sens] ?? -38, t0 = Date.now(); let spoke = 0, quiet = Date.now();
    timer.current = setInterval(() => {
      const m = rec.getStatus().metering ?? -160, now = Date.now(); setLevel(Math.max(0, Math.min(1, (m + 60) / 55)));
      if (m > limit) { spoke += 150; quiet = now; }
      if (now - t0 > 90_000 || (auto && ((spoke >= 300 && now - quiet > 1500) || (spoke < 300 && now - t0 > 9000)))) { clearInterval(timer.current); end.current?.(spoke >= 300 || !auto); }
    }, 150);
    return true;
  }, [rec]);
  /** Arrête et rend l'enregistrement, prêt à être transcrit. */
  const finish = useCallback(async () => { await cut(); return rec.uri ? toBase64(rec.uri) : ''; }, [cut, rec]);
  useEffect(() => () => { clearInterval(timer.current); if (live.current) { live.current = false; void rec.stop().catch(() => {}); void setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true }).catch(() => {}); } }, []);
  return { on, level, start, finish, cancel: cut };
}
const plain = (t: string) => t.replace(/```[\s\S]*?(```|$)/g, ' ').replace(/[*_`#>|]/g, '').replace(/\[([^\]]+)\]\([^)]+\)/g, '$1').replace(/https?:\/\/\S+/g, 'lien').trim();
/** Lit un texte avec la voix et la vitesse choisies dans Paramètres, Voix. Les phrases se suivent. */
export function say(t: string, done?: () => void) { const { voice, rate } = usePrefs.getState(), x = plain(t).slice(0, 3900); if (!x) return done?.(); Speech.speak(x, { language: 'fr-FR', ...(voice && { voice }), rate, onDone: done, onError: done }); }
export const quiet = () => { void Speech.stop(); };
export async function frenchVoices() { return (await Promise.race([Speech.getAvailableVoicesAsync(), new Promise<Speech.Voice[]>((r) => setTimeout(() => r([]), 6000))])).filter((v) => /^fr/i.test(v.language)).sort((a, b) => Number(b.quality === 'Enhanced') - Number(a.quality === 'Enhanced') || a.identifier.localeCompare(b.identifier)); }
