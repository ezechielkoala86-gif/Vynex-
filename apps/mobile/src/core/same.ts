import { replaceEqualDeep } from '@tanstack/query-core';

/**
 * Garde le même objet pour ce qui n'a pas changé, retrouvé par son identifiant, où qu'il soit dans la liste.
 * D'origine, les listes sont comparées place par place : un message de plus décalait tout, et l'écran entier était redessiné.
 */
export function sameIds(old: unknown, now: unknown): unknown {
  return Array.isArray(old) && Array.isArray(now) ? match(finder(() => old), old, now) : now;
}
type One = { id: string };
/** Le plus souvent chacun est à sa place : l'index n'est construit que s'il faut vraiment chercher. */
const finder = (all: () => One[]) => { let by: Map<string, One> | undefined; return (id: string) => (by ??= new Map(all().map((x) => [x.id, x]))).get(id); };
function match(find: (id: string) => One | undefined, old: One[] | undefined, now: One[]): One[] {
  // Un élément qui a changé garde quand même ses parties intactes
  const l = now.map((x, i) => { const at = old?.[i]; if (at === x) return x; const o = at?.id === x.id ? at : find(x.id); return o && o !== x ? (replaceEqualDeep(o, x) as One) : x; });
  return old?.length === l.length && l.every((x, i) => x === old[i]) ? old : l;
}
type Pages = { pages: One[][]; pageParams: unknown[] };
/** Même règle pour une discussion, rangée par pages. */
export function samePages(old: unknown, now: unknown): unknown {
  const a = old as Pages | undefined, b = now as Pages | undefined; if (!a?.pages || !b?.pages) return now;
  const find = finder(() => a.pages.flat()), pages = b.pages.map((p, i) => (p === a.pages[i] ? p : match(find, a.pages[i], p)));
  return pages.length === a.pages.length && pages.every((p, i) => p === a.pages[i]) ? a : { ...b, pages };
}
