import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect } from 'react';
import { Linking, Platform } from 'react-native';
import { confirm, useDialog } from '../../core/dialog';
import { Button, Card, Txt } from '../../core/ui';

/** Certains téléphones (Infinix, Tecno, Xiaomi…) endorment les apps fermées : les messages n'arrivent alors qu'à l'ouverture. Seule la personne peut l'autoriser. */
const HOW = "Dans la page qui s'ouvre : « Batterie » puis « Sans restriction ». Activez aussi « Démarrage automatique » si votre téléphone le propose.";
const open = () => void Linking.openSettings();

export function BackgroundCard() {
  if (Platform.OS === 'ios') return null;
  return <Card style={{ padding: 14, gap: 8 }}><Txt bold>Recevoir les messages tout de suite, même app fermée</Txt><Txt dim style={{ fontSize: 14 }}>{HOW}</Txt><Button label="Ouvrir les réglages du téléphone" kind="soft" onPress={open} /></Card>;
}
/** Proposé une seule fois par téléphone, quelques secondes après l'ouverture. */
export function useBackgroundAsk() {
  useEffect(() => {
    if (Platform.OS !== 'android') return;
    const t = setTimeout(() => void AsyncStorage.getItem('vynex.fond').then((done) => {
      if (done || useDialog.getState().sheet) return; // jamais par-dessus une autre question
      void AsyncStorage.setItem('vynex.fond', '1');
      confirm('Recevoir les messages tout de suite ?', `Votre téléphone peut bloquer Vynex quand l'app est fermée. ${HOW}`, 'Ouvrir les réglages', open, false);
    }), 9000);
    return () => clearTimeout(t);
  }, []);
}
