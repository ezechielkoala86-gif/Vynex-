import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { View } from 'react-native';
import { langue } from '../../core/langue';
import { Head, Screen, Txt } from '../../core/ui';
import { DATE, LEGAL, type Cle } from './textes';

/** Textes officiels, lisibles sans réseau et avant l'inscription. En français, sinon en anglais. */
export function Legal({ navigation: n, route }: NativeStackScreenProps<{ Legal: { page: Cle } }, 'Legal'>) {
  const l = langue === 'fr' ? 'fr' : 'en', p = LEGAL[route.params.page][l];
  return <Screen title={p.titre} onBack={() => n.goBack()} scroll>
    <Txt>{p.intro}</Txt>
    {p.parts.map(([t, lines]) => <View key={t} style={{ gap: 8 }}><Head>{t}</Head>{lines.map((x) => <View key={x} style={{ flexDirection: 'row', gap: 10, paddingHorizontal: 4 }}>{lines.length > 1 && <Txt dim>•</Txt>}<Txt style={{ flex: 1 }}>{x}</Txt></View>)}</View>)}
    <Txt dim style={{ fontSize: 14, marginTop: 8 }}>{`${l === 'fr' ? 'Mise à jour :' : 'Updated:'} ${DATE[l]}`}</Txt>
  </Screen>;
}
