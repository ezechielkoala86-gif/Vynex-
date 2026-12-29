import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { useNet } from './reseau';
import { useTheme } from './theme';
import { Txt } from './ui';

/** Une ligne discrète, seulement quand la connexion pose problème. Un trou d'une seconde ne la fait pas clignoter. */
export function NetLine() {
  const c = useTheme(), t = useNet((s) => (!s.on ? 'Pas de connexion. Vos messages partiront à son retour.' : s.level === 2 ? 'Connexion très lente : les messages passent en premier.' : '')), [shown, show] = useState('');
  useEffect(() => { const k = setTimeout(() => show(t), t ? 1500 : 0); return () => clearTimeout(k); }, [t]);
  return shown ? <View accessibilityLiveRegion="polite" style={{ paddingHorizontal: 14, paddingVertical: 5, backgroundColor: c.bg2 }}><Txt dim style={{ fontSize: 13, textAlign: 'center' }}>{shown}</Txt></View> : null;
}
