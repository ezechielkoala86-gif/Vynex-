/**
 * Un téléphone range le sommaire d'une vidéo à la fin du fichier. Pour la lire à distance, il faut alors aller le chercher tout au bout,
 * puis revenir au début : deux allers-retours de plus avant la première image. Ici on prépare le même fichier, sommaire en premier.
 * Ni l'image ni le son ne sont touchés. Sans dépendance : testé seul.
 */
export type Read = (at: number, len: number) => Promise<Uint8Array>;
export type Part = { at: number; len: number } | { bytes: Uint8Array };
type Box = { type: string; at: number; len: number };
const u32 = (b: Uint8Array, i: number) => ((b[i] << 24) | (b[i + 1] << 16) | (b[i + 2] << 8) | b[i + 3]) >>> 0, u64 = (b: Uint8Array, i: number) => u32(b, i) * 2 ** 32 + u32(b, i + 4);
const put = (b: Uint8Array, i: number, v: number) => { b[i] = v >>> 24; b[i + 1] = (v >>> 16) & 255; b[i + 2] = (v >>> 8) & 255; b[i + 3] = v & 255; };
const tag = (b: Uint8Array, i: number) => String.fromCharCode(b[i], b[i + 1], b[i + 2], b[i + 3]);

async function boxes(read: Read, size: number): Promise<Box[] | null> {
  const out: Box[] = [];
  for (let at = 0; at + 8 <= size;) {
    const h = await read(at, 16), type = tag(h, 4); let len = u32(h, 0); if (len === 1) len = u64(h, 8); else if (!len) len = size - at;
    if (len < 8 || at + len > size || out.length > 60) return null;
    out.push({ type, at, len }); at += len;
  }
  return out;
}
/** Le sommaire dit où commence chaque bout de vidéo. Ceux qui reculent, entre « from » et « to », sont corrigés. */
function shift(b: Uint8Array, i: number, end: number, from: number, to: number, by: number): boolean {
  while (i + 8 <= end) {
    const type = tag(b, i + 4); let len = u32(b, i), head = 8; if (len === 1) { len = u64(b, i + 8); head = 16; } else if (!len) len = end - i;
    if (len < head || i + len > end || type === 'cmov') return false;
    if (['moov', 'trak', 'mdia', 'minf', 'stbl'].includes(type)) { if (!shift(b, i + head, i + len, from, to, by)) return false; }
    else if (type === 'stco' || type === 'co64') {
      const n = u32(b, i + head + 4), w = type === 'stco' ? 4 : 8; if (head + 8 + n * w > len) return false;
      for (let k = 0, p = i + head + 8; k < n; k++, p += w) {
        const v = w === 4 ? u32(b, p) : u64(b, p); if (v < from || v >= to) continue;
        const x = v + by; if (w === 4) { if (x > 0xffffffff) return false; put(b, p, x); } else { put(b, p, Math.floor(x / 2 ** 32)); put(b, p + 4, x >>> 0); }
      }
    }
    i += len;
  }
  return true;
}
/** Morceaux du nouveau fichier, dans l'ordre. null : sommaire déjà au début, ou fichier inhabituel, laissé tel quel. */
export async function summaryFirst(read: Read, size: number): Promise<Part[] | null> {
  const l = await boxes(read, size); if (l?.[0]?.type !== 'ftyp' || l.some((b) => b.type === 'moof') || l.filter((b) => b.type === 'moov').length !== 1) return null;
  const data = l.find((b) => b.type === 'mdat'), moov = l.find((b) => b.type === 'moov')!; if (!data || moov.at < data.at || moov.len > 8e6) return null;
  const m = (await read(moov.at, moov.len)).slice(); if (m.length !== moov.len || !shift(m, 0, m.length, data.at, moov.at, moov.len)) return null;
  const end = moov.at + moov.len;
  return [{ at: 0, len: data.at }, { bytes: m }, { at: data.at, len: moov.at - data.at }, ...(end < size ? [{ at: end, len: size - end }] : [])];
}
