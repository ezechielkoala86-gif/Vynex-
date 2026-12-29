import type { Msg } from '../messages/data';
import type { Chan } from './data';

/** Règles d'affichage des canaux, sans dépendance : elles sont testées seules. */
const sorted = (l: Chan[]) => [...l].sort((a, b) => (b.pinned_at ?? '').localeCompare(a.pinned_at ?? '') || b.last_at.localeCompare(a.last_at));
/** Dernière publication et compteur. Une publication déjà comptée, ou plus ancienne, ne change rien. */
export function bumpChan(l: Chan[], m: Msg, me: string, seen: boolean): Chan[] {
  const i = l.findIndex((x) => x.conversation_id === m.conversation_id), x = l[i];
  if (!x || x.last_id === m.id || (x.last_id && x.last_at > m.created_at)) return l;
  return sorted(l.map((k, j) => (j === i ? { ...k, last_id: m.id, last_body: m.body, last_kind: m.kind, last_deleted: !!m.deleted_at, last_at: m.created_at, unread: seen || m.sender_id === me ? k.unread : k.unread + 1 } : k)));
}
/** Totaux écrits par la base sur une publication : réactions d'un côté, votes d'un sondage de l'autre. */
export const tallyOf = (t?: Record<string, number> | null) => { const all = Object.entries(t ?? {}); return { emojis: all.filter(([k]) => !/^v\d+$/.test(k)).sort((a, b) => b[1] - a[1]), votes: (i: number) => t?.[`v${i}`] ?? 0, voters: all.reduce((n, [k, v]) => (/^v\d+$/.test(k) ? n + v : n), 0) }; };
