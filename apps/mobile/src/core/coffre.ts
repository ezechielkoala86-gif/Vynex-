import { requireOptionalNativeModule } from 'expo';
import { Directory, File, Paths } from 'expo-file-system';
import type { Coffre } from './coffre.types';

type Native = Omit<Coffre, 'sealFile' | 'openFile'> & { sealFile(from: string, to: string): Promise<string>; openFile(from: string, key: string, to: string): Promise<void> };
const native = requireOptionalNativeModule<Native>('VynexCoffre'); // absent sur iPhone et dans les anciennes versions
const folder = () => { const d = new Directory(Paths.cache, 'vynex'); if (!d.exists) d.create({ intermediates: true }); return d; };
/** Le coffre de ce téléphone, écrit en Kotlin (modules/vynex-alertes, vynexcoffre). Vide : pas de chiffrement de bout en bout ici. */
export const coffre: Coffre | null = !native ? null : {
  works: () => native.works(), identity: (me) => native.identity(me), trust: (me, l) => native.trust(me, l), changes: (me) => native.changes(me), code: (me, conv, user, l) => native.code(me, conv, user, l), has: (me, k) => native.has(me, k),
  serving: (me, conv, kid) => native.serving(me, conv, kid), newKey: (me, conv) => native.newKey(me, conv), wrap: (me, conv, kid, to) => native.wrap(me, conv, kid, to), take: (me, l) => native.take(me, l),
  seal: (me, conv, kid, id, part, clear) => native.seal(me, conv, kid, id, part, clear), open: (me, l) => native.open(me, l),
  newCode: () => native.newCode(), useCode: (me, code) => native.useCode(me, code), hasCode: (me) => native.hasCode(me), dropCode: (me) => native.dropCode(me),
  copies: (me, most) => native.copies(me, most), copied: (me, kids) => native.copied(me, kids), restore: (me, code, sign, l) => native.restore(me, code, sign, l), forget: (me) => native.forget(me),
  sealFile: async (uri, name) => { const to = new File(folder(), `scelle-${name}.bin`), key = await native.sealFile(uri, to.uri); return { key, uri: to.uri, size: new File(to.uri).size ?? 0 }; },
  openFile: async (from, key, to) => { await native.openFile(from, key, to); return to; },
};
