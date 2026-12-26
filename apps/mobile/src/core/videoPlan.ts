/** Durée la plus longue acceptée, et poids le plus lourd qu'accepte le stockage. */
export const MAX_VIDEO_S = 600, MAX_BYTES = 50e6;
const AUDIO = 160_000;
export type Plan = { w: number; h: number; bitrate: number };
/** Choisit qualité et taille pour que la vidéo tienne dans la limite. null : elle est déjà assez légère. */
export function videoPlan(v: { s: number; w: number; h: number; size: number; mime: string }, saver = false, story = false): Plan | null {
  const s = v.s || 60, room = (44e6 * 8) / s - AUDIO, bitrate = Math.round(Math.min(saver ? 900_000 : story ? 1_300_000 : 2_000_000, room));
  const now = (v.size * 8) / s, light = v.size <= (saver || story ? 5e6 : 16e6) || now <= bitrate * 1.2 + AUDIO;
  if (light && !(story && now > 3_500_000) && v.size <= MAX_BYTES && v.mime === 'video/mp4') return null;
  const want = bitrate > 1_200_000 ? 720 : bitrate > 600_000 ? 480 : 360, short = Math.min(v.w, v.h) || want, k = Math.min(1, want / short), even = (x: number) => Math.max(2, Math.round((x * k) / 2) * 2);
  return { w: even(v.w || 640), h: even(v.h || 360), bitrate };
}
