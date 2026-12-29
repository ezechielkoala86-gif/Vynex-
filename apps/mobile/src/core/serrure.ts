/**
 * Les mêmes opérations que Serrure.kt, avec les fonctions de sécurité du navigateur. Sur Android, ce fichier ne sert pas : tout se fait en Kotlin.
 * Il sert à la version web d'essai, et à vérifier que les deux se comprennent (test/coffre.test.ts).
 */
const S = globalThis.crypto?.subtle, utf = new TextEncoder();
type Octets = Uint8Array<ArrayBuffer>;
export const octets = (s: string): Octets => utf.encode(s) as Octets;
export const join = (...l: Uint8Array[]): Octets => { const o = new Uint8Array(l.reduce((n, x) => n + x.length, 0)); let i = 0; for (const x of l) { o.set(x, i); i += x.length; } return o; };
export const b64 = (b: Uint8Array): string => { let s = ''; for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode(...b.subarray(i, i + 8192)); return btoa(s); };
export const unb64 = (s: string): Octets => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
export const random = (n: number): Octets => crypto.getRandomValues(new Uint8Array(n));
const NONE = new Uint8Array(0);

const hmac = async (key: Octets, data: Octets) => new Uint8Array(await S.sign('HMAC', await S.importKey('raw', key.length ? key : new Uint8Array(32), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']), data));
export const extract = (salt: Octets, ikm: Octets) => hmac(salt, ikm);
export async function expand(prk: Octets, info: Octets, size: number): Promise<Octets> {
  let t: Octets = NONE, o: Octets = NONE; for (let i = 1; o.length < size; i++) { t = await hmac(prk, join(t, info, new Uint8Array([i]))); o = join(o, t); } return o.slice(0, size);
}

export type Pair = { priv: Octets; pub: Octets };
const url = (b: Uint8Array) => b64(b).replace(/\+/g, '-').replace(/\//g, '_').replace(/=/g, ''), fromUrl = (s: string) => unb64(s.replace(/-/g, '+').replace(/_/g, '/'));
const jwk = (p: Pair) => ({ kty: 'EC', crv: 'P-256', d: url(p.priv), x: url(p.pub.slice(1, 33)), y: url(p.pub.slice(33)) });
export async function pair(): Promise<Pair> {
  const k = await S.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']), j = await S.exportKey('jwk', k.privateKey);
  return { priv: fromUrl(j.d!), pub: new Uint8Array(await S.exportKey('raw', k.publicKey)) };
}
const shared = async (mine: Pair, pub: Octets) => new Uint8Array(await S.deriveBits({ name: 'ECDH', public: await S.importKey('raw', pub, { name: 'ECDH', namedCurve: 'P-256' }, false, []) }, await S.importKey('jwk', jwk(mine), { name: 'ECDH', namedCurve: 'P-256' }, false, ['deriveBits']), 256));
const gcm = async (way: 'encrypt' | 'decrypt', key: Octets, iv: Octets, aad: Octets, data: Octets) => new Uint8Array(await S[way]({ name: 'AES-GCM', iv, ...(aad.length && { additionalData: aad }) }, await S.importKey('raw', key, 'AES-GCM', false, [way]), data));

const V1 = octets('HPKE-v1'), KEM = join(octets('KEM'), new Uint8Array([0, 0x10])), SUITE = join(octets('HPKE'), new Uint8Array([0, 0x10, 0, 1, 0, 2]));
const lx = (suite: Octets, salt: Octets, label: string, ikm: Octets) => extract(salt, join(V1, suite, octets(label), ikm));
const le = (suite: Octets, prk: Octets, label: string, info: Octets, n: number) => expand(prk, join(new Uint8Array([n >> 8, n & 255]), V1, suite, octets(label), info), n);
async function schedule(dh: Octets, enc: Octets, to: Octets, info: Octets): Promise<[Octets, Octets]> {
  const secret = await le(KEM, await lx(KEM, NONE, 'eae_prk', dh), 'shared_secret', join(enc, to), 32);
  const context = join(new Uint8Array(1), await lx(SUITE, NONE, 'psk_id_hash', NONE), await lx(SUITE, NONE, 'info_hash', info)), s = await lx(SUITE, secret, 'secret', NONE);
  return [await le(SUITE, s, 'key', context, 32), await le(SUITE, s, 'base_nonce', context, 12)];
}
export async function wrap(to: Octets, info: Octets, aad: Octets, clear: Octets, w?: Pair): Promise<Octets> { const e = w ?? (await pair()), [k, n] = await schedule(await shared(e, to), e.pub, to, info); return join(e.pub, await gcm('encrypt', k, n, aad, clear)); }
export async function unwrap(mine: Pair, info: Octets, aad: Octets, box: Octets): Promise<Octets> { const enc = box.slice(0, 65), [k, n] = await schedule(await shared(mine, enc), enc, mine.pub, info); return gcm('decrypt', k, n, aad, box.slice(65)); }

const EC = { name: 'ECDSA', namedCurve: 'P-256' }, HOW = { name: 'ECDSA', hash: 'SHA-256' };
export const sign = async (p: Pair, data: Octets) => new Uint8Array(await S.sign(HOW, await S.importKey('jwk', jwk(p), EC, false, ['sign']), data));
export const verify = async (pub: Octets, data: Octets, sig: Octets) => { try { return await S.verify(HOW, await S.importKey('raw', pub, EC, false, ['verify']), sig, data); } catch { return false; } };
export const hash = async (d: Octets) => new Uint8Array(await S.digest('SHA-256', d));

const once = async (key: Octets, salt: Octets) => expand(await extract(salt, key), octets('vynex-message-1'), 44);
export async function seal(key: Octets, aad: Octets, clear: Octets, salt = random(16)): Promise<Octets> { const k = await once(key, salt); return join(salt, await gcm('encrypt', k.slice(0, 32), k.slice(32), aad, clear)); }
export async function open(key: Octets, aad: Octets, box: Octets): Promise<Octets> { const k = await once(key, box.slice(0, 16)); return gcm('decrypt', k.slice(0, 32), k.slice(32), aad, box.slice(16)); }

const PIECE = 65_536;
async function pieces(way: 'encrypt' | 'decrypt', key: Octets, data: Octets): Promise<Octets> {
  const size = way === 'encrypt' ? PIECE : PIECE + 16, out: Octets[] = [];
  for (let at = 0, i = 0; ; at += size, i++) {
    const last = at + size >= data.length, n = new Uint8Array(12); new DataView(n.buffer).setUint32(7, i); n[11] = last ? 1 : 0;
    out.push(await gcm(way, key, n, NONE, data.slice(at, at + size))); if (last) return join(...out);
  }
}
export const sealBytes = async (data: Octets) => { const key = random(32); return { key, data: await pieces('encrypt', key, data) }; };
export const openBytes = (key: Octets, data: Octets) => pieces('decrypt', key, data);
