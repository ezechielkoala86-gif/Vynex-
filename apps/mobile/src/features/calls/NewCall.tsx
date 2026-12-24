import { Phone, Video } from 'lucide-react-native';
import { useState } from 'react';
import { View } from 'react-native';
import { toast } from '../../core/dialog';
import type { S } from '../../core/nav';
import type { Profile } from '../../core/profiles';
import { useTheme } from '../../core/theme';
import { Button, Screen, Txt } from '../../core/ui';
import { FriendList } from '../people/Picker';
import { useCalls } from './CallProvider';

/** Nouvel appel : une ou plusieurs personnes, en audio ou en vidéo. */
export function NewCall({ navigation: n }: S<'NewCall'>) {
  const c = useTheme(), { start } = useCalls(), [l, setL] = useState<Profile[]>([]);
  const flip = (p: Profile) => { if (l.some((x) => x.id === p.id)) setL(l.filter((x) => x.id !== p.id)); else if (l.length >= 11) toast('Un appel réunit 12 personnes au maximum.'); else setL([...l, p]); };
  const go = (video: boolean) => { n.goBack(); start(l, video); };
  return (
    <Screen title="Nouvel appel" onBack={() => n.goBack()}>
      <Txt dim style={{ fontSize: 14, paddingHorizontal: 18, paddingBottom: 10 }}>{l.length ? `${l.length} personne${l.length > 1 ? 's' : ''} choisie${l.length > 1 ? 's' : ''}` : 'Choisis une ou plusieurs personnes.'}</Txt>
      <View style={{ flex: 1 }}><FriendList picked={l.map((p) => p.id)} onPick={flip} empty={{ label: 'Trouver des amis', on: () => { n.goBack(); toast('Ouvre l\'onglet Contacts pour chercher quelqu\'un.'); } }} /></View>
      <View style={{ flexDirection: 'row', gap: 10, padding: 16 }}><Button label="Audio" icon={<Phone size={20} color={c.text} />} kind="soft" disabled={!l.length} onPress={() => go(false)} style={{ flex: 1 }} /><Button label="Vidéo" icon={<Video size={20} color={c.onMain} />} disabled={!l.length} onPress={() => go(true)} style={{ flex: 1 }} /></View>
    </Screen>
  );
}
