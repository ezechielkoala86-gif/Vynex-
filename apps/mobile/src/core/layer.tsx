import { useEffect, useRef, type ReactNode } from 'react';
import { BackHandler, Keyboard, StyleSheet, View } from 'react-native';
import { create } from 'zustand';

const useOver = create<{ n: number }>(() => ({ n: 0 }));
/**
 * Page posée par-dessus l'app, dans la même fenêtre : elle est là à l'image suivante.
 * « Modal » ouvre une deuxième fenêtre Android, avec son animation : sur un téléphone modeste, le bouton semblait ne pas répondre.
 * Le bouton retour d'Android la ferme. Aucune animation : elle ne doit jamais rester invisible devant les boutons.
 */
export function Layer({ close, children }: { close: () => void; children: ReactNode }) {
  const last = useRef(close); last.current = close;
  useEffect(() => {
    Keyboard.dismiss(); useOver.setState((s) => ({ n: s.n + 1 }));
    const back = BackHandler.addEventListener('hardwareBackPress', () => { last.current(); return true; });
    return () => { back.remove(); useOver.setState((s) => ({ n: s.n - 1 })); };
  }, []);
  return <View accessibilityViewIsModal style={StyleSheet.absoluteFill}>{children}</View>;
}
/** Les pages de l'app. Sous une couche, un lecteur d'écran ne doit plus les lire. */
export function Under({ children }: { children: ReactNode }) {
  const on = useOver((s) => s.n > 0);
  return <View style={{ flex: 1 }} aria-hidden={on}>{children}</View>;
}
