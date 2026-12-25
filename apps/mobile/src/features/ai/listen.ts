/** Décide quand la personne a fini de parler. Le seuil suit le bruit autour d'elle : un niveau fixe n'arrête jamais dans une rue ou un marché. */
export type Verdict = 'wait' | 'send' | 'none';
const MARGIN: Record<number, number> = { 1: 14, 2: 9, 3: 6 }, LEAST: Record<number, number> = { 1: -38, 2: -46, 3: -52 };
export function judge(levels: number[], sens: number, step = 150): Verdict {
  const l = levels.filter((x) => x > -100), ms = levels.length * step; // -160 : micro pas encore prêt
  if (l.length < 4) return ms > 10_000 ? 'none' : 'wait';
  const sorted = [...l].sort((a, b) => a - b), floor = sorted[Math.floor(l.length * 0.15)], top = sorted[Math.max(0, l.length - 4)];
  // Beaucoup de téléphones montent le micro quand on se tait : le bruit dépasse alors celui du début. On compare donc aussi à la voix elle-même.
  const limit = Math.max(floor + (MARGIN[sens] ?? 9), LEAST[sens] ?? -46, Math.min(top - 14, -20));
  const loud = levels.flatMap((x, i) => (x > limit ? [i] : [])), last = loud[loud.length - 1] ?? -1;
  if (loud.length * step >= 300 && (levels.length - 1 - last) * step >= 1100) return 'send';
  if (ms >= 25_000) return top > -45 ? 'send' : 'none'; // jamais d'attente sans fin
  return ms >= 10_000 && loud.length * step < 300 ? 'none' : 'wait';
}
