import { reloadAppAsync, requireOptionalNativeModule } from 'expo';
import { Platform, Settings } from 'react-native';
import { ALERTES } from './erreurs';

/** Langue de l'app. Lue avant tout le reste : les textes choisissent leur version au moment où ils sont créés (voir outils/langue.js). */
declare global {
  /** Vrai si l'app n'est pas en français. */
  var __l: boolean;
  /** Traduction du texte numéro « i », avec ses valeurs. */
  var __t: (i: number, v?: unknown[]) => string;
  /** Traduction d'un texte venu de la base ou du serveur. */
  var __d: (fr: string) => string | undefined;
  /** Vrai si ce texte est l'un de ceux de l'app, déjà traduit. */
  var __o: (x: string) => boolean;
  /** Vrai dans une langue écrite de droite à gauche. */
  var __rtl: boolean | undefined;
}
type Table = { t: string[]; d: Record<string, string> };
/** « nom » : écrit dans sa propre langue. « voix » : langue de lecture du téléphone. « form » : forme du pluriel, dans l'ordre des traductions. */
type Infos = { nom: string; voix: string; table?: () => Table; form?: (n: number) => number; rtl?: true; majuscules?: true };
const two = (n: number) => (n <= 1 ? 0 : 1);
/** Arabe : un, deux, quelques (3 à 10), beaucoup. */
const arab = (n: number) => (n === 1 ? 0 : n === 2 ? 1 : n % 100 >= 3 && n % 100 <= 10 ? 2 : 3);
const ALL = {
  fr: { nom: 'Français', voix: 'fr-FR' },
  en: { nom: 'English', voix: 'en-US', majuscules: true, table: () => require('./tables/en.json') },
  es: { nom: 'Español', voix: 'es-ES', table: () => require('./tables/es.json') },
  pt: { nom: 'Português', voix: 'pt-BR', form: two, table: () => require('./tables/pt.json') },
  ar: { nom: 'العربية', voix: 'ar', form: arab, rtl: true, table: () => require('./tables/ar.json') },
  hi: { nom: 'हिन्दी', voix: 'hi-IN', table: () => require('./tables/hi.json') },
  id: { nom: 'Bahasa Indonesia', voix: 'id-ID', majuscules: true, table: () => require('./tables/id.json') },
  sw: { nom: 'Kiswahili', voix: 'sw-KE', majuscules: true, table: () => require('./tables/sw.json') },
  ha: { nom: 'Hausa', voix: 'ha-NG', majuscules: true, table: () => require('./tables/ha.json') },
} satisfies Record<string, Infos>;
export type Langue = keyof typeof ALL;
/** Chaque langue garde son propre nom : ce fichier n'est jamais traduit. */
export const LANGUES = (Object.keys(ALL) as Langue[]).map((k) => [k, ALL[k].nom] as [Langue, string]);
type Native = { lang?(): string; setLang?(l: string): void; setTexts?(l: string): void; restart?(): void };
const KEY = 'vynex.langue', native = Platform.OS === 'android' ? requireOptionalNativeModule<Native>('VynexAlertes') : null;
/** Choix gardé sur le téléphone. Tout premier démarrage : la langue du téléphone. */
const read = (): string => { try { return String((Platform.OS === 'web' ? globalThis.localStorage?.getItem(KEY) : Platform.OS === 'ios' ? Settings.get(KEY) : native?.lang?.()) || 'fr'); } catch { return 'fr'; } };
const wanted = read(), info = (l: Langue): Infos => ALL[l];
/** Une langue que Vynex ne parle pas encore : l'anglais. */
export const langue: Langue = wanted in ALL ? (wanted as Langue) : 'en';
const mine = info(langue), T: Table = mine.table?.() ?? { t: [], d: {} }, form = mine.form ?? ((n: number) => (n === 1 ? 0 : 1));
/** Nom de la langue, dans cette langue. */
export const nom = mine.nom;
/** Langue pour lire à voix haute, et pour écrire les dates et les nombres. */
export const voix = mine.voix;
/** Jours et mois gardent leur majuscule au milieu d'une phrase. */
export const majuscules = !!mine.majuscules;
export const rtl = !!mine.rtl;
globalThis.__rtl = rtl;
globalThis.__l = langue !== 'fr';
globalThis.__d = (fr) => T.d[fr];
globalThis.__o = (x) => T.t.includes(x) || Object.values(T.d).includes(x);
/** {0}, {1}… : valeurs du texte. [un|plusieurs] : forme choisie d'après la valeur 0 ; [2:un|plusieurs] : d'après la valeur 2. */
globalThis.__t = (i, v) => (v ? T.t[i].replace(/\[(?:(\d+):)?([^[\]|]*(?:\|[^[\]|]*)+)\]/g, (_, k?: string, f = '') => { const l = f.split('|'), n = Number(v[Number(k ?? 0)]); return l[Math.min(l.length - 1, Number.isNaN(n) ? l.length - 1 : form(n))]; }).replace(/\{(\d+)\}/g, (_, k) => String(v[Number(k)])) : T.t[i]);
if (native && wanted !== langue) try { native.setLang?.(langue); } catch { /* ancienne version : reste ainsi */ }
// Les alertes sont écrites par Android, app fermée : on lui confie ses textes dans la bonne langue
if (native?.setTexts) try { native.setTexts(JSON.stringify(__l ? Object.fromEntries(ALERTES.map((x) => [x, T.d[x] ?? x])) : {})); } catch { /* les alertes resteront en français */ }

/** Change la langue et relance l'app sur place : tous les écrans, et les alertes du téléphone, passent d'un coup dans la nouvelle. */
export async function setLangue(l: Langue) {
  if (l === langue) return;
  if (Platform.OS === 'web') { globalThis.localStorage?.setItem(KEY, l); globalThis.location?.reload(); return; }
  if (Platform.OS === 'ios') Settings.set({ [KEY]: l }); else if (native?.setLang) native.setLang(l); else throw new Error('Installez la dernière version de Vynex pour changer de langue.');
  // Sens de lecture différent : Android doit reconstruire tout l'écran, l'app se relance entièrement
  if (!!info(l).rtl !== rtl && native?.restart) return native.restart();
  await reloadAppAsync('Langue');
}
