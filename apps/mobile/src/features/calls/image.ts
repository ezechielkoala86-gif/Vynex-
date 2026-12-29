import { requireOptionalNativeModule } from 'expo';
import { LocalVideoTrack, Track, TrackEvent, type LocalParticipant } from 'livekit-client';
import { useEffect, useState } from 'react';
import { Alert } from 'react-native';
import { noteImage } from '../../core/journal';
import { usePrefs } from '../../core/theme';

type State = { etat: 'attente' | 'active' | 'nette' | 'lent' | 'refus'; ms: number; largeur: number; hauteur: number };
type Native = { effects(): string[]; effect(name: string): void; effectWorks(): boolean; enhance(on: boolean): void; enhanceState(): State };
/** Effets et IA de l'image, calculés sur le téléphone. Absent sur iPhone et dans le navigateur. */
export const image = requireOptionalNativeModule<Native>('VynexImage');

export const EFFECTS: [string, string, [string, string]][] = [
  ['', 'Aucun', ['#2C3E68', '#172444']], ['douceur', 'Peau douce', ['#F7C9B6', '#D98E7A']], ['lumiere', 'Lumière', ['#FFF3C4', '#F2B84B']], ['flou', 'Flou autour', ['#8FA3BF', '#4A5670']],
  ['coeurs', 'Cœurs', ['#FF8FB1', '#E0315F']], ['etoiles', 'Étoiles', ['#FFE08A', '#8A5CF6']], ['neige', 'Neige', ['#EAF6FF', '#7FB2E5']], ['arcenciel', 'Arc-en-ciel', ['#FF7A7A', '#6C7BFF']],
  ['neon', 'Néon', ['#22E1C3', '#B026FF']], ['bd', 'BD', ['#FFB23F', '#C2412D']], ['pixels', 'Pixels', ['#7BD389', '#2B7A5B']], ['miroir', 'Miroir', ['#C9D2DC', '#6B7787']],
  ['retro', 'Rétro', ['#D8B98A', '#7A5736']], ['noirblanc', 'Noir et blanc', ['#F1F1F1', '#2E2E2E']], ['chaud', 'Chaud', ['#FFC27A', '#E2672F']], ['froid', 'Froid', ['#9ED8FF', '#2F6FE2']],
];

/** Applique l'effet à sa caméra, et le remet quand la caméra redémarre ou change de côté. */
export function useEffectOn(me: LocalParticipant, name: string, camera: boolean) {
  const track = camera ? me.getTrackPublication(Track.Source.Camera)?.track : undefined;
  useEffect(() => {
    image?.effect(name);
    if (!image || !name || !(track instanceof LocalVideoTrack)) return;
    const put = () => { try { (track.mediaStreamTrack as unknown as { _setVideoEffects(n: string[]): void })._setVideoEffects(['vynex']); } catch (e) { console.warn('Effet', e); } };
    put(); track.on(TrackEvent.Restarted, put);
    const t = setTimeout(() => { if (!image!.effectWorks()) Alert.alert('Effet indisponible', 'Ce téléphone ne prend pas en charge cet effet.'); }, 1500);
    return () => { clearTimeout(t); track.off(TrackEvent.Restarted, put); };
  }, [track, name]);
  useEffect(() => () => image?.effect(''), []);
}

/** IA sur la vidéo reçue. Elle s'arrête seule si le téléphone n'arrive pas à suivre. */
export function useEnhance() {
  const on = usePrefs((s) => s.aiVideo), [state, setState] = useState<State['etat']>('attente');
  useEffect(() => {
    image?.enhance(on); setState('attente'); if (!image || !on) return;
    let told = '', waited = 0;
    const i = setInterval(() => {
      const { etat, ms, largeur, hauteur } = image!.enhanceState(); setState(etat);
      // Un seul rapport par résultat ; « attente » n'est signalée qu'après 12 s sans image traitée
      if (etat !== told && (etat !== 'attente' || ++waited === 6)) { told = etat; void noteImage(`IA image ${etat}, ${ms} ms, ${largeur}x${hauteur}`); }
      if (etat !== 'lent' && etat !== 'refus') return;
      usePrefs.getState().set({ aiVideo: false });
      Alert.alert('IA image arrêtée', etat === 'lent' ? 'Ce téléphone est trop lent pour améliorer la vidéo pendant un appel. L\'appel continue normalement.' : 'Ce téléphone ne prend pas en charge cette fonction. L\'appel continue normalement.');
    }, 2000);
    return () => clearInterval(i);
  }, [on]);
  useEffect(() => () => image?.enhance(false), []);
  return { on, state, toggle: () => usePrefs.getState().set({ aiVideo: !on }) };
}
