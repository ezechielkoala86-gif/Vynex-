import AsyncStorage from '@react-native-async-storage/async-storage';
import { useColorScheme } from 'react-native';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

const light = { bg: '#FFFFFF', bg2: '#F6F6FA', text: '#191B25', dim: '#6C6E7B', line: '#EEEEF3', main: '#6158E8', onMain: '#FFFFFF', danger: '#C9253A', ok: '#12805C' };
const dark: typeof light = { bg: '#101116', bg2: '#1C1D25', text: '#FFFFFF', dim: '#A3A5B3', line: '#2C2D37', main: '#938AFF', onMain: '#15131F', danger: '#FF8593', ok: '#5FE3A4' };
export type Mode = 'light' | 'dark' | 'auto';
export const useThemeStore = create<{ mode: Mode; setMode: (m: Mode) => void }>()(persist((set) => ({ mode: 'auto', setMode: (mode) => set({ mode }) }), { name: 'vynex.theme', storage: createJSONStorage(() => AsyncStorage) }));
export function useTheme() {
  const mode = useThemeStore((s) => s.mode), system = useColorScheme(), isDark = mode === 'dark' || (mode === 'auto' && system === 'dark');
  return { ...(isDark ? dark : light), isDark };
}
