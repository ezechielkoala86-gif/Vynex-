import { reloadAppAsync, requireOptionalNativeModule } from 'expo';
import { Platform, Settings } from 'react-native';

/** Langue de l'app. Lue avant tout le reste : les textes choisissent leur version au moment où ils sont créés (voir outils/langue.js). */
declare global { var __en: boolean }
export type Langue = 'fr' | 'en';
/** Chaque langue garde son propre nom : ce fichier n'est jamais traduit. */
export const LANGUES: [Langue, string][] = [['fr', 'Français'], ['en', 'English']];
type Native = { lang?(): string; setLang?(l: string): void };
const KEY = 'vynex.langue', native = Platform.OS === 'android' ? requireOptionalNativeModule<Native>('VynexAlertes') : null;
const read = (): unknown => { try { return Platform.OS === 'web' ? globalThis.localStorage?.getItem(KEY) : Platform.OS === 'ios' ? Settings.get(KEY) : native?.lang?.(); } catch { return null; } };
export const langue: Langue = read() === 'en' ? 'en' : 'fr';
globalThis.__en = langue === 'en';
/** Change la langue et relance l'app sur place : tous les écrans, et les alertes du téléphone, passent d'un coup dans la nouvelle. */
export async function setLangue(l: Langue) {
  if (l === langue) return;
  if (Platform.OS === 'web') { globalThis.localStorage?.setItem(KEY, l); globalThis.location?.reload(); return; }
  if (Platform.OS === 'ios') Settings.set({ [KEY]: l }); else if (native?.setLang) native.setLang(l); else throw new Error('Installez la dernière version de Vynex pour changer de langue.');
  await reloadAppAsync('Langue');
}
