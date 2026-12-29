import { View } from 'react-native';
import { LANGUES, langue, type Langue } from './langue';
import { Card, Item, Line } from './ui';

/** Langues de l'app, chacune écrite dans sa propre langue. */
export const LangList = ({ on }: { on: (l: Langue) => void }) => <Card>{LANGUES.map(([k, name], i) => <View key={k}>{i > 0 && <Line inset={16} />}<Item label={name} picked={langue === k} on={() => on(k)} /></View>)}</Card>;
