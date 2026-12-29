import { AppState, Platform } from 'react-native';
import { create } from 'zustand';
import { alertes } from './alertes';
import { nextAvg, nextLevel, rankOf, START, type Level } from './reseauPlan';

/**
 * Connexion du téléphone, mesurée sur les vraies demandes de l'app. 0 : bonne, 1 : lente, 2 : très lente.
 * Comme sur WhatsApp, quand elle est lente, les messages passent et le reste attend son tour.
 */
/** « free » : Wi-Fi, où les données ne sont pas comptées. */
export const useNet = create<{ level: Level; on: boolean; free: boolean }>(() => ({ level: 0, on: true, free: false }));
export const level = () => useNet.getState().level;
let avg = START, good = 0, sign = Date.now(), main = Date.now();
const settle = () => { const now = nextLevel(level(), avg); if (now !== level()) { useNet.setState({ level: now }); next(); if (!now) for (const f of calmed.splice(0)) f(); } };
/** Le serveur a répondu. « here » : par la liaison principale, celle de toutes les demandes ordinaires. */
export function heard(here = true) {
  const silent = Date.now() - sign; sign = Date.now(); if (here) main = sign;
  // Première réponse après un long silence : le réseau est revenu sans qu'Android l'ait dit
  if (silent > 45_000 && AppState.currentState === 'active') for (const f of hooks) f(false);
}
/** Une réponse est arrivée en « ms ». Une demande restée sans réponse compte aussi. */
export function measured(ms: number, lost = false, here = true) { good = !lost && ms < 800 ? good + 1 : 0; avg = nextAvg(avg, ms, good); settle(); if (!lost) heard(here); }
export const typical = () => avg;
/** Le serveur a répondu il y a peu : la connexion est lente, pas morte. */
const alive = () => Date.now() - sign < 10_000;

/* ── Vitesse d'envoi ── */
let quick = 0;
/** Un envoi vient de réussir. Au-delà de 40 Ko par seconde, les prochains fichiers partent d'un seul coup. */
export const uploaded = (size: number, ms: number) => { if (size >= 16_000) quick = size / Math.max(ms, 1) >= 40 ? Date.now() : 0; };
/** Vrai si un envoi récent a montré que la connexion est rapide. Sinon, on commence par un petit morceau : une grosse photo remplirait la file du téléphone, et les messages attendraient derrière. */
export const fastUp = () => !level() && Date.now() - quick < 600_000;

/* ── Chacun son tour ── */
const MAX = [5, 3, 2]; // demandes ordinaires en même temps ; les messages et les appels ne comptent pas
type Wait = { rank: number; go: () => void };
let run = 0, texts = false, until = 0; const line: Wait[] = [];
const open = () => run < MAX[level()] && !(texts && level() > 0 && Date.now() < (alive() ? until : until + 40_000));
function next() { while (line.length && open()) { let i = 0; line.forEach((x, k) => { if (x.rank < line[i].rank) i = k; }); const [x] = line.splice(i, 1); run++; x.go(); } }
/**
 * Des textes attendent de partir, ou non. Sur une connexion lente, les autres demandes les laissent passer, huit secondes au plus.
 * Davantage si plus rien ne répond : quand le réseau reviendra, le message sera le premier à passer.
 */
export function message(on: boolean) {
  if (on === texts) return; texts = on;
  if (on) { until = Date.now() + 8000; setTimeout(next, 8050); setTimeout(next, 48_050); } else { next(); for (const f of quiet.splice(0)) f(); }
}
const quiet: (() => void)[] = [];
/** Rend la main dès qu'aucun message n'attend. Un envoi de fichier s'en sert entre deux morceaux. */
export const clear = (ms = 15_000) => new Promise<void>((ok) => { if (!texts) return ok(); const t = setTimeout(ok, ms); quiet.push(() => { clearTimeout(t); ok(); }); });
/** Attend son tour, puis donne de quoi le rendre. */
export async function turn(rank: number, signal?: AbortSignal | null): Promise<() => void> {
  if (!line.length && open()) run++;
  else await new Promise<void>((ok, ko) => {
    const w: Wait = { rank, go: ok }; line.push(w);
    signal?.addEventListener('abort', () => { const i = line.indexOf(w); if (i >= 0) { line.splice(i, 1); ko(Object.assign(new Error('Aborted'), { name: 'AbortError' })); } });
  });
  let over = false; const end = () => { if (over) return; over = true; clearTimeout(t); run--; next(); }, t = setTimeout(end, 20_000);
  return end;
}
export { rankOf };

/* ── Ce qui peut attendre ── */
const calmed: (() => void)[] = [];
/** Pour préparer des pages d'avance : attend une bonne connexion et aucun message en route. Ne rend pas la main tant que c'est lent. */
export async function calm() { while (level() || texts) { if (texts && !level()) await clear(); else await new Promise<void>((ok) => { calmed.push(ok); }); } }

/* ── Le réseau change ou revient ── */
const hooks = new Set<(neuf: boolean) => unknown>();
/** « neuf » : un autre réseau a pris la place, ce qui était en route sur l'ancien est perdu. */
export const onBack = (f: (neuf: boolean) => unknown) => { hooks.add(f); return () => { hooks.delete(f); }; };
type Link = { on: boolean; down: number; neuf?: boolean; libre?: boolean };
/** Android dit à quoi le téléphone est relié. Seulement un point de départ : les vraies mesures prennent vite la suite. */
function hint(l: Link) {
  const { on: was, free } = useNet.getState(); if (was !== l.on || free !== !!l.libre) useNet.setState({ on: l.on, free: !!l.libre });
  if (!l.on) return;
  const neuf = !!l.neuf || !was; if (neuf) { quick = 0; avg = guess(l.down) || Math.min(avg, START); settle(); }
  for (const f of hooks) f(neuf);
}
/** 2G ou presque, d'après Android. 0 : rien à en dire. */
const guess = (down: number) => (down > 0 && down <= 250 ? 2600 : down > 0 && down <= 800 ? 1200 : 0);
let wired = false;
export function watchNet() {
  if (wired) return; wired = true;
  if (Platform.OS === 'web') { globalThis.addEventListener?.('online', () => hint({ on: true, down: 0, neuf: true })); globalThis.addEventListener?.('offline', () => hint({ on: false, down: 0 })); return; }
  try {
    alertes?.addListener('reseau', ({ json }) => hint(JSON.parse(json) as Link));
    const l = JSON.parse(alertes?.link?.() ?? 'null') as Link | null; if (l) { useNet.setState({ on: l.on, free: !!l.libre }); avg = guess(l.down) || avg; settle(); }
  } catch { /* téléphone sans cette information : les mesures suffisent */ }
}
/** Une demande est restée sans réponse : la prochaine ouvrira une liaison neuve. « hard » : ferme aussi une liaison encore occupée, quand on sait qu'elle est morte. */
export const fresh = (hard = false) => { try { alertes?.fresh?.(hard); } catch { /* rien */ } };
/** Gros envoi sur la liaison principale : son silence est normal, on ne la ferme pas. */
let heavy = 0; export const loaded = (on: boolean) => { heavy += on ? 1 : -1; };
/** Un message a répondu par l'autre chemin alors que la liaison principale se tait depuis « since » : elle est morte sans prévenir. Android la garderait des minutes entières. */
export const suspect = (since: number) => { if (!heavy && main < since && Date.now() - since > 6000) { main = Date.now(); fresh(true); } };
let probed = 0;
/** Une demande ordinaire attend depuis longtemps : on interroge le serveur par l'autre chemin pour savoir si la liaison principale est morte. */
export function doubt(since: number) {
  if (heavy || texts || main >= since || Date.now() - probed < 30_000) return; probed = Date.now();
  const x = new XMLHttpRequest(), key = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ?? ''; x.open('GET', `${process.env.EXPO_PUBLIC_SUPABASE_URL}/rest/v1/plans?select=id&limit=1`); x.setRequestHeader('apikey', key); x.timeout = 25_000;
  x.onload = () => { if (x.status > 0 && x.status < 500) { heard(false); suspect(since); } }; x.send();
}
// Écran allumé, app cachée depuis un moment : la mesure d'avant ne vaut plus rien
let left = 0; AppState.addEventListener('change', (s) => { if (s !== 'active') { left = Date.now(); return; } sign = main = Date.now(); if (left && Date.now() - left > 120_000 && level()) { avg = Math.min(avg, 900); settle(); } });
