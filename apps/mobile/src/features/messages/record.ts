import { AudioModule, getRecordingPermissionsAsync, RecordingPresets, requestRecordingPermissionsAsync, setAudioModeAsync, type AudioRecorder } from 'expo-audio';
import { File } from 'expo-file-system';
import { Platform } from 'react-native';
import { level } from '../../core/reseau';
import { hush } from './voice';

/** Réglés pour la voix : quatre fois plus léger que d'origine, davantage si la connexion est très lente. */
const REC = { ...RecordingPresets.HIGH_QUALITY, isMeteringEnabled: true, numberOfChannels: 1, sampleRate: 24000, bitRate: 32000 }, LIGHT = { ...REC, sampleRate: 16000, bitRate: 20000 };
/**
 * Micro des messages vocaux. Un seul pour toute l'app, créé au premier vocal : quitter la discussion juste après l'envoi ne coupe pas la fin de l'enregistrement.
 * Chaque étape attend la précédente, même si la personne touche vite.
 */
let rec: AudioRecorder | null = null, allowed = false, armed = false, tail: Promise<unknown> = Promise.resolve();
const micro = () => {
  if (rec) return rec; const { android, ios, web, ...base } = REC, { AudioRecorder: Phone, AudioRecorderWeb: Browser } = AudioModule as typeof AudioModule & { AudioRecorderWeb?: typeof AudioRecorder };
  return (rec = new (Browser ?? Phone)({ ...base, ...(Platform.OS === 'android' ? android : Platform.OS === 'ios' ? ios : web) }));
};
const next = <T,>(f: () => Promise<T>): Promise<T> => { const p = tail.then(f, f); tail = p.catch(() => {}); return p; };
/**
 * Prépare l'enregistrement d'avance : au toucher, il ne reste qu'à le lancer. Le micro n'écoute pas tant qu'on n'a pas touché.
 * Android seulement, et seulement si la personne l'a déjà autorisé : rien n'est demandé ici.
 */
export const armRec = () => next(async () => {
  if (Platform.OS !== 'android' || armed || rec?.getStatus().isRecording) return;
  if (!allowed && !(allowed = (await getRecordingPermissionsAsync()).granted)) return;
  await micro().prepareToRecordAsync(level() === 2 ? LIGHT : REC); armed = true;
}).catch(() => {});
/** Démarre le micro. Faux : la personne ne l'autorise pas. « gone » : elle a déjà annulé, il ne faut plus l'ouvrir. */
export const startRec = (gone: () => boolean) => next(async () => {
  if (!allowed && !(allowed = (await requestRecordingPermissionsAsync()).granted)) return false;
  if (gone()) return true;
  hush(); const r = micro(), mode = setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
  if (Platform.OS === 'ios') await mode; // ailleurs, rien ne dépend de ce réglage : le micro n'attend pas
  if (armed) { armed = false; try { r.record(); if (r.getStatus().isRecording) return true; } catch { /* préparation périmée : on recommence */ } await r.stop().catch(() => {}); }
  await r.prepareToRecordAsync(level() === 2 ? LIGHT : REC); if (gone()) { await r.stop().catch(() => {}); return true; }
  r.record(); return true;
});
/** Où en est l'enregistrement : durée en secondes, volume capté. */
export const readRec = () => { const s = rec?.getStatus(); return { on: !!s?.isRecording, s: (s?.durationMillis ?? 0) / 1000, loud: s?.metering, uri: rec?.uri ?? '' }; };
/** Ferme le fichier et le rend. Rien : l'enregistrement n'a pas abouti. */
export const stopRec = () => next(async (): Promise<{ uri: string; size: number } | null> => {
  if (!rec) return null; const end = (await rec.stop().catch(() => null)) as { url?: string } | null | void; void setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true }).catch(() => {});
  const uri = rec.uri ?? ''; if (!uri || (Platform.OS === 'android' && !end?.url)) return null; // Android le dit quand le fichier n'est pas lisible
  const size = Platform.OS === 'web' ? (await (await fetch(uri)).arrayBuffer()).byteLength : new File(uri).size ?? 0;
  return size ? { uri, size } : null;
});
