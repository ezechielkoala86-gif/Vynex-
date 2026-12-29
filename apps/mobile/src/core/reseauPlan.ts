/** Règles de la connexion lente, sans dépendance : elles sont testées seules. */
export type Level = 0 | 1 | 2;
export const START = 450;
/** Seuils avec une marge : l'app ne change pas d'avis à chaque demande. */
export function nextLevel(now: Level, avg: number): Level {
  if (now === 0) return avg > 2400 ? 2 : avg > 1100 ? 1 : 0;
  if (now === 1) return avg > 2400 ? 2 : avg < 700 ? 0 : 1;
  return avg < 700 ? 0 : avg < 1700 ? 1 : 2;
}
/** 0 : ne fait jamais la queue (envoyer, appeler, se connecter). 1 : ce que la personne regarde. 2 : le reste. */
export function rankOf(url: string): number {
  if (/\/auth\/v1\/|\/rpc\/(send_|open_direct|open_once|start_call|set_call_status|invite_to_call|move_live|stop_live)|\/storage\/v1\/object\/(?!sign|list)/.test(url)) return 0;
  return /\/rest\/v1\/(messages|conversations|conversation_state|rpc\/(inbox|mark_read|mark_delivered|edit_message|delete_message))\b/.test(url) ? 1 : 2;
}
/** Attente avant un nouvel essai, en millisecondes. Elle s'allonge, puis revient à zéro dès que le réseau revient. */
export const pause = (tries: number) => [1500, 3000, 6000, 12_000, 20_000, 30_000][Math.min(Math.max(tries, 1), 6) - 1];
/** Moyenne des réponses, en millisecondes. Elle monte vite, et redescend dès que trois réponses de suite sont rapides. */
export function nextAvg(avg: number, ms: number, good: number): number { const m = Math.min(ms, 6000); return good >= 3 ? Math.min(avg * 0.5 + m * 0.5, 690) : avg * 0.65 + m * 0.35; }
/**
 * Sans réponse après ce délai, un autre essai part par l'autre chemin. Le premier vient vite : l'ancienne liaison est peut-être morte.
 * Les suivants laissent à une liaison neuve le temps de s'ouvrir : en 2G, il lui faut une dizaine de secondes. Davantage si un fichier part en même temps.
 */
export const patience = (avg: number, n: number, busy = false) => (busy ? (n ? 30_000 : 20_000) : n ? 15_000 : Math.round(Math.min(12_000, Math.max(5000, avg * 3))));
/** Premier morceau d'un fichier, puis les suivants : environ six secondes d'envoi chacun, pour qu'une coupure ne fasse perdre que cela. */
export const FIRST_PIECE = 8000;
export const nextPiece = (len: number, ms: number) => Math.round(Math.min(1_000_000, Math.max(8000, (len / Math.max(ms, 50)) * 6000)));
export const smaller = (len: number) => Math.max(4000, Math.round(len / 2));
export const MAX_PIECES = 6_000_000;
/** Temps laissé à une photo envoyée d'un seul coup. Au-delà, la connexion est trop lente pour cela : la suite part en morceaux. */
export const budget = (size: number) => 10_000 + size / 25;
/** Un refus que le temps peut lever : on réessaie au lieu d'afficher un échec. */
export const passing = (code: string) => /^(54000|40|53|55|57|08|XX|PGRST0|PGRST3|28000)/.test(code);
