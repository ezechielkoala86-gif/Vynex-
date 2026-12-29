import { createAudioPlayer } from 'expo-audio';
import { alertes } from './alertes';
import { usePrefs } from './theme';

/** Sons proposés. « tel » : celui du téléphone, quand le service Android est là. Les mêmes noms servent aux alertes, app fermée. */
export const MSG_TONES = [['vynex', 'Vynex'], ['goutte', 'Goutte'], ['cristal', 'Cristal'], ['eclat', 'Éclat'], ['tel', 'Celui du téléphone']] as const;
export const CALL_TONES = [['vynex', 'Vynex'], ['carillon', 'Carillon'], ['classique', 'Classique'], ['douce', 'Douce'], ['tel', 'Celle du téléphone']] as const;
export type MsgTone = (typeof MSG_TONES)[number][0];
export type CallTone = (typeof CALL_TONES)[number][0];
const MSG: Record<string, number> = { vynex: require('../../assets/message.wav'), goutte: require('../../assets/son_goutte.wav'), cristal: require('../../assets/son_cristal.wav'), eclat: require('../../assets/son_eclat.wav') };
const CALL: Record<string, number> = { vynex: require('../../assets/sonnerie.wav'), carillon: require('../../assets/appel_carillon.wav'), classique: require('../../assets/appel_classique.wav'), douce: require('../../assets/appel_douce.wav') };
const VIDEO = require('../../assets/sonnerie_video.wav') as number;
/** Sonnerie d'un appel : celle choisie, ou celles de Vynex, différentes en audio et en vidéo. */
export const callSound = (tone: string, video: boolean) => (tone === 'vynex' || !CALL[tone] ? (video ? VIDEO : CALL.vynex) : CALL[tone]);
function once(source: number, ms: number, volume: number) { const p = createAudioPlayer(source); p.volume = volume; p.play(); setTimeout(() => p.remove(), ms); }
/** Petit son à la réception d'un message, app ouverte. */
export function ding() { const { notif, msgTone } = usePrefs.getState(); if (notif.sound && !notif.silent) tryMsg(msgTone, 0.5); }
/** Écouter un son avant de le choisir. */
export const tryMsg = (tone: string, volume = 0.8) => { if (alertes && tone === 'tel') return alertes.ring(false); once(MSG[tone] ?? MSG.vynex, 2500, volume); };
let trial: ReturnType<typeof createAudioPlayer> | undefined, end: ReturnType<typeof setTimeout> | undefined;
export function tryCall(tone: string) {
  clearTimeout(end); trial?.remove(); trial = undefined; alertes?.hush();
  if (tone === 'tel') { alertes?.ring(true); end = setTimeout(() => alertes?.hush(), 4500); return; }
  const p = createAudioPlayer(callSound(tone, false)); trial = p; p.play(); end = setTimeout(() => { p.remove(); if (trial === p) trial = undefined; }, 5400);
}
