import { usePrefs } from '../../core/theme';
import { Card, Item } from '../../core/ui';
import { useModels } from './api';

/** Voix naturelles au choix. Toucher une voix la choisit et fait entendre un exemple. */
export function VoiceList({ onPick }: { onPick: (id: string) => void }) {
  const list = useModels().data?.voix.list ?? [], p = usePrefs(), now = list.some((x) => x.id === p.nvoice) ? p.nvoice : list[0]?.id;
  return <Card>{list.map((x) => <Item key={x.id} label={x.name} sub={x.about} picked={x.id === now} on={() => { p.set({ nvoice: x.id }); onPick(x.id); }} />)}</Card>;
}
