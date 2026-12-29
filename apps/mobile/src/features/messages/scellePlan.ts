/** Contenu d'un message fermé, sans dépendance : testé seul. k : nature du message ; b : texte ; p : le reste (fichier, sondage, position…). */
export type Contenu = { k: string; b: string; p: Record<string, unknown> };
/** Ce que la base donne à lire aux versions trop anciennes (vx.e2e_text). */
export const FERME = '🔒 Message chiffré. Installez la dernière version de Vynex pour le lire.';
const KINDS = ['text', 'image', 'video', 'voice', 'file', 'gif', 'sticker', 'contact', 'location', 'poll'];
export const content = (x: Contenu): string => JSON.stringify({ k: x.k, b: x.b, p: Object.fromEntries(Object.entries(x.p).filter(([, v]) => v !== undefined && v !== null)) });
/** Lu avec prudence : il vient d'un autre téléphone. Une nature inconnue s'affiche comme un texte. */
export function readContent(s: string): Contenu {
  try { const o = JSON.parse(s) as Partial<Contenu>; return { k: KINDS.includes(String(o.k)) ? String(o.k) : 'text', b: String(o.b ?? '').slice(0, 4000), p: o.p && typeof o.p === 'object' && !Array.isArray(o.p) ? o.p : {} }; } catch { return { k: 'text', b: s.slice(0, 4000), p: {} }; }
}
/** Déjà ouvert, et rien n'a changé depuis : inutile de recommencer. Un message resté fermé faute de clé est toujours retenté. */
export const sameSeal = (o: { sceau: string; bad?: string } | undefined, m: { sealed?: string | null; sealed_thumb?: string | null }) => !!o && o.bad !== 'cle' && o.bad !== 'appareil' && o.sceau === `${m.sealed!.slice(-24)}|${m.sealed_thumb?.slice(-24) ?? ''}`;
/** Le code à comparer, par groupes de cinq chiffres. Le plus petit d'abord : les deux téléphones affichent la même suite. */
export const pairCode = (a: string, b: string) => [a, b].sort().join('').match(/.{5}/g)!.join(' ');
export const EXT: Record<string, string> = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/gif': 'gif', 'image/webp': 'webp', 'video/mp4': 'mp4', 'audio/mp4': 'm4a', 'application/pdf': 'pdf' };
/** Fin du nom d'un fichier, d'après ce qu'il est. Celui d'une discussion chiffrée s'appelle « .bin » sur le serveur. */
export const extOf = (mime?: string | null, name?: string | null) => EXT[mime ?? ''] ?? /\.([a-z0-9]{1,5})$/i.exec(name ?? '')?.[1]?.toLowerCase() ?? 'bin';
type Verrou = { id: string; created_at: string; locked?: string; folded?: number };
const shutHere = (m: Verrou) => m.locked === 'cle' || m.locked === 'appareil';
/** Messages fermés d'avant la connexion de ce téléphone : une seule ligne pour toute une suite, au lieu d'un mur de cadenas. Ceux d'avant mon arrivée dans le groupe ne me concernent pas : ils n'apparaissent pas. */
export function fold<T extends Verrou>(l: T[], joined?: string): T[] {
  if (!l.some(shutHere)) return l; const out: T[] = [];
  for (const m of l) { if (!shutHere(m)) { out.push(m); continue; } if (joined && m.created_at < joined) continue; const last = out[out.length - 1]; if (last && shutHere(last)) out[out.length - 1] = { ...last, folded: (last.folded ?? 1) + 1 }; else out.push(m); }
  return out;
}
