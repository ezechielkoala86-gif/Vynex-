import { useAudioRecorder, RecordingPresets, requestRecordingPermissionsAsync, setAudioModeAsync } from 'expo-audio';
import * as Speech from 'expo-speech';
import { useCallback, useEffect, useRef, useState } from 'react';
import { toast } from '../../core/dialog';
import { voix as langVoix } from '../../core/langue';
import { usePrefs } from '../../core/theme';
import { hush } from '../messages/voice';
import { toBase64 } from './files';
import { judge } from './listen';
import { clip, cut, natural, playClip, stopClip } from './natural';

// Source « reconnaissance vocale » : le téléphone ne change pas le volume tout seul, la fin de phrase se repère mieux
const PRESET = { ...RecordingPresets.HIGH_QUALITY, isMeteringEnabled: true, sampleRate: 16000, numberOfChannels: 1, bitRate: 32000, android: { ...RecordingPresets.HIGH_QUALITY.android, audioSource: 'voice_recognition' as const } };
/** Dictée. Avec « auto », l'enregistrement s'arrête seul quand la personne se tait. */
export function useDictation(onEnd?: (heard: boolean) => void) {
  const rec = useAudioRecorder(PRESET), [on, setOn] = useState(false), [level, setLevel] = useState(0), timer = useRef<ReturnType<typeof setInterval>>(undefined), live = useRef(false), end = useRef(onEnd); end.current = onEnd;
  const cut = useCallback(async () => { clearInterval(timer.current); setOn(false); setLevel(0); if (!live.current) return; live.current = false; try { await rec.stop(); } catch { /* déjà arrêté */ } await setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true }).catch(() => {}); }, [rec]);
  const start = useCallback(async (auto = false) => {
    if (!(await requestRecordingPermissionsAsync()).granted) { toast('Autorisez le micro dans les réglages du téléphone.'); return false; }
    hush(); quiet(); await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
    try { await rec.prepareToRecordAsync(); } catch { try { await rec.stop(); } catch { /* rien en cours */ } await rec.prepareToRecordAsync(); } // un enregistrement resté ouvert bloquait le suivant
 rec.record(); live.current = true; setOn(true);
    const levels: number[] = [], { sens } = usePrefs.getState(); clearInterval(timer.current);
    timer.current = setInterval(() => {
      let m = -160; try { m = rec.getStatus().metering ?? -160; } catch { /* micro occupé, on réessaie */ }
      levels.push(m); setLevel(Math.max(0, Math.min(1, (m + 60) / 55)));
      const v = auto ? judge(levels, sens) : levels.length * 150 > 90_000 ? 'send' : 'wait';
      if (v !== 'wait') { clearInterval(timer.current); end.current?.(v === 'send'); }
    }, 150);
    return true;
  }, [rec]);
  /** Arrête et rend l'enregistrement, prêt à être transcrit. */
  const finish = useCallback(async () => { await cut(); return rec.uri ? toBase64(rec.uri) : ''; }, [cut, rec]);
  useEffect(() => () => { clearInterval(timer.current); if (live.current) { live.current = false; void rec.stop().catch(() => {}); void setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true }).catch(() => {}); } }, []);
  return { on, level, start, finish, cancel: cut };
}
const plain = (t: string) => t.replace(/```[\s\S]*?(```|$)/g, ' ').replace(/[*_`#>|]/g, '').replace(/\[([^\]]+)\]\([^)]+\)/g, '$1').replace(/https?:\/\/\S+/g, 'lien').trim();
/** Lit un texte avec la voix et la vitesse choisies dans Réglages, Voix. Les phrases se suivent. « bad » : le téléphone n'a pas pu lire. */
export function say(t: string, done?: () => void, bad?: () => void) {
  const x = plain(t).slice(0, 3900); if (!x) return done?.();
  if (!natural() && !queued) return phone(x, done, bad);
  const g = gen; queued++;
  for (const part of cut(x)) {
    // Un seul morceau d'avance : arrêter la lecture n'use pas le reste de la limite
    const gate = back; back = line;
    const got = (loading = loading.then(() => gate).then(() => (g === gen && natural() ? clip(part) : null)));
    line = line.then(async () => { const uri = g === gen ? await got : null; if (g !== gen) return; if (uri && (await playClip(uri, () => g === gen))) return; if (g === gen) await new Promise<void>((r) => phone(part, r, bad, r)); });
  }
  line = line.then(() => { if (g === gen) { queued--; done?.(); } });
}
/** Exemple d'une voix naturelle. Il ne compte pas dans la limite de la personne. */
export function sample(id: string) {
  quiet(); const g = gen, live = () => g === gen;
  void clip('', id).then(async (uri) => { if (uri && live()) await playClip(uri, live); });
}
let gen = 0, queued = 0, line: Promise<unknown> = Promise.resolve(), back: Promise<unknown> = line, loading: Promise<string | null> = Promise.resolve(null);
function phone(x: string, done?: () => void, bad?: () => void, stopped?: () => void) {
  const { voice, rate } = usePrefs.getState();
  Speech.speak(x, { language: langVoix, ...(voice && { voice }), rate, onDone: done, onStopped: stopped, onError: () => { bad?.(); done?.(); } });
}
export const quiet = () => { gen++; queued = 0; line = back = Promise.resolve(); loading = Promise.resolve(null); stopClip(); void Speech.stop(); };
/** Voix du téléphone dans la langue de l'app. */
export async function phoneVoices() { const mine = new RegExp('^' + langVoix.slice(0, 2), 'i'); return (await Promise.race([Speech.getAvailableVoicesAsync(), new Promise<Speech.Voice[]>((r) => setTimeout(() => r([]), 6000))])).filter((v) => mine.test(v.language)).sort((a, b) => Number(b.quality === 'Enhanced') - Number(a.quality === 'Enhanced') || a.identifier.localeCompare(b.identifier)); }
