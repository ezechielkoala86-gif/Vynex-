import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, useContext, useMemo } from 'react';
import { useColorScheme } from 'react-native';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import type { CallTone, MsgTone } from './sons';

/** Identité de Vynex : bleu nuit, bleu électrique, blanc. « main » colore les textes et les icônes, « fill » les boutons, toujours avec un texte blanc. */
const light = { bg: '#FFFFFF', bg2: '#F2F6FD', field: '#EAF0FB', panel: '#FFFFFF', text: '#0A1633', dim: '#546388', line: '#DBE4F3', main: '#1463FF', fill: '#1463FF', onMain: '#FFFFFF', danger: '#C9253A', ok: '#12805C', tab: '#4D5C80' };
const dark: typeof light = { bg: '#070D1F', bg2: '#101A35', field: '#172444', panel: '#0D1630', text: '#FFFFFF', dim: '#9FB0D3', line: '#1E2B4C', main: '#4A90FF', fill: '#1F6BFF', onMain: '#FFFFFF', danger: '#FF7A88', ok: '#3DDC97', tab: '#A9B8D8' };
/** Mesures communes à tous les écrans. */
export const DIM = { side: 16, radius: 16, button: 52, field: 52, icon: 23, avatar: 52 } as const;
/** Couleur d'accent : version claire, version sombre. Toutes gardent un texte lisible dessus. */
export const COLORS = { bleu: ['Bleu électrique', '#1463FF', '#4A90FF'], indigo: ['Indigo', '#5A50E0', '#A29BFF'], violet: ['Violet', '#8636D9', '#C084FC'], vert: ['Vert', '#12805C', '#5FE3A4'], corail: ['Corail', '#C2472F', '#FF9A85'], rose: ['Rose', '#B93373', '#FF8FC4'], or: ['Or', '#8A6100', '#F5C542'], turquoise: ['Turquoise', '#0B7A83', '#5FDDE5'], rubis: ['Rubis', '#B01E35', '#FF9DA8'], ardoise: ['Ardoise', '#475569', '#CBD5E1'] } as const;
/** Mes messages en thème sombre : une teinte profonde de l'accent, texte blanc bien lisible. */
const BUBBLE: Record<string, string> = { violet: '#5A3392', indigo: '#4640A6', bleu: '#1F6BFF', vert: '#17634A', corail: '#8F3B28', rose: '#8A2C5B', or: '#6B4E0A', turquoise: '#0F5C63', rubis: '#8A2132', ardoise: '#3C4858' };
export const WALLS = { vynex: ['Vynex', '#EFF4FE', '#0A1228'], uni: ['Uni', '', ''], lilas: ['Lilas', '#EFEDFF', '#14101C'], sable: ['Sable', '#F7F0E6', '#16130F'], menthe: ['Menthe', '#E8F5EF', '#0E1613'], ciel: ['Ciel', '#E8F1FB', '#0E141C'], aube: ['Aube', '#FBE3DC', '#2A1512'], ocean: ['Océan', '#D3EDF2', '#07232B'], foret: ['Forêt', '#DDEBCF', '#12240F'], nuit: ['Nuit', '#DFE0F7', '#12123A'] } as const;
/** Réservés à Vynex Plus. Sans abonnement actif, l'app revient aux couleurs de base, sans perdre le choix. */
export const PLUS_COLORS = ['or', 'turquoise', 'rubis', 'ardoise'] as const, PLUS_WALLS = ['aube', 'ocean', 'foret', 'nuit'] as const;
export const isPlusStyle = (k: string) => ([...PLUS_COLORS, ...PLUS_WALLS] as string[]).includes(k);
/** Dernier état connu de l'abonnement, pour garder les couleurs sans réseau. La base décide. */
export const usePlus = create<{ on: boolean }>()(persist((): { on: boolean } => ({ on: false }), { name: 'vynex.plus', storage: createJSONStorage(() => AsyncStorage) }));
export type Mode = 'light' | 'dark' | 'auto';
export type Notif = { calls: boolean; invites: boolean; dnd: boolean; messages: boolean; groups: boolean; channels: boolean; security: boolean; stories: boolean; sound: boolean; vibrate: boolean; preview: boolean; silent: boolean; flash: boolean };
export type Prefs = { mode: Mode; color: keyof typeof COLORS; size: number; wall: keyof typeof WALLS; motion: boolean; translate: boolean; suggest: boolean; autoPhotos: boolean; saver: boolean; undo: boolean; lang: string; notif: Notif; look: number; ai: boolean; model: string; voice: string; rate: number; noise: boolean; aiVideo: boolean; sens: number; nat: boolean; nvoice: string; lvoice: string; cutIn: boolean; keepText: boolean; ringTone: CallTone; msgTone: MsgTone };
const DEF: Prefs = { mode: 'dark', color: 'bleu', size: 1, wall: 'uni', motion: true, translate: true, suggest: true, autoPhotos: true, saver: false, undo: false, lang: 'Français', notif: { calls: true, invites: true, dnd: false, messages: true, groups: true, channels: true, security: true, stories: true, sound: true, vibrate: true, preview: true, silent: false, flash: true }, look: 5, ai: true, model: 'rapide', voice: '', rate: 1, noise: true, aiVideo: false, sens: 2, nat: true, nvoice: '', lvoice: '', cutIn: true, keepText: false, ringTone: 'vynex', msgTone: 'vynex' };
/** Réglages enregistrés. Avant look 5, le motif répété derrière les discussions est retiré une fois (on peut le remettre) ; avant look 4, les nouvelles couleurs ; avant look 3, retour au sombre. Le reste est gardé. */
export const pickPrefs = (x: Partial<Prefs>): Prefs => {
  // L'IA ne se coupe plus en entier. Qui l'avait déconnectée la retrouve, mais rien ne repart tout seul : traduction et suggestions restent coupées.
  const y = x.ai === false ? { ...x, ai: true, translate: false, suggest: false } : x; const v = y.look ?? 0; if (v >= DEF.look) return complete(y); const wall = !y.wall || y.wall === 'vynex' ? DEF.wall : y.wall; if (v === 4) return complete({ ...y, wall, look: DEF.look }); const { mode, ...old } = y; return complete({ ...old, ...(v === 3 && mode && { mode }), color: DEF.color, wall, look: DEF.look }); };
const complete = (x: Partial<Prefs>): Prefs => Object.fromEntries(Object.keys(DEF).map((k) => [k, k === 'notif' ? { ...DEF.notif, ...x.notif } : x[k as keyof Prefs] ?? DEF[k as keyof Prefs]])) as Prefs;

type Store = Prefs & { at: number; set: (p: Partial<Prefs>) => void; setMode: (m: Mode) => void };
export const usePrefs = create<Store>()(persist((set) => ({ ...DEF, at: 0, set: (p) => set({ ...p, at: Date.now() }), setMode: (mode) => set({ mode, at: Date.now() }) }),
  { name: 'vynex.prefs', storage: createJSONStorage(() => AsyncStorage), merge: (old, now) => ({ ...now, ...pickPrefs((old ?? {}) as Partial<Prefs>), at: (old as Store)?.at ?? 0 }) }));
export const useThemeStore = usePrefs;
export type Theme = typeof light & { bub: string; wall: string; motif: boolean; size: number; isDark: boolean };
function make(mode: Mode, color: keyof typeof COLORS, size: number, wall: keyof typeof WALLS, sombre: boolean): Theme {
  const isDark = mode === 'dark' || (mode === 'auto' && sombre), base = isDark ? dark : light, i = isDark ? 2 : 1, k = COLORS[color] ?? COLORS.bleu;
  return { ...base, bub: isDark ? BUBBLE[color] ?? BUBBLE.bleu : k[1], main: k[i], fill: isDark && color === 'bleu' ? dark.fill : k[1], wall: (WALLS[wall] ?? WALLS.uni)[i] || base.bg, motif: wall === 'vynex', size, isDark };
}
const Now = createContext<Theme>(make('dark', 'bleu', 1, 'vynex', true));
/** À la racine, une seule fois : calcule le thème et le donne à toute l'app. */
export function useRootTheme(): Theme {
  const plus = usePlus((s) => s.on), mode = usePrefs((s) => s.mode), color = usePrefs((s) => (!plus && isPlusStyle(s.color) ? 'bleu' : s.color)), size = usePrefs((s) => s.size), wall = usePrefs((s) => (!plus && isPlusStyle(s.wall) ? 'vynex' : s.wall)), sombre = useColorScheme() === 'dark';
  return useMemo(() => make(mode, color, size, wall, sombre), [mode, color, size, wall, sombre]);
}
export const ThemeRoot = Now.Provider;
/** Chaque texte et chaque bouton le lit, sans surveiller les réglages un par un. */
export const useTheme = (): Theme => useContext(Now);
