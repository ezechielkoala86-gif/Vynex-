import type { Appareil, Coffre, Lu } from './coffre.types';
import { b64, expand, extract, hash, join, octets, open, openBytes, pair, random, seal, sealBytes, sign, unb64, unwrap, verify, wrap } from './serrure';

/** Version web d'essai du chiffrement : mêmes règles et mêmes formats que Coffre.kt. */
const P = 'vynex.coffre.', get = (k: string) => localStorage.getItem(P + k), put = (k: string, v: string | null) => (v === null ? localStorage.removeItem(P + k) : localStorage.setItem(P + k, v));
const keys = (start: string) => Object.keys(localStorage).filter((k) => k.startsWith(P + start)).map((k) => k.slice(P.length)), zero = new Uint8Array(1), NONE = new Uint8Array(0), text = new TextDecoder();
let making: Promise<string[]> | undefined;
const mine = (me: string): Promise<string[]> => {
  const v = get(`moi.${me}`); if (v) return Promise.resolve(v.split('|'));
  return (making ??= (async () => { const a = await pair(), s = await pair(), l = [crypto.randomUUID(), b64(a.priv), b64(a.pub), b64(s.priv), b64(s.pub)]; put(`moi.${me}`, l.join('|')); put(`vu.${me}.${me}`, '1'); making = undefined; return l; })());
};
const known = async (me: string, id: string, user: string | null) => { const own = await mine(me); if (id === own[0]) return user === null || user === me ? [me, own[2], own[4]] : null; const v = get(`sur.${me}.${id}`)?.split('|'); return v && (user === null || v[0] === user) ? v : null; };
const about = (conv: string, kid: string, from: string, to: string) => octets(`vynex-cle-1|${conv}|${kid}|${from}|${to}`), place = (conv: string, id: string, user: string, dev: string, kid: string, part: string) => octets(`vynex-message-1|${conv}|${id}|${user}|${dev}|${kid}|${part}`);
const keyOf = (me: string, conv: string, kid: string) => { const k = get(`cle.${me}.${kid}`)?.split('|'); if (!k) throw new Error('clé absente'); if (k[0] !== conv) throw new Error('clé d\'une autre discussion'); return unb64(k[1]); };
const LETTRES = '0123456789ABCDEFGHJKMNPQRSTVWXYZ', clean = (c: string) => [...c.toUpperCase()].map((x) => (x === 'O' ? '0' : x === 'I' || x === 'L' ? '1' : x === 'U' ? 'V' : x)).filter((x) => LETTRES.includes(x)).join('');
const safe = async (me: string, code: string) => expand(await extract(octets(`vynex-secours-1|${me}`), octets(clean(code))), octets('cle'), 32), check = async (k: Uint8Array<ArrayBuffer>) => b64(await expand(k, octets('verification'), 12));
const without = (start: string) => keys(start).forEach((k) => put(k, null)), files = new Map<string, Uint8Array<ArrayBuffer>>();

export const coffre: Coffre | null = globalThis.crypto?.subtle ? {
  works: async () => true,
  identity: async (me) => { const m = await mine(me); return { id: m[0], box: m[2], sign: m[4], proof: b64(await sign({ priv: unb64(m[3]), pub: unb64(m[4]) }, octets(`vynex-appareil-1|${me}|${m[0]}|${m[2]}`))) }; },
  trust: async (me, l) => { const fresh: Appareil[] = [], seen = new Set(l.filter((a) => get(`vu.${me}.${a.user}`)).map((a) => a.user)); const own = (await mine(me))[0]; for (const a of l) { if (a.id === own || get(`sur.${me}.${a.id}`)) continue; if (seen.has(a.user)) fresh.push(a); put(`sur.${me}.${a.id}`, `${a.user}|${a.box}|${a.sign}`); put(`vu.${me}.${a.user}`, '1'); } return fresh; },
  changes: async () => [],
  code: async (me, conv, user, l) => {
    const kid = get(`sert.${me}.${conv}`), ids = new Set(l.filter((a) => a.user === user).map((a) => a.id)); for (const x of (kid && get(`pour.${me}.${kid}`)?.split(',')) || []) if (await known(me, x, user)) ids.add(x);
    const h = await hash(octets(`vynex-code-1|${user}|` + (await Promise.all([...ids].sort().map(async (i) => { const k = await known(me, i, user); return `${i}|${k?.[1] ?? '?'}|${k?.[2] ?? '?'}`; }))).join('|')));
    return Array.from({ length: 6 }, (_, g) => { let n = 0; for (let i = 0; i < 5; i++) n = n * 256 + h[g * 5 + i]; return String(n % 100_000).padStart(5, '0'); }).join('') + `:${ids.size}`; },
  has: async (me, kids) => kids.filter((k) => get(`cle.${me}.${k}`)),
  serving: async (me, conv, kid) => { const old = get(`sert.${me}.${conv}`); if (kid && get(`fini.${me}.${kid}`)) return false; if (old !== kid) { put(`sert.${me}.${conv}`, kid); if (old) put(`fini.${me}.${old}`, '1'); } return !!kid && !!get(`cle.${me}.${kid}`); },
  newKey: async (me, conv) => { const id = crypto.randomUUID(); put(`cle.${me}.${id}`, `${conv}|${b64(random(32))}`); return id; },
  wrap: async (me, conv, kid, to) => { const k = keyOf(me, conv, kid), m = await mine(me), o: Record<string, string> = {}; for (const a of to) { const pin = await known(me, a.id, a.user); if (!pin) throw new Error('appareil inconnu'); const info = about(conv, kid, m[0], a.id), box = await wrap(unb64(pin[1]), info, NONE, k); o[a.id] = b64(join(box, await sign({ priv: unb64(m[3]), pub: unb64(m[4]) }, join(info, zero, box)))); } if (to.length) put(`pour.${me}.${kid}`, [...new Set([...(get(`pour.${me}.${kid}`)?.split(',') ?? []), ...Object.keys(o)])].join(',')); return o; },
  take: async (me, l) => { let n = 0; for (const { conv, kid, from, box } of l) try {
    if (get(`cle.${me}.${kid}`)) { n++; continue; } const who = await known(me, from, null); if (!who) continue; const m = await mine(me), b = unb64(box), body = b.slice(0, -64), info = about(conv, kid, from, m[0]);
    if (!(await verify(unb64(who[2]), join(info, zero, body), b.slice(-64)))) continue; put(`cle.${me}.${kid}`, `${conv}|${b64(await unwrap({ priv: unb64(m[1]), pub: unb64(m[2]) }, info, NONE, body))}`); n++;
  } catch { /* boîte abîmée */ } return n; },
  seal: async (me, conv, kid, id, part, clear) => { const k = keyOf(me, conv, kid), m = await mine(me), aad = place(conv, id, me, m[0], kid, part), box = await seal(k, aad, part === 't' ? unb64(clear) : octets(clear)); return `1.${kid}.${m[0]}.${b64(join(box, await sign({ priv: unb64(m[3]), pub: unb64(m[4]) }, join(aad, zero, box))))}`; },
  open: async (me, l) => Promise.all(l.map(async ({ conv, id, user, part, sealed }): Promise<Lu> => {
    const p = sealed.split('.'); if (p.length !== 4 || p[0] !== '1') return { bad: 'version' };
    const k = get(`cle.${me}.${p[1]}`)?.split('|'); if (!k) return { bad: 'cle' }; if (k[0] !== conv) return { bad: 'faux' }; if (!(await known(me, p[2], null))) return { bad: 'appareil' };
    const who = await known(me, p[2], user); if (!who) return { bad: 'faux' };
    try { const b = unb64(p[3]), body = b.slice(0, -64), aad = place(conv, id, user, p[2], p[1], part); if (!(await verify(unb64(who[2]), join(aad, zero, body), b.slice(-64)))) return { bad: 'faux' }; const c = await open(unb64(k[1]), aad, body); return { text: part === 't' ? b64(c) : text.decode(c) }; } catch { return { bad: 'faux' }; }
  })),
  sealFile: async (from) => { const { key, data } = await sealBytes(new Uint8Array(await (await fetch(from)).arrayBuffer())); return { key: b64(key), uri: URL.createObjectURL(new Blob([data])), size: data.length }; },
  openFile: async (url, key, _to, mime) => { const k = url.split('?')[0] + key, old = files.get(k), data = old ?? (await openBytes(unb64(key), new Uint8Array(await (await fetch(url)).arrayBuffer()))); files.set(k, data); return URL.createObjectURL(new Blob([data], { type: mime })); },
  newCode: async () => { const b = random(24); return (Array.from(b, (x) => LETTRES[x & 31]).join('').match(/.{4}/g) ?? []).join('-'); },
  useCode: async (me, code) => { const k = await safe(me, code); put(`secours.${me}`, b64(k)); without(`copie.${me}.`); return check(k); },
  hasCode: async (me) => { const k = get(`secours.${me}`); return k ? check(unb64(k)) : null; },
  dropCode: async (me) => { put(`secours.${me}`, null); without(`copie.${me}.`); },
  copies: async (me, most) => { const s = get(`secours.${me}`); if (!s) return {}; const o: Record<string, string> = {}, k = unb64(s); for (const id of keys(`cle.${me}.`).map((x) => x.slice(`cle.${me}.`.length)).filter((x) => !get(`copie.${me}.${x}`)).slice(0, most)) o[id] = b64(await seal(k, octets(`vynex-secours-1|${me}|${id}`), octets(get(`cle.${me}.${id}`)!))); return o; },
  copied: async (me, kids) => kids.forEach((k) => put(`copie.${me}.${k}`, '1')),
  restore: async (me, code, sig, l) => { const k = await safe(me, code); if ((await check(k)) !== sig) return -1; let n = 0; for (const [id, box] of Object.entries(l)) try { const v = text.decode(await open(k, octets(`vynex-secours-1|${me}|${id}`), unb64(box))); if (v.split('|').length !== 2) continue; if (!get(`cle.${me}.${id}`)) { put(`cle.${me}.${id}`, v); n++; } put(`copie.${me}.${id}`, '1'); } catch { /* copie abîmée */ } put(`secours.${me}`, b64(k)); return n; },
  forget: async (me) => { for (const s of [`moi.${me}`, `cle.${me}.`, `sur.${me}.`, `vu.${me}.`, `sert.${me}.`, `fini.${me}.`, `pour.${me}.`, `copie.${me}.`, `secours.${me}`]) without(s); },
} : null;
