import { Link2, Plus } from '../../core/icones';
import { useState } from 'react';
import { View } from 'react-native';
import { sheet } from '../../core/dialog';
import { useNav } from '../../core/nav';
import { Brand, Fab, Ico, Segment } from '../../core/ui';
import { JoinForm } from '../communities/Communities';
import { Explorer } from '../communities/Explorer';
import { ChatList } from '../messages/Inbox';
import { openInvite } from './invite';

type V = 'mine' | 'com';
/** Onglet Groupes : mes groupes d'un côté, les communautés et leurs salons de l'autre. */
export function Groups() {
  const n = useNav(), [v, setV] = useState<V>('mine'), withCode = () => sheet({ title: 'Rejoindre avec un code', body: (close) => <JoinForm close={close} go={openInvite} /> });
  const top = <><Brand title="Groupes"><Ico icon={Link2} label="Rejoindre avec un code" on={withCode} /></Brand><Segment value={v} on={setV} options={[['mine', 'Mes groupes'], ['com', 'Communautés']]} /><View style={{ height: 12 }} /></>;
  const plus = () => sheet({ title: 'Communautés', text: 'Une communauté réunit plusieurs salons, avec des rôles et des événements.', actions: [{ label: 'Créer une communauté', main: true, on: () => n.navigate('CommunityNew') }, { label: 'Rejoindre avec un code', on: withCode }] });
  return <View style={{ flex: 1 }}>{v === 'mine' ? <ChatList group top={top} /> : <Explorer top={top} />}<Fab icon={Plus} label={v === 'mine' ? 'Nouveau groupe' : 'Créer ou rejoindre une communauté'} on={() => (v === 'mine' ? n.navigate('NewChat', { group: true }) : plus())} /></View>;
}
