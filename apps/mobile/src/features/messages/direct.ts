import type { InfiniteData } from '@tanstack/react-query';
import { client } from '../../core/db';
import type { Msg, Row } from './data';
import { chanArrive, chanRead } from '../channels/data';
import { dropCopy } from './save';
import { bump, known, place, reacted, received, row, ticks, touch, voted } from './directPlan';

/**
 * Ce qui arrive en direct s'écrit tout de suite dans les discussions gardées sur le téléphone, sans rien redemander au serveur.
 * Une lecture du serveur partie avant ne peut pas l'effacer : elle est complétée à son retour.
 */
type Change = { at: number; add?: Msg; id?: string; f?: (m: Msg) => Msg | null; inbox?: (l: Row[]) => Row[] };
let recent: Change[] = [];
function apply(x: Omit<Change, 'at'>) {
  const c = { ...x, at: Date.now() }; recent = [...recent.filter((o) => c.at - o.at < 120_000), c];
  // Seule la discussion concernée est touchée : les autres ne sont ni redessinées, ni réécrites sur le téléphone
  if (c.add || c.f) for (const q of client.getQueryCache().findAll({ queryKey: c.add ? ['msgs', c.add.conversation_id] : ['msgs'] })) {
    const d = q.state.data as InfiniteData<Msg[]> | undefined; if (!d?.pages.length || (c.add && d.pages.some((p) => p.some((m) => m.id === c.add!.id)))) continue;
    const pages = d.pages.map((p, i) => (c.add ? (i ? p : place(p, c.add)) : touch(p, c.id!, c.f!)));
    if (pages.some((p, i) => p !== d.pages[i])) client.setQueryData(q.queryKey, { ...d, pages });
  }
  const l = c.inbox && client.getQueryData<Row[]>(['inbox']), n = l && c.inbox!(l); if (n && n !== l) client.setQueryData(['inbox'], n);
}
/** Remet sur une réponse du serveur ce qui est arrivé depuis que la question est partie. */
export const catchUp = (conv: string, since: number, l: Msg[], first: boolean) => recent.filter((c) => c.at >= since).reduce((x, c) => (c.add ? (first && c.add.conversation_id === conv ? place(x, c.add) : x) : c.f ? touch(x, c.id!, c.f) : x), l);
export const catchUpInbox = (since: number, l: Row[]) => recent.filter((c) => c.at >= since && c.inbox).reduce((x, c) => c.inbox!(x), l);
export const rowOf = (conv: string) => client.getQueryData<Row[]>(['inbox'])?.find((r) => r.id === conv);

/** Nouveau message, reçu ou accepté par le serveur. « seen » : la discussion est à l'écran. */
export function arrive(m: Msg, me: string, seen: boolean) {
  if (!m.id || !m.conversation_id || !m.created_at) return;
  apply({ add: { ...m, payload: m.payload ?? {}, message_reactions: m.message_reactions ?? [], message_receipts: m.message_receipts ?? [], poll_votes: m.poll_votes ?? [] }, inbox: bump(m, me, seen) });
  chanArrive(m, me, seen);
}
/** Aperçu ajouté, texte modifié, message supprimé ou épinglé. */
export function change(m: Partial<Msg> & { id: string }) {
  if (!m.id) return; const now = known(m); if (m.deleted_at) dropCopy(m.id);
  apply({ id: m.id, f: (x) => ({ ...x, ...now, ...(m.deleted_at && { thumb: null }) }), inbox: row((r) => ({ ...r, last_body: m.body ?? r.last_body, last_deleted: 'deleted_at' in m ? !!m.deleted_at : r.last_deleted }), (r) => r.last_id === m.id) });
}
export const gone = (id: string) => { dropCopy(id); apply({ id, f: () => null }); };
export function receipt(x: Parameters<typeof received>[1], me: string) {
  if (!x.message_id || !x.user_id) return; let others: (string | null)[] = [x.read_at];
  apply({ id: x.message_id, f: (m) => { const n = received(m, x); others = n.message_receipts.map((r) => r.read_at); return n; } });
  if (x.user_id !== me) apply({ inbox: ticks(x, me, others) });
}
export const reaction = (message_id: string, user_id: string, emoji: string | null) => apply({ id: message_id, f: (m) => reacted(m, user_id, emoji) });
export const vote = (message_id: string, user_id: string, choice: number | null) => apply({ id: message_id, f: (m) => voted(m, user_id, choice) });
/** Lu : la pastille disparaît tout de suite, et une ancienne réponse du serveur ne la fait pas revenir. */
export const readAll = (conv: string) => { chanRead(conv); apply({ inbox: row((r) => (r.unread ? { ...r, unread: 0 } : r), (r) => r.id === conv) }); };
/** À la déconnexion : rien ne reste pour le compte suivant. */
export const forgetRecent = () => { recent = []; };
