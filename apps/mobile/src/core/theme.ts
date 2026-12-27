import AsyncStorage from '@react-native-async-storage/async-storage';
import { useColorScheme } from 'react-native';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

const light = { bg: '#FFFFFF', bg2: '#F4F3F7', field: '#EFEEF3', text: '#17161C', dim: '#64636E', line: '#E3E1E9', main: '#8636D9', onMain: '#FFFFFF', danger: '#C9253A', ok: '#12805C', tab: '#5B5A66' };
const dark: typeof light = { bg: '#0B0C11', bg2: '#191A21', field: '#24252D', text: '#FFFFFF', dim: '#A1A1AA', line: '#303038', main: '#C084FC', onMain: '#17101F', danger: '#FF7A88', ok: '#4ADE80', tab: '#D4D4D8' };
/** Mesures communes à tous les écrans. */
export const DIM = { side: 16, radius: 14, button: 50, field: 50, icon: 23, avatar: 52 } as const;
/** Couleur d'accent : version claire, version sombre. Toutes gardent un texte lisible dessus. */
export const COLORS = { violet: ['Violet', '#8636D9', '#C084FC'], indigo: ['Indigo', '#5A50E0', '#A29BFF'], bleu: ['Bleu', '#1F6FD1', '#7DB4FF'], vert: ['Vert', '#12805C', '#5FE3A4'], corail: ['Corail', '#C2472F', '#FF9A85'], rose: ['Rose', '#B93373', '#FF8FC4'], or: ['Or', '#8A6100', '#F5C542'], turquoise: ['Turquoise', '#0B7A83', '#5FDDE5'], rubis: ['Rubis', '#B01E35', '#FF9DA8'], ardoise: ['Ardoise', '#475569', '#CBD5E1'] } as const;
/** Mes messages en thème sombre : une teinte profonde de l'accent, texte blanc bien lisible. */
const BUBBLE: Record<string, string> = { violet: '#5A3392', indigo: '#4640A6', bleu: '#1F5196', vert: '#17634A', corail: '#8F3B28', rose: '#8A2C5B', or: '#6B4E0A', turquoise: '#0F5C63', rubis: '#8A2132', ardoise: '#3C4858' };
export const WALLS = { uni: ['Uni', '', ''], lilas: ['Lilas', '#EFEDFF', '#14101C'], sable: ['Sable', '#F7F0E6', '#16130F'], menthe: ['Menthe', '#E8F5EF', '#0E1613'], ciel: ['Ciel', '#E8F1FB', '#0E141C'], aube: ['Aube', '#FBE3DC', '#2A1512'], ocean: ['Océan', '#D3EDF2', '#07232B'], foret: ['Forêt', '#DDEBCF', '#12240F'], nuit: ['Nuit', '#DFE0F7', '#12123A'] } as const;
/** Réservés à Vynex Plus. Sans abonnement actif, l'app revient aux couleurs de base, sans perdre le choix. */
export const PLUS_COLORS = ['or', 'turquoise', 'rubis', 'ardoise'] as const, PLUS_WALLS = ['aube', 'ocean', 'foret', 'nuit'] as const;
export const isPlusStyle = (k: string) => ([...PLUS_COLORS, ...PLUS_WALLS] as string[]).includes(k);
/** Dernier état connu de l'abonnement, pour garder les couleurs sans réseau. La base décide. */
export const usePlus = create<{ on: boolean }>()(persist((): { on: boolean } => ({ on: false }), { name: 'vynex.plus', storage: createJSONStorage(() => AsyncStorage) }));
export type Mode = 'light' | 'dark' | 'auto';
export type Notif = { calls: boolean; invites: boolean; dnd: boolean; messages: boolean; groups: boolean; stories: boolean; sound: boolean; vibrate: boolean; preview: boolean; silent: boolean };
export type Prefs = { mode: Mode; color: keyof typeof COLORS; size: number; wall: keyof typeof WALLS; motion: boolean; translate: boolean; autoPhotos: boolean; saver: boolean; lang: string; notif: Notif; look: number; ai: boolean; model: string; voice: string; rate: number; noise: boolean; aiVideo: boolean; sens: number; nat: boolean; nvoice: string; ringTone: 'vynex' | 'tel'; msgTone: 'vynex' | 'tel' };
const DEF: Prefs = { mode: 'dark', color: 'violet', size: 1, wall: 'uni', motion: true, translate: true, autoPhotos: true, saver: false, lang: 'Français', notif: { calls: true, invites: true, dnd: false, messages: true, groups: true, stories: true, sound: true, vibrate: true, preview: true, silent: false }, look: 3, ai: true, model: 'rapide', voice: '', rate: 1, noise: true, aiVideo: false, sens: 2, nat: true, nvoice: '', ringTone: 'vynex', msgTone: 'vynex' };
/** Réglages enregistrés. Avant look 3, l'app repasse une seule fois en sombre ; avant look 2, la couleur redevient aussi violette. */
export const pickPrefs = (y: Partial<Prefs>): Prefs => { const { mode: _m, ...old } = y, x: Partial<Prefs> = y.look === DEF.look ? y : { ...old, ...((y.look ?? 0) < 2 && { color: DEF.color }), look: DEF.look }; return complete(x); };
const complete = (x: Partial<Prefs>): Prefs => Object.fromEntries(Object.keys(DEF).map((k) => [k, k === 'notif' ? { ...DEF.notif, ...x.notif } : x[k as keyof Prefs] ?? DEF[k as keyof Prefs]])) as Prefs;

type Store = Prefs & { at: number; set: (p: Partial<Prefs>) => void; setMode: (m: Mode) => void };
export const usePrefs = create<Store>()(persist((set) => ({ ...DEF, at: 0, set: (p) => set({ ...p, at: Date.now() }), setMode: (mode) => set({ mode, at: Date.now() }) }),
  { name: 'vynex.prefs', storage: createJSONStorage(() => AsyncStorage), merge: (old, now) => ({ ...now, ...pickPrefs((old ?? {}) as Partial<Prefs>), at: (old as Store)?.at ?? 0 }) }));
export const useThemeStore = usePrefs;
export function useTheme() {
  const plus = usePlus((s) => s.on), mode = usePrefs((s) => s.mode), color = usePrefs((s) => (!plus && isPlusStyle(s.color) ? 'violet' : s.color)), size = usePrefs((s) => s.size), wall = usePrefs((s) => (!plus && isPlusStyle(s.wall) ? 'uni' : s.wall)), system = useColorScheme(), isDark = mode === 'dark' || (mode === 'auto' && system === 'dark');
  const base = isDark ? dark : light, i = isDark ? 2 : 1;
  return { ...base, bub: isDark ? BUBBLE[color] ?? BUBBLE.violet : (COLORS[color] ?? COLORS.violet)[1], main: (COLORS[color] ?? COLORS.violet)[i], wall: (WALLS[wall] ?? WALLS.uni)[i] || base.bg, size, isDark };
}
