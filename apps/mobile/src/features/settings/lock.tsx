import AsyncStorage from '@react-native-async-storage/async-storage';
import * as LocalAuthentication from 'expo-local-authentication';
import { useEffect, useRef, useState } from 'react';
import { AppState, View } from 'react-native';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { closeSheet } from '../../core/dialog';
import { useTheme } from '../../core/theme';
import { Button, Logo, Title, Txt } from '../../core/ui';

/** Réglage propre à ce téléphone : il n'est pas synchronisé. */
export const useLock = create<{ on: boolean; after: number; set: (p: { on?: boolean; after?: number }) => void }>()(persist((set) => ({ on: false, after: 0, set: (p) => set(p) }), { name: 'vynex.lock', storage: createJSONStorage(() => AsyncStorage) }));
export const canLock = async () => (await LocalAuthentication.getEnrolledLevelAsync()) !== LocalAuthentication.SecurityLevel.NONE;
export const unlock = async () => (await LocalAuthentication.authenticateAsync({ promptMessage: 'Déverrouiller Vynex', cancelLabel: 'Annuler' })).success;
export function LockScreen() {
  const c = useTheme(), { on, after } = useLock(), [shut, setShut] = useState(on), left = useRef(0), asking = useRef(false);
  const ask = async () => { if (asking.current) return; asking.current = true; try { if (await unlock()) setShut(false); } finally { setTimeout(() => { asking.current = false; }, 600); } };
  useEffect(() => useLock.persist.onFinishHydration((s) => { if (s.on) setShut(true); }), []);
  useEffect(() => { const s = AppState.addEventListener('change', (x) => { if (asking.current) return; if (x === 'background') left.current = Date.now(); else if (x === 'active' && useLock.getState().on && left.current && Date.now() - left.current >= useLock.getState().after * 60_000) setShut(true); }); return () => s.remove(); }, [after]);
  useEffect(() => { if (shut && on) { closeSheet(); void ask(); } if (!on) setShut(false); }, [shut, on]);
  if (!shut || !on) return null;
  return <View style={{ position: 'absolute', inset: 0, backgroundColor: c.bg, alignItems: 'center', justifyContent: 'center', padding: 28, gap: 14 }}><Logo size={84} /><Title>Vynex est verrouillé</Title><Txt dim style={{ textAlign: 'center' }}>Utilisez votre empreinte, votre visage ou le code du téléphone.</Txt><Button label="Déverrouiller" style={{ alignSelf: 'stretch' }} onPress={() => void ask()} /></View>;
}
