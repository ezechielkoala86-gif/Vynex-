import AsyncStorage from '@react-native-async-storage/async-storage';
import { useColorScheme } from 'react-native';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

const light = { bg: '#FFFFFF', bg2: '#F6F6FA', text: '#191B25', dim: '#6C6E7B', line: '#EEEEF3', main: '#6158E8', onMain: '#FFFFFF', danger: '#C9253A', ok: '#12805C' };
const dark: typeof light = { bg: '#101116', bg2: '#1C1D25', text: '#FFFFFF', dim: '#A3A5B3', line: '#2C2D37', main: '#938AFF', onMain: '#15131F', danger: '#FF8593', ok: '#5FE3A4' };
/** Couleur principale : version claire, version sombre. Toutes gardent un texte lisible dessus. */
export const COLORS = { indigo: ['Indigo', '#6158E8', '#938AFF'], bleu: ['Bleu', '#1F6FD1', '#7DB4FF'], vert: ['Vert', '#12805C', '#5FE3A4'], corail: ['Corail', '#C2472F', '#FF9A85'], rose: ['Rose', '#B93373', '#FF8FC4'] } as const;
export const WALLS = { uni: ['Uni', '', ''], lilas: ['Lilas', '#EFEDFF', '#17152A'], sable: ['Sable', '#F7F0E6', '#1D1915'], menthe: ['Menthe', '#E8F5EF', '#111E19'], ciel: ['Ciel', '#E8F1FB', '#111A24'] } as const;
export type Mode = 'light' | 'dark' | 'auto';
export type Notif = { messages: boolean; groups: boolean; stories: boolean; sound: boolean; vibrate: boolean; preview: boolean; silent: boolean };
export type Prefs = { mode: Mode; color: keyof typeof COLORS; size: number; wall: keyof typeof WALLS; motion: boolean; autoPhotos: boolean; saver: boolean; lang: string; notif: Notif };
const DEF: Prefs = { mode: 'auto', color: 'indigo', size: 1, wall: 'uni', motion: true, autoPhotos: true, saver: false, lang: 'Français', notif: { messages: true, groups: true, stories: true, sound: true, vibrate: true, preview: true, silent: false } };
export const pickPrefs = (x: Partial<Prefs>): Prefs => Object.fromEntries(Object.keys(DEF).map((k) => [k, k === 'notif' ? { ...DEF.notif, ...x.notif } : x[k as keyof Prefs] ?? DEF[k as keyof Prefs]])) as Prefs;

type Store = Prefs & { at: number; set: (p: Partial<Prefs>) => void; setMode: (m: Mode) => void };
export const usePrefs = create<Store>()(persist((set) => ({ ...DEF, at: 0, set: (p) => set({ ...p, at: Date.now() }), setMode: (mode) => set({ mode, at: Date.now() }) }),
  { name: 'vynex.prefs', storage: createJSONStorage(() => AsyncStorage), merge: (old, now) => ({ ...now, ...pickPrefs((old ?? {}) as Partial<Prefs>), at: (old as Store)?.at ?? 0 }) }));
export const useThemeStore = usePrefs;
export function useTheme() {
  const mode = usePrefs((s) => s.mode), color = usePrefs((s) => s.color), size = usePrefs((s) => s.size), wall = usePrefs((s) => s.wall), system = useColorScheme(), isDark = mode === 'dark' || (mode === 'auto' && system === 'dark');
  const base = isDark ? dark : light, i = isDark ? 2 : 1;
  return { ...base, main: (COLORS[color] ?? COLORS.indigo)[i], wall: (WALLS[wall] ?? WALLS.uni)[i] || base.bg, size, isDark };
}
