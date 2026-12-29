import { Plus } from 'lucide-react-native';
import { useState } from 'react';
import { View } from 'react-native';
import { sheet } from '../../core/dialog';
import { useNav } from '../../core/nav';
import { Brand, Fab, Segment } from '../../core/ui';
import { JoinForm } from '../communities/Communities';
import { Explorer } from '../communities/Explorer';
import { ChatList } from '../messages/Inbox';

type V = 'mine' | 'com';
/** Onglet Groupes : mes groupes d'un côté, les communautés et leurs salons de l'autre. */
export function Groups() {
  const n = useNav(), [v, setV] = useState<V>('mine');
  const top = <><Brand title="Groupes" /><Segment value={v} on={setV} options={[['mine', 'Mes groupes'], ['com', 'Communautés']]} /><View style={{ height: 12 }} /></>;
  const plus = () => sheet({ title: 'Communautés', text: 'Une communauté réunit plusieurs salons, avec des rôles et des événements.', actions: [{ label: 'Créer une communauté', main: true, on: () => n.navigate('CommunityNew') }, { label: 'Rejoindre avec un code', on: () => sheet({ title: 'Rejoindre avec un code', body: (close) => <JoinForm close={close} /> }) }] });
  return <View style={{ flex: 1 }}>{v === 'mine' ? <ChatList group top={top} /> : <Explorer top={top} />}<Fab icon={Plus} label={v === 'mine' ? 'Nouveau groupe' : 'Créer ou rejoindre une communauté'} on={() => (v === 'mine' ? n.navigate('NewChat', { group: true }) : plus())} /></View>;
}
