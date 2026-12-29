import type { Msg, Row } from './data';

/** Règles d'affichage de ce qui arrive en direct, sans dépendance : elles sont testées seules. */
/** À sa place dans la discussion, la plus récente en premier. Plus ancien que tout ce qui est affiché : il viendra avec la page suivante. */
export const place = (l: Msg[], m: Msg) => { if (l.some((x) => x.id === m.id)) return l; const i = l.findIndex((x) => x.created_at < m.created_at); return i >= 0 ? [...l.slice(0, i), m, ...l.slice(i)] : l.length ? l : [m]; };
/** Change ou retire un message. Rend la même liste si rien ne change : l'écran n'est pas redessiné pour rien. */
export function touch(l: Msg[], id: string, f: (m: Msg) => Msg | null): Msg[] {
  const i = l.findIndex((x) => x.id === id); if (i < 0) return l;
  const n = f(l[i]); return n === l[i] ? l : n ? l.map((x, k) => (k === i ? n : x)) : l.filter((_, k) => k !== i);
}
const sorted = (l: Row[]) => [...l].sort((a, b) => (b.pinned_at ?? '').localeCompare(a.pinned_at ?? '') || b.last_message_at.localeCompare(a.last_message_at));
export const row = (f: (r: Row) => Row, is: (r: Row) => boolean) => (l: Row[]) => { const i = l.findIndex(is); if (i < 0) return l; const n = f(l[i]); return n === l[i] ? l : sorted(l.map((r, k) => (k === i ? n : r))); };
/** Dernière ligne de la liste d'accueil. Un message déjà compté, ou plus ancien que le dernier, ne change rien. */
export const bump = (m: Msg, me: string, seen: boolean) => row((r) => (r.last_id === m.id || r.last_message_at > m.created_at ? r : { ...r, last_id: m.id, last_body: m.locked ? null : m.body, last_kind: m.kind, last_sender: m.sender_id, last_deleted: !!m.deleted_at, last_state: m.sender_id === me ? 'sent' : null, last_message_at: m.created_at, unread: seen || m.sender_id === me ? r.unread : r.unread + 1 }), (r) => r.id === m.conversation_id);
type Receipt = { message_id: string; user_id: string; delivered_at: string; read_at: string | null };
export const received = (m: Msg, x: Receipt): Msg => { const o = m.message_receipts.find((r) => r.user_id === x.user_id); return o && (o.read_at === x.read_at || (o.read_at && !x.read_at)) ? m : { ...m, message_receipts: [...m.message_receipts.filter((r) => r !== o), { user_id: x.user_id, delivered_at: x.delivered_at, read_at: x.read_at }] }; };
/** Coches de la liste d'accueil. Dans un groupe, « lu » quand tous ceux qui l'ont reçu l'ont lu. Une coche ne recule jamais. */
export const ticks = (x: Receipt, me: string, others: (string | null)[]) => row((r) => { const s = x.read_at && others.every(Boolean) ? 'read' : 'delivered'; return r.last_state === 'read' || r.last_state === s ? r : { ...r, last_state: s }; }, (r) => r.last_id === x.message_id && r.last_sender === me);
export const reacted = (m: Msg, user_id: string, emoji: string | null): Msg => { const o = m.message_reactions.find((r) => r.user_id === user_id); return (o?.emoji ?? null) === emoji ? m : { ...m, message_reactions: [...m.message_reactions.filter((r) => r !== o), ...(emoji ? [{ user_id, emoji }] : [])] }; };
export const voted = (m: Msg, user_id: string, choice: number | null): Msg => { const o = m.poll_votes.find((r) => r.user_id === user_id); return (o?.choice ?? null) === choice ? m : { ...m, poll_votes: [...m.poll_votes.filter((r) => r !== o), ...(choice === null ? [] : [{ user_id, choice }])] }; };
/** Un champ trop long est absent de l'annonce de la base : l'ancien reste. */
export const known = (m: Partial<Msg>) => Object.fromEntries(Object.entries(m).filter(([k, v]) => v !== undefined && !(v === null && ['thumb', 'payload', 'body'].includes(k))));
